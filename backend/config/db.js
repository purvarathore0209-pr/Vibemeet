
// Mongoose import karna
const mongoose = require("mongoose");

// MongoDB database connect karna
const connectDB = async () => {
  try {
    // Environment variable se MongoDB URL lena
    const conn = await mongoose.connect(process.env.MONGO_URI);

    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error("MongoDB Connection Failed:", error.message);
    process.exit(1);
  }
};

// Function export karna
module.exports = connectDB;
