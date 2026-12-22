
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Signup.css";

// Signup Component
function Signup() {

  // Form ki details store karne ke liye states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // API request ke time loading manage karna
  const [loading, setLoading] = useState(false);

  // Error message show karna
  const [error, setError] = useState("");

  // Successful signup ke baad navigate karna
  const navigate = useNavigate();

  // Signup form submit hone par function chalega
  const handleSignup = async (e) => {
    e.preventDefault();

    // Purana error clear karna
    setError("");

    // Check karna ki koi field empty toh nahi hai
    if (!name.trim() || !email.trim() || !password || !confirmPassword) {
      setError("Please fill all fields");
      return;
    }

    // Password match check
    if (password !== confirmPassword) {
      setError("Passwords do not match!");
      return;
    }

    // Password length check
    if (password.length < 6) {
      setError("Password must be at least 6 characters");
      return;
    }

    try {
      // Loading start karna
      setLoading(true);

      // Backend Signup API ko request bhejna
      const response = await fetch(
        "http://localhost:5000/api/auth/signup",
        {
          method: "POST",

          // JSON data bhejna
          headers: {
            "Content-Type": "application/json",
          },

          // User details backend ko bhejna
          body: JSON.stringify({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            password: password,
          }),
        }
      );

      // Backend ka response read karna
      const data = await response.json();

      // Agar signup fail hua toh error show karna
      if (!response.ok) {
        setError(data.message || "Signup failed. Please try again.");
        return;
      }

      // Success message show karna
      alert("Account created successfully! Please login.");

      // Login page par bhejna
      navigate("/login");

    } catch (error) {
      // Server connection error handle karna
      console.error("Signup Error:", error);
      setError("Unable to connect to server. Please try again.");
    } finally {
      // Loading stop karna
      setLoading(false);
    }
  };

  return (
    <div className="signup-page">

      {/* Signup Card */}
      <div className="signup-card">

        <h1>Vibemeet</h1>

        <h2>Create Account</h2>

        <p className="signup-subtitle">
          Join Vibemeet and start connecting.
        </p>

        {/* Signup Form */}
        <form onSubmit={handleSignup}>

          {/* Full Name */}
          <label>Full Name</label>
          <input
            type="text"
            placeholder="Enter your name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          {/* Email */}
          <label>Email Address</label>
          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          {/* Password */}
          <label>Password</label>
          <input
            type="password"
            placeholder="Create password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {/* Confirm Password */}
          <label>Confirm Password</label>
          <input
            type="password"
            placeholder="Confirm your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
          />

          {/* Error message show karna */}
          {error && (
            <p style={{ color: "red", marginTop: "10px" }}>
              {error}
            </p>
          )}

          {/* Signup Button */}
          <button type="submit" disabled={loading}>
            {loading ? "Creating Account..." : "Create Account"}
          </button>

        </form>

        {/* Login Link */}
        <p className="login-text">
          Already have an account? <a href="/login">Login</a>
        </p>

      </div>

    </div>
  );
}

export default Signup;
