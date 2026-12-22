
const express = require("express");
const crypto = require("crypto");

// Models aur middleware import karna
const Meeting = require("../models/Meeting");
const authMiddleware = require("../middleware/authMiddleware");

const router = express.Router();

// ==================================================
// 1. CREATE MEETING API
// ==================================================

// Sirf logged-in user meeting create kar sakta hai
router.post("/create", authMiddleware, async (req, res) => {
  try {
    // Unique meeting ID generate karna
    const roomId = crypto.randomBytes(4).toString("hex").toUpperCase();

    // Database mein meeting create karna
    const meeting = await Meeting.create({
      roomId,
      host: req.userId,
      participants: [req.userId],
    });

    // Success response
    res.status(201).json({
      message: "Meeting created successfully",
      meeting: {
        roomId: meeting.roomId,
        host: meeting.host,
        status: meeting.status,
      },
    });
  } catch (error) {
    console.error("Create Meeting Error:", error.message);

    res.status(500).json({
      message: "Unable to create meeting",
    });
  }
});

// ==================================================
// 2. JOIN MEETING API
// ==================================================

// Logged-in user existing active meeting join kar sakta hai
router.post("/join/:roomId", authMiddleware, async (req, res) => {
  try {
    // Room ID uppercase mein convert karna
    const roomId = req.params.roomId.toUpperCase();

    // Active meeting find karna
    const meeting = await Meeting.findOne({
      roomId,
      status: "active",
    });

    // Meeting nahi mili ya end ho chuki hai
    if (!meeting) {
      return res.status(404).json({
        message: "Meeting not found or already ended",
      });
    }

    // User ko participants list mein add karna
    await Meeting.updateOne(
      { _id: meeting._id },
      {
        $addToSet: {
          participants: req.userId,
        },
      }
    );

    // Success response
    res.status(200).json({
      message: "Meeting joined successfully",
      meeting: {
        roomId: meeting.roomId,
        status: meeting.status,
      },
    });
  } catch (error) {
    console.error("Join Meeting Error:", error.message);

    res.status(500).json({
      message: "Unable to join meeting",
    });
  }
});

 // ==================================================
 // MEETING HISTORY API
 // ==================================================

 // Logged-in user ki saari meetings fetch karna
 router.get("/history", authMiddleware, async (req, res) => {
   try {
     // User ki hosted aur joined meetings find karna
     const meetings = await Meeting.find({
       $or: [
         { host: req.userId },
         { participants: req.userId },
       ],
     })
       .sort({ createdAt: -1 })
       .select("roomId host participants status createdAt");

     // Meeting history frontend ko bhejna
     res.status(200).json({
       message: "Meeting history fetched successfully",
       meetings,
     });
   } catch (error) {
     console.error("Meeting History Error:", error.message);

     res.status(500).json({
       message: "Unable to fetch meeting history",
     });
   }
 });


// ==================================================
// 3. GET MEETING DETAILS API
// ==================================================

// Check karna ki current user host hai ya participant
router.get("/:roomId", authMiddleware, async (req, res) => {
  try {
    // Room ID uppercase mein convert karna
    const roomId = req.params.roomId.toUpperCase();

    // Database se meeting find karna
    const meeting = await Meeting.findOne({ roomId });

    // Meeting available nahi hai
    if (!meeting) {
      return res.status(404).json({
        message: "Meeting not found",
      });
    }

    // Check karna ki user meeting ka host hai ya nahi
    const isHost = meeting.host.toString() === req.userId;

    // Meeting details frontend ko bhejna
    res.status(200).json({
      meeting: {
        roomId: meeting.roomId,
        host: meeting.host.toString(),
        status: meeting.status,
        isHost,
      },
    });
  } catch (error) {
    console.error("Get Meeting Error:", error.message);

    res.status(500).json({
      message: "Unable to get meeting details",
    });
  }
});

// ==================================================
// 4. END MEETING API
// ==================================================

// Sirf meeting host meeting end kar sakta hai
router.patch("/end/:roomId", authMiddleware, async (req, res) => {
  try {
    // Room ID uppercase mein convert karna
    const roomId = req.params.roomId.toUpperCase();

    // Database se meeting find karna
    const meeting = await Meeting.findOne({ roomId });

    // Meeting nahi mili
    if (!meeting) {
      return res.status(404).json({
        message: "Meeting not found",
      });
    }

    // Check karna ki request bhejne wala host hai ya nahi
    if (meeting.host.toString() !== req.userId) {
      return res.status(403).json({
        message: "Only meeting host can end this meeting",
      });
    }

    // Agar meeting pehle hi end ho chuki hai
    if (meeting.status === "ended") {
      return res.status(400).json({
        message: "Meeting is already ended",
      });
    }

    // Meeting ka status ended karna
    meeting.status = "ended";

    // Database mein changes save karna
    await meeting.save();

    // Socket.IO instance lena
    const io = req.app.get("io");

    // Sabhi connected participants ko meeting end hone ki information dena
    if (io) {
      io.to(roomId).emit("meeting-ended");
    }

    // Success response
    res.status(200).json({
      message: "Meeting ended successfully",
    });
  } catch (error) {
    console.error("End Meeting Error:", error.message);

    res.status(500).json({
      message: "Unable to end meeting",
    });
  }
});

// ==================================================
// EXPORT ROUTER
// ==================================================

module.exports = router;
