// ==================================================
// 1. ENVIRONMENT VARIABLES
// ==================================================

require("dotenv").config();

const express = require("express");
const http = require("http");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");

// Routes, Database aur Models
const authRoutes = require("./routes/auth");
const meetingRoutes = require("./routes/meeting");
const connectDB = require("./config/db");
const User = require("./models/User");
const Meeting = require("./models/Meeting");

// ==================================================
// 2. EXPRESS AND HTTP SERVER
// ==================================================

const app = express();
const server = http.createServer(app);

// ==================================================
// 3. SOCKET.IO SETUP
// ==================================================

const io = new Server(server, {
  cors: {
    origin: "http://localhost:3000",
    methods: ["GET", "POST", "PATCH"],
  },
});

// Socket.IO ko Express app ke saath attach karna
app.set("io", io);

// ==================================================
// 4. MIDDLEWARE
// ==================================================

app.use(cors());
app.use(express.json());

// ==================================================
// 5. API ROUTES
// ==================================================

app.use("/api/auth", authRoutes);
app.use("/api/meetings", meetingRoutes);

// Backend test route
app.get("/", (req, res) => {
  res.send("Vibemeet Backend Server is Running!");
});

// ==================================================
// 6. WAITING ROOM STORAGE
// ==================================================

// Pending participants ko temporarily store karna
// Format: roomId -> Map(socketId, socket)
const pendingJoinRequests = new Map();

// ==================================================
// 7. PARTICIPANT LIST UPDATE FUNCTION
// ==================================================

const updateParticipantList = async (roomId) => {
  try {
    // Meeting room ke connected sockets fetch karna
    const sockets = await io.in(roomId).fetchSockets();

    // Participants ki details prepare karna
    const participants = sockets.map((participantSocket) => ({
      socketId: participantSocket.id,
      userId: participantSocket.userId,
      name: participantSocket.data.userName || "Participant",
      isHost: participantSocket.data.isHost || false,
    }));

    // Sabhi participants ko updated list bhejna
    io.to(roomId).emit("participants-updated", participants);

  } catch (error) {
    console.error("Participant List Error:", error);
  }
};

// ==================================================
// 8. ADMIT PARTICIPANT FUNCTION
// ==================================================

const admitParticipantToRoom = async (participantSocket, roomId) => {
  // Existing users ki list lena
  const existingUsers = Array.from(
    io.sockets.adapter.rooms.get(roomId) || []
  );

  // Participant ko actual meeting room mein add karna
  await participantSocket.join(roomId);

  // Waiting status remove karna
  participantSocket.data.waitingForApproval = false;

  // Participant ko existing users ki list bhejna
  participantSocket.emit("existing-users", existingUsers);

  // Existing participants ko new user ki information dena
  participantSocket.to(roomId).emit("user-joined", {
    socketId: participantSocket.id,
  });

  // Pending request remove karna
  const roomRequests = pendingJoinRequests.get(roomId);

  if (roomRequests) {
    roomRequests.delete(participantSocket.id);

    if (roomRequests.size === 0) {
      pendingJoinRequests.delete(roomId);
    }
  }

  console.log(
    `${participantSocket.data.userName} admitted to ${roomId}`
  );

  // Updated participant list broadcast karna
  await updateParticipantList(roomId);
};

// ==================================================
// 9. SOCKET AUTHENTICATION
// ==================================================

io.use((socket, next) => {
  try {
    // Frontend se JWT token lena
    const token = socket.handshake.auth?.token;

    if (!token) {
      return next(new Error("Authentication token missing"));
    }

    // JWT token verify karna
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Logged-in user ki ID store karna
    socket.userId = decoded.userId;

    next();

  } catch (error) {
    next(new Error("Invalid or expired token"));
  }
});

// ==================================================
// 10. SOCKET CONNECTION
// ==================================================

io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // ------------------------------------------------
  // EVENT 1: JOIN MEETING / REQUEST ACCESS
  // ------------------------------------------------

  socket.on("join-room", async (roomId) => {
    try {
      // Room ID validate karna
      if (typeof roomId !== "string" || !roomId.trim()) {
        return;
      }

      const cleanRoomId = roomId.trim().toUpperCase();

      // MongoDB mein active meeting check karna
      const meeting = await Meeting.findOne({
        roomId: cleanRoomId,
        status: "active",
      });

      if (!meeting) {
        socket.emit(
          "meeting-error",
          "Meeting not found or has ended."
        );
        return;
      }

      // User details fetch karna
      const user = await User.findById(socket.userId).select("name");

      if (!user) {
        socket.emit("meeting-error", "User not found.");
        return;
      }

      // Agar socket kisi doosre room mein hai toh pehle leave karna
      const previousRoom = socket.data.roomId;

      if (previousRoom && previousRoom !== cleanRoomId) {
        socket.to(previousRoom).emit("user-left", {
          socketId: socket.id,
        });

        await socket.leave(previousRoom);
        await updateParticipantList(previousRoom);
      }

      // User details socket mein store karna
      socket.data.userName = user.name;
      socket.data.roomId = cleanRoomId;

      // Host check karna
      socket.data.isHost =
        String(meeting.host) === String(socket.userId);

      // Host directly meeting join karega
      if (socket.data.isHost) {
        await admitParticipantToRoom(socket, cleanRoomId);

        socket.emit("waiting-room-status", {
          status: "admitted",
          message: "You are the host.",
        });

        return;
      }

      // Participant waiting room mein rahega
      socket.data.waitingForApproval = true;

      // Pending requests ka room Map banana
      if (!pendingJoinRequests.has(cleanRoomId)) {
        pendingJoinRequests.set(cleanRoomId, new Map());
      }

      // Request store karna
      pendingJoinRequests
        .get(cleanRoomId)
        .set(socket.id, socket);

      // Host ke connected sockets fetch karna
      const hostSockets = await io.in(cleanRoomId).fetchSockets();

      const connectedHost = hostSockets.filter(
        (hostSocket) => hostSocket.data.isHost
      );

      // Host abhi meeting mein nahi hai
      if (connectedHost.length === 0) {
        socket.emit("waiting-room-status", {
          status: "waiting",
          message: "Waiting for the host to join...",
        });

        return;
      }

      // Host ko join request bhejna
      connectedHost.forEach((hostSocket) => {
        hostSocket.emit("join-request", {
          socketId: socket.id,
          userId: socket.userId,
          name: user.name,
          roomId: cleanRoomId,
        });
      });

      // Participant ko waiting message bhejna
      socket.emit("waiting-room-status", {
        status: "waiting",
        message: "Waiting for host approval...",
      });

      console.log(
        `${user.name} requested to join ${cleanRoomId}`
      );

    } catch (error) {
      console.error("Join Request Error:", error);

      socket.emit(
        "meeting-error",
        "Unable to request meeting access."
      );
    }
  });

  // ------------------------------------------------
  // EVENT 2: HOST ADMITS PARTICIPANT
  // ------------------------------------------------

  socket.on("admit-participant", async (targetSocketId) => {
    try {
      const roomId = socket.data.roomId;

      // Sirf host participant ko admit kar sakta hai
      if (!roomId || !socket.data.isHost) {
        return;
      }

      const roomRequests = pendingJoinRequests.get(roomId);

      const participantSocket = roomRequests?.get(targetSocketId);

      // Participant validation
      if (
        !participantSocket ||
        participantSocket.data.roomId !== roomId ||
        !participantSocket.data.waitingForApproval
      ) {
        return;
      }

      // Participant ko meeting mein enter karwana
      await admitParticipantToRoom(participantSocket, roomId);

      // Approval notification
      participantSocket.emit("waiting-room-status", {
        status: "admitted",
        message: "Host admitted you. Joining meeting...",
      });

    } catch (error) {
      console.error("Admit Participant Error:", error);
    }
  });

  // ------------------------------------------------
  // EVENT 3: HOST REJECTS PARTICIPANT
  // ------------------------------------------------

  socket.on("reject-participant", (targetSocketId) => {
    try {
      const roomId = socket.data.roomId;

      // Sirf host reject kar sakta hai
      if (!roomId || !socket.data.isHost) {
        return;
      }

      const roomRequests = pendingJoinRequests.get(roomId);

      const participantSocket = roomRequests?.get(targetSocketId);

      if (!participantSocket) {
        return;
      }

      // Pending request remove karna
      roomRequests.delete(targetSocketId);

      if (roomRequests.size === 0) {
        pendingJoinRequests.delete(roomId);
      }

      // Participant ka waiting status clear karna
      participantSocket.data.waitingForApproval = false;
      participantSocket.data.roomId = null;

      // Rejection notification
      participantSocket.emit("waiting-room-status", {
        status: "rejected",
        message: "Host has not admitted you to this meeting.",
      });

      console.log(
        `${participantSocket.data.userName} rejected from ${roomId}`
      );

    } catch (error) {
      console.error("Reject Participant Error:", error);
    }
  });

  // ------------------------------------------------
  // EVENT 4: WEBRTC OFFER
  // ------------------------------------------------

  socket.on("offer", ({ target, offer } = {}) => {
    // Sirf approved meeting participants signaling kar sakte hain
    if (
      !socket.data.roomId ||
      socket.data.waitingForApproval ||
      !socket.rooms.has(socket.data.roomId) ||
      !target ||
      !offer
    ) {
      return;
    }

    io.to(target).emit("offer", {
      offer,
      from: socket.id,
    });
  });

  // ------------------------------------------------
  // EVENT 5: WEBRTC ANSWER
  // ------------------------------------------------

  socket.on("answer", ({ target, answer } = {}) => {
    // Sirf approved meeting participants signaling kar sakte hain
    if (
      !socket.data.roomId ||
      socket.data.waitingForApproval ||
      !socket.rooms.has(socket.data.roomId) ||
      !target ||
      !answer
    ) {
      return;
    }

    io.to(target).emit("answer", {
      answer,
      from: socket.id,
    });
  });

  // ------------------------------------------------
  // EVENT 6: ICE CANDIDATE
  // ------------------------------------------------

  socket.on("ice-candidate", ({ target, candidate } = {}) => {
    // Sirf approved meeting participants ICE candidates bhej sakte hain
    if (
      !socket.data.roomId ||
      socket.data.waitingForApproval ||
      !socket.rooms.has(socket.data.roomId) ||
      !target ||
      !candidate
    ) {
      return;
    }

    io.to(target).emit("ice-candidate", {
      candidate,
      from: socket.id,
    });
  });

  // ------------------------------------------------
  // EVENT 7: REAL-TIME MEETING CHAT
  // ------------------------------------------------

  socket.on("send-message", (message) => {
    try {
      // User ka meeting room check karna
      const roomId = socket.data.roomId;

      // Waiting participants chat nahi bhej sakte
      if (!roomId || socket.data.waitingForApproval) return;

      // Message validate karna
      if (typeof message !== "string") return;

      const cleanMessage = message.trim();

      // Empty message allow nahi karna
      if (!cleanMessage) return;

      // Maximum 1000 characters allow karna
      if (cleanMessage.length > 1000) return;

      // Chat message object banana
      const chatMessage = {
        id: `${socket.id}-${Date.now()}`,
        senderId: socket.userId,
        senderName: socket.data.userName || "Participant",
        message: cleanMessage,
        roomId,
        time: new Date().toISOString(),
      };

      // Meeting ke sabhi participants ko message bhejna
      io.to(roomId).emit("receive-message", chatMessage);

      console.log("Chat message sent:", roomId);

    } catch (error) {
      console.error("Chat Message Error:", error);
    }
  });

  // ------------------------------------------------
  // EVENT 8: REMOVE PARTICIPANT (HOST ONLY)
  // ------------------------------------------------

  socket.on("remove-participant", async (targetSocketId) => {
    try {
      const roomId = socket.data.roomId;

      // Sirf host participant ko remove kar sakta hai
      if (!roomId || !socket.data.isHost) {
        return;
      }

      // Target socket fetch karna
      const targetSocket = io.sockets.sockets.get(targetSocketId);

      // Target validation
      if (
        !targetSocket ||
        targetSocket.data.roomId !== roomId ||
        targetSocketId === socket.id
      ) {
        return;
      }

      // Target ko removal notification bhejna
      targetSocket.emit("participant-removed", {
        message: "Host has removed you from the meeting.",
      });

      // Baaki participants ko user-left event bhejna
      socket.to(roomId).emit("user-left", {
        socketId: targetSocket.id,
      });

      // Target participant ko room se remove karna
      await targetSocket.leave(roomId);

      // Target socket ki room information clear karna
      targetSocket.data.roomId = null;
      targetSocket.data.isHost = false;

      console.log(
        `${targetSocket.data.userName} removed from ${roomId}`
      );

      // Updated participant list broadcast karna
      await updateParticipantList(roomId);

    } catch (error) {
      console.error("Remove Participant Error:", error);
    }
  });

  // ------------------------------------------------
  // EVENT 9: LEAVE MEETING
  // ------------------------------------------------

  socket.on("leave-room", async () => {
    try {
      const roomId = socket.data.roomId;

      // Waiting room se leave karne par bhi pending request clear karna
      if (roomId && socket.data.waitingForApproval) {
        const roomRequests = pendingJoinRequests.get(roomId);

        if (roomRequests) {
          roomRequests.delete(socket.id);

          if (roomRequests.size === 0) {
            pendingJoinRequests.delete(roomId);
          }
        }
      }

      if (!roomId) return;

      // Baaki participants ko user-left event bhejna
      socket.to(roomId).emit("user-left", {
        socketId: socket.id,
      });

      // User ko room se remove karna
      await socket.leave(roomId);

      // Socket information clear karna
      socket.data.roomId = null;
      socket.data.isHost = false;
      socket.data.waitingForApproval = false;

      console.log(`${socket.id} left room ${roomId}`);

      // Updated participant list broadcast karna
      await updateParticipantList(roomId);

    } catch (error) {
      console.error("Leave Room Error:", error);
    }
  });

  // ------------------------------------------------
  // EVENT 10: USER DISCONNECT
  // ------------------------------------------------

  socket.on("disconnect", async () => {
    try {
      const roomId = socket.data.roomId;

      if (roomId) {
        // Pending request clear karna
        if (socket.data.waitingForApproval) {
          const roomRequests = pendingJoinRequests.get(roomId);

          if (roomRequests) {
            roomRequests.delete(socket.id);

            if (roomRequests.size === 0) {
              pendingJoinRequests.delete(roomId);
            }
          }
        }

        // Meeting participants ko user-left event bhejna
        socket.to(roomId).emit("user-left", {
          socketId: socket.id,
        });

        // Updated participant list broadcast karna
        await updateParticipantList(roomId);
      }

      console.log("User disconnected:", socket.id);

    } catch (error) {
      console.error("Disconnect Error:", error);
    }
  });
});

// ==================================================
// 11. START SERVER
// ==================================================

const startServer = async () => {
  try {
    // MongoDB connect karna
    await connectDB();

    const PORT = process.env.PORT || 5000;

    // Backend server start karna
    server.listen(PORT, () => {
      console.log(`Vibemeet Server running on port ${PORT}`);
    });

  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();