
const mongoose = require("mongoose");

// Meeting database schema
const meetingSchema = new mongoose.Schema(
  {
    // Unique meeting room ID
    roomId: {
      type: String,
      required: true,
      unique: true,
    },

    // Meeting create karne wala user
    host: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // Meeting participants
    participants: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],

    // Meeting status
    status: {
      type: String,
      enum: ["active", "ended"],
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Meeting", meetingSchema);
