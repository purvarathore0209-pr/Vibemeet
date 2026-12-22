
import React from "react";

// React Router imports
import {
  BrowserRouter,
  Routes,
  Route,
  Link,
  Navigate
} from "react-router-dom";

// Components import
import Login from "./components/Login";
import Signup from "./components/Signup";

// Pages import
import Dashboard from "./pages/Dashboard";
import MeetingRoom from "./pages/MeetingRoom";

// Profile files src folder ke andar hain
import Profile from "./Profile";

// CSS import
import "./App.css";


// ==================================================
// PROTECTED ROUTE
// ==================================================

// Login ke bina private pages access nahi karne dena
function ProtectedRoute({ children }) {

  // LocalStorage se JWT token check karna
  const token = localStorage.getItem("token");

  // Token nahi hai toh Login page par bhejna
  if (!token) {
    return <Navigate to="/login" replace />;
  }

  // Token available hai toh requested page show karna
  return children;
}


// ==================================================
// HOME COMPONENT
// ==================================================

function Home() {
  return (
    <div className="app">

      {/* NAVBAR */}
      <nav className="navbar">

        <div className="logo">
          <span>V</span> Vibemeet
        </div>

        <div className="nav-links">
          <Link to="/">Home</Link>
          <a href="#features">Features</a>
          <a href="#about">About</a>
        </div>

        <div className="nav-buttons">

          <Link to="/login">
            <button className="login-btn">
              Log in
            </button>
          </Link>

          <Link to="/signup">
            <button className="signup-btn">
              Sign up free
            </button>
          </Link>

        </div>

      </nav>


      {/* HERO SECTION */}
      <section className="hero" id="home">

        <div className="hero-content">

          <span className="tagline">
            CONNECT • COMMUNICATE • COLLABORATE
          </span>

          <h1>
            Video meetings
            <br />
            made <span>simple.</span>
          </h1>

          <p>
            Connect with your friends, teams and colleagues
            from anywhere in the world. Experience seamless
            video meetings with Vibemeet.
          </p>

          <div className="hero-buttons">

            <Link to="/dashboard">
              <button className="primary-btn">
                Start a Meeting →
              </button>
            </Link>

            <Link to="/dashboard">
              <button className="secondary-btn">
                Join a Meeting
              </button>
            </Link>

          </div>

          <div className="hero-info">
            <span>✓ HD Video Quality</span>
            <span>✓ Secure Meetings</span>
          </div>

        </div>


        {/* MEETING PREVIEW */}
        <div className="hero-image">

          <div className="meeting-card">

            <div className="meeting-header">
              <span>● Live Meeting</span>
              <span>12:45</span>
            </div>

            <div className="video-grid">

              <div className="video-person person-one">
                <div className="avatar">👩🏻</div>
                <span>Sarah</span>
              </div>

              <div className="video-person person-two">
                <div className="avatar">👨🏻</div>
                <span>John</span>
              </div>

              <div className="video-person person-three">
                <div className="avatar">👩🏽</div>
                <span>Emily</span>
              </div>

              <div className="video-person person-four">
                <div className="avatar">👨🏽</div>
                <span>David</span>
              </div>

            </div>

            <div className="meeting-controls">
              <span>🎤</span>
              <span>📹</span>
              <span>🖥️</span>
              <span>💬</span>
              <span className="end-call">☎</span>
            </div>

          </div>

        </div>

      </section>


      {/* FEATURES SECTION */}
      <section className="features" id="features">

        <h2>Everything you need to connect</h2>

        <p className="section-subtitle">
          Powerful features for better communication.
        </p>

        <div className="feature-container">

          <div className="feature-card">
            <div className="feature-icon">📹</div>
            <h3>HD Video Calling</h3>
            <p>Enjoy clear and smooth video meetings.</p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">🖥️</div>
            <h3>Screen Sharing</h3>
            <p>Share your screen and collaborate easily.</p>
          </div>

          <div className="feature-card">
            <div className="feature-icon">💬</div>
            <h3>Live Chat</h3>
            <p>Communicate with participants instantly.</p>
          </div>

        </div>

      </section>


      {/* FOOTER */}
      <footer id="about">

        <h2>Vibemeet</h2>

        <p>
          Bringing people closer, one meeting at a time.
        </p>

        <p>
          © 2026 Vibemeet. All rights reserved.
        </p>

      </footer>

    </div>
  );
}


// ==================================================
// MAIN APP COMPONENT
// ==================================================

function App() {

  return (
    <BrowserRouter>

      <Routes>

        {/* PUBLIC ROUTES */}

        <Route
          path="/"
          element={<Home />}
        />

        <Route
          path="/login"
          element={<Login />}
        />

        <Route
          path="/signup"
          element={<Signup />}
        />


        {/* PROTECTED DASHBOARD ROUTE */}

        <Route
          path="/dashboard"
          element={
            <ProtectedRoute>
              <Dashboard />
            </ProtectedRoute>
          }
        />


        {/* PROTECTED PROFILE ROUTE */}

        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <Profile />
            </ProtectedRoute>
          }
        />


        {/* PROTECTED MEETING ROOM ROUTE */}

        <Route
          path="/meeting/:roomId"
          element={
            <ProtectedRoute>
              <MeetingRoom />
            </ProtectedRoute>
          }
        />

        {/* UNKNOWN ROUTES */}
        <Route
          path="*"
          element={<Navigate to="/" replace />}
        />

      </Routes>

    </BrowserRouter>
  );
}


// App export karna
export default App;
