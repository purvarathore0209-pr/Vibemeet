
const jwt = require("jsonwebtoken");

// JWT Authentication Middleware
const authMiddleware = (req, res, next) => {
  try {
    // Request header se token lena
    const authHeader = req.headers.authorization;

    // Check karo token available hai ya nahi
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        message: "Access denied. No token provided.",
      });
    }

    // Bearer ke baad wala token extract karna
    const token = authHeader.split(" ")[1];

    // JWT token verify karna
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Decoded user ID request mein attach karna
    req.userId = decoded.userId;

    // Next middleware ya route par bhejna
    next();

  } catch (error) {
    return res.status(401).json({
      message: "Invalid or expired token.",
    });
  }
};

module.exports = authMiddleware;
