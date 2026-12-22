
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Dashboard.css";

// Dashboard Component
function Dashboard() {
  const navigate = useNavigate();

  // Join meeting ke liye Meeting ID
  const [meetingId, setMeetingId] = useState("");

  // Loading states
  const [creating, setCreating] = useState(false);
  const [joining, setJoining] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(true);

  // Meeting history store karna
  const [meetings, setMeetings] = useState([]);
  const [historyError, setHistoryError] = useState("");

  // Login ke baad localStorage se user details lena
  const user = JSON.parse(localStorage.getItem("user") || "null");

  // JWT token lena
  const token = localStorage.getItem("token");

  // ================= FETCH MEETING HISTORY =================

  const fetchMeetingHistory = async () => {
    try {
      if (!token) {
        navigate("/login");
        return;
      }

      setHistoryLoading(true);
      setHistoryError("");

      // Backend Meeting History API call
      const response = await fetch(
        "http://localhost:5000/api/meetings/history",
        {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to fetch meeting history");
      }

      // Meetings state update karna
      setMeetings(data.meetings || []);
    } catch (error) {
      console.error("Meeting History Error:", error);
      setHistoryError(error.message);
    } finally {
      setHistoryLoading(false);
    }
  };

  // Page load hone par meeting history fetch karna
  useEffect(() => {
    fetchMeetingHistory();
  }, []);

  // ================= CREATE MEETING =================

  const handleCreateMeeting = async () => {
    try {
      if (!token) {
        alert("Please login first!");
        navigate("/login");
        return;
      }

      setCreating(true);

      const response = await fetch(
        "http://localhost:5000/api/meetings/create",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Meeting creation failed");
      }

      const newMeetingId = data.meeting.roomId;

      alert("Meeting created successfully!");

      navigate(`/meeting/${newMeetingId}`);
    } catch (error) {
      console.error("Create Meeting Error:", error);
      alert(error.message || "Unable to create meeting");
    } finally {
      setCreating(false);
    }
  };

  // ================= JOIN MEETING =================

  const handleJoinMeeting = async () => {
    try {
      const enteredId = meetingId.trim().toUpperCase();

      if (!enteredId) {
        alert("Please enter a Meeting ID!");
        return;
      }

      if (!token) {
        alert("Please login first!");
        navigate("/login");
        return;
      }

      setJoining(true);

      const response = await fetch(
        `http://localhost:5000/api/meetings/join/${encodeURIComponent(enteredId)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Unable to join meeting");
      }

      alert("Meeting joined successfully!");

      navigate(`/meeting/${enteredId}`);
    } catch (error) {
      console.error("Join Meeting Error:", error);
      alert(error.message || "Unable to join meeting");
    } finally {
      setJoining(false);
    }
  };

  // ================= LOGOUT =================

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");

    alert("Logged out successfully!");

    navigate("/login");
  };

  // ================= DATE FORMAT =================

  const formatDate = (date) => {
    return new Date(date).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ================= DASHBOARD UI =================

  return (
    <div className="dashboard-page">

      {/* Dashboard Navbar */}
      <nav className="dashboard-navbar">

        <h2>
          <span>V</span> Vibemeet
        </h2>

        {/* Navbar buttons */}
        <div className="dashboard-nav-buttons">

          {/* Profile page open karna */}
          <button onClick={() => navigate("/profile")}>
            👤 My Profile
          </button>

          {/* Logout karna */}
          <button onClick={handleLogout}>
            Logout
          </button>

        </div>

      </nav>

      <div className="dashboard-container">

        {/* Welcome Section */}
        <div className="dashboard-welcome">

          <h1>
            Welcome{user?.name ? `, ${user.name}` : " to Vibemeet"}!
          </h1>

          <p>
            Connect with your friends and team through video meetings.
          </p>

          {user?.email && (
            <p>Logged in as: {user.email}</p>
          )}

        </div>

        {/* Meeting Options */}
        <div className="meeting-options">

          {/* Create Meeting Card */}
          <div className="dashboard-card">

            <div className="dashboard-icon">📹</div>

            <h3>Create New Meeting</h3>

            <p>
              Start a new video meeting and invite participants.
            </p>

            <button
              onClick={handleCreateMeeting}
              disabled={creating}
            >
              {creating ? "Creating Meeting..." : "Create Meeting"}
            </button>

          </div>

          {/* Join Meeting Card */}
          <div className="dashboard-card">

            <div className="dashboard-icon">👥</div>

            <h3>Join Meeting</h3>

            <p>
              Enter a meeting ID to join an existing meeting.
            </p>

            <input
              type="text"
              placeholder="Enter Meeting ID"
              value={meetingId}
              onChange={(e) => setMeetingId(e.target.value)}
            />

            <button
              onClick={handleJoinMeeting}
              disabled={joining}
            >
              {joining ? "Joining Meeting..." : "Join Meeting"}
            </button>

          </div>

        </div>

        {/* ================= MEETING HISTORY ================= */}

        <div className="recent-meetings">

          <div className="history-heading">

            <h2>Meeting History</h2>

            <button
              onClick={fetchMeetingHistory}
              disabled={historyLoading}
            >
              {historyLoading ? "Loading..." : "↻ Refresh"}
            </button>

          </div>

          {/* Loading */}
          {historyLoading && (
            <div className="empty-meetings">
              <p>Loading meeting history...</p>
            </div>
          )}

          {/* Error */}
          {!historyLoading && historyError && (
            <div className="empty-meetings">
              <p>{historyError}</p>
            </div>
          )}

          {/* No meetings */}
          {!historyLoading &&
            !historyError &&
            meetings.length === 0 && (

              <div className="empty-meetings">

                <div>📅</div>

                <p>No meetings yet</p>

                <span>
                  Your recent meetings will appear here.
                </span>

              </div>
            )}

          {/* Meeting List */}
          {!historyLoading &&
            !historyError &&
            meetings.length > 0 && (

              <div className="meeting-history-list">

                {meetings.map((meeting) => {

                  // Host ID compare karna
                  const hostId =
                    typeof meeting.host === "object"
                      ? meeting.host?._id
                      : meeting.host;

                  const isHost =
                    String(hostId) === String(user?.id || user?._id);

                  return (
                    <div
                      className="meeting-history-card"
                      key={meeting._id}
                    >

                      <div className="history-meeting-info">

                        <h3>
                          Meeting ID: {meeting.roomId}
                        </h3>

                        <p>
                          📅 {formatDate(meeting.createdAt)}
                        </p>

                        <p>
                          👥 Participants: {meeting.participants?.length || 0}
                        </p>

                        <p>
                          Role: {isHost ? "Host" : "Participant"}
                        </p>

                      </div>

                      <div className="history-meeting-action">

                        <span
                          className={`meeting-status ${
                            meeting.status === "active"
                              ? "status-active"
                              : "status-ended"
                          }`}
                        >
                          {meeting.status}
                        </span>

                        {meeting.status === "active" && (

                          <button
                            onClick={() =>
                              navigate(`/meeting/${meeting.roomId}`)
                            }
                          >
                            Join Again
                          </button>

                        )}

                      </div>

                    </div>
                  );
                })}

              </div>
            )}

        </div>

      </div>

    </div>
  );
}

export default Dashboard;
