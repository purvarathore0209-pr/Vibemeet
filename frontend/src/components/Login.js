
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Login.css";

// Login Component
function Login() {

  // Email aur password store karne ke liye states
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // Loading aur error manage karna
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Successful login ke baad Dashboard par jana
  const navigate = useNavigate();

  // Login form submit hone par function chalega
  const handleLogin = async (e) => {
    e.preventDefault();

    // Purana error clear karna
    setError("");

    // Empty fields check karna
    if (!email.trim() || !password) {
      setError("Please enter email and password");
      return;
    }

    try {
      // Loading start karna
      setLoading(true);

      // Backend Login API ko request bhejna
      const response = await fetch(
        "http://localhost:5000/api/auth/login",
        {
          method: "POST",

          // JSON data bhejna
          headers: {
            "Content-Type": "application/json",
          },

          // Email aur password backend ko bhejna
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password: password,
          }),
        }
      );

      // Backend response read karna
      const data = await response.json();

      // Login fail hone par error show karna
      if (!response.ok) {
        setError(data.message || "Invalid email or password");
        return;
      }

      // JWT token browser ke localStorage mein save karna
      localStorage.setItem("token", data.token);

      // User details localStorage mein save karna
      localStorage.setItem("user", JSON.stringify(data.user));

      // Success message
      alert("Login successful!");

      // Dashboard par navigate karna
      navigate("/dashboard");

    } catch (error) {
      // Server connection error handle karna
      console.error("Login Error:", error);
      setError("Unable to connect to server. Please try again.");
    } finally {
      // Loading stop karna
      setLoading(false);
    }
  };

  return (
    <div className="login-page">

      {/* Login Card */}
      <div className="login-card">

        {/* Website Name */}
        <h1>Vibemeet</h1>

        {/* Page Heading */}
        <h2>Welcome Back!</h2>

        <p className="login-subtitle">
          Login to continue your meetings.
        </p>

        {/* Login Form */}
        <form onSubmit={handleLogin}>

          {/* Email Input */}
          <label>Email Address</label>
          <input
            type="email"
            placeholder="Enter your email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />

          {/* Password Input */}
          <label>Password</label>
          <input
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />

          {/* Error message show karna */}
          {error && (
            <p style={{ color: "red", marginTop: "10px" }}>
              {error}
            </p>
          )}

          {/* Submit Button */}
          <button type="submit" disabled={loading}>
            {loading ? "Logging in..." : "Login"}
          </button>

        </form>

        {/* Signup Link */}
        <p className="signup-text">
          Don't have an account? <a href="/signup">Sign up</a>
        </p>

      </div>

    </div>
  );
}

export default Login;
