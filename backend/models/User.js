
// Mongoose import karna
const mongoose = require("mongoose");

// User schema define karna
const userSchema = new mongoose.Schema(
  {
    // User ka full name
    name: {
      type: String,
      required: true,
      trim: true,
    },

    // User ka email unique hona chahiye
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    // User ka encrypted password
    password: {
      type: String,
      required: true,
    },
  },
  {
    // Account create aur update hone ka time
    timestamps: true,
  }
);

// User model export karna
const User = mongoose.model("User", userSchema);

module.exports = User;
