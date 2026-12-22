import React, { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import socket from "../socket";
import "./MeetingRoom.css";

// ==================================================
// REMOTE VIDEO
// ==================================================

function RemoteVideo({ stream, name }) {
  const remoteVideoRef = useRef(null);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="video-placeholder">
      <video
        ref={remoteVideoRef}
        autoPlay
        playsInline
        className="local-video"
      />

      {/* Actual participant name */}
      <h3>{name || "Participant"}</h3>
    </div>
  );
}

// ==================================================
// MAIN MEETING ROOM COMPONENT
// ==================================================

function MeetingRoom() {
  const navigate = useNavigate();
  const { roomId } = useParams();

  // Video references
  const videoRef = useRef(null);
  const screenVideoRef = useRef(null);
  const chatEndRef = useRef(null);

  // Media streams
  const streamRef = useRef(null);
  const screenStreamRef = useRef(null);

  // WebRTC connections
  const peerConnections = useRef(new Map());
  const iceCandidatesQueue = useRef(new Map());

  const mountedRef = useRef(true);

  // ==================================================
  // RECORDING REFERENCES
  // ==================================================

  const mediaRecorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const recordingStreamRef = useRef(null);

  // Combined video recording ke liye canvas
  const recordingCanvasRef = useRef(null);
  const recordingAnimationRef = useRef(null);

  // Audio mixing ke liye
  const recordingAudioContextRef = useRef(null);
  const recordingAudioDestinationRef = useRef(null);

  // Local aur remote video elements
  const recordingLocalVideoRef = useRef(null);
  const recordingRemoteVideosRef = useRef(new Map());
  const recordingAudioSourcesRef = useRef(new Map());

  // Meeting states
  const [cameraOn, setCameraOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [screenSharing, setScreenSharing] = useState(false);

  const [remoteStreams, setRemoteStreams] = useState({});
  const [error, setError] = useState("");

  const [isHost, setIsHost] = useState(false);
  const [roleLoading, setRoleLoading] = useState(true);

  // Waiting Room states
  // Server se approval status aane tak checking state rahegi
  const [waitingStatus, setWaitingStatus] = useState("checking"); // "checking" | "waiting" | "approved" | "rejected"
  const [waitingMessage, setWaitingMessage] = useState(
    "Waiting for host approval..."
  );
  const [pendingRequests, setPendingRequests] = useState([]);

  // Chat states
  const [messages, setMessages] = useState([]);
  const [messageInput, setMessageInput] = useState("");

  // Current user details
  const [currentUserId, setCurrentUserId] = useState("");

  // Live participant list
  const [participants, setParticipants] = useState([]);

  // Recording states
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [isStartingRecording, setIsStartingRecording] = useState(false);
  const [isStoppingRecording, setIsStoppingRecording] = useState(false);

  // ==================================================
  // USER DETAILS
  // ==================================================

  useEffect(() => {
    try {
      const user = JSON.parse(
        localStorage.getItem("user") || "{}"
      );

      setCurrentUserId(
        String(user._id || user.id || "")
      );
    } catch (err) {
      console.error("User details error:", err);
    }
  }, []);

  // ==================================================
  // MEETING ROLE CHECK
  // ==================================================

  useEffect(() => {
    const checkMeetingRole = async () => {
      try {
        const token = localStorage.getItem("token");

        if (!token) {
          throw new Error(
            "Login session nahi mila. Dobara login karo."
          );
        }

        const response = await fetch(
          `http://localhost:5000/api/meetings/${roomId}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.message || "Meeting details nahi mil payi."
          );
        }

        if (data.meeting.status === "ended") {
          alert("Ye meeting already end ho chuki hai.");
          navigate("/dashboard");
          return;
        }

        setIsHost(data.meeting.isHost);
      } catch (err) {
        console.error("Meeting role error:", err);
        setError(err.message);
      } finally {
        setRoleLoading(false);
      }
    };

    checkMeetingRole();
  }, [roomId, navigate]);

  // ==================================================
  // LOCAL VIDEO PREVIEW
  // ==================================================

  useEffect(() => {
    if (screenSharing && screenVideoRef.current) {
      screenVideoRef.current.srcObject =
        screenStreamRef.current;
    } else if (!screenSharing && videoRef.current) {
      videoRef.current.srcObject =
        streamRef.current;
    }
  }, [screenSharing, waitingStatus]);

  // ==================================================
  // CHAT AUTO SCROLL
  // ==================================================

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages]);

  // ==================================================
  // WEBRTC CONNECTION
  // ==================================================

  useEffect(() => {
    mountedRef.current = true;

    // Process queued ICE candidates
    const processQueuedCandidates = async (
      remoteId,
      pc
    ) => {
      const queued =
        iceCandidatesQueue.current.get(remoteId) || [];

      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(
            new RTCIceCandidate(candidate)
          );
        } catch (err) {
          console.error(
            "Queued ICE candidate error:",
            err
          );
        }
      }

      iceCandidatesQueue.current.delete(remoteId);
    };

    // Create peer connection
    const createPeerConnection = (remoteId) => {
      if (peerConnections.current.has(remoteId)) {
        return peerConnections.current.get(remoteId);
      }

      const pc = new RTCPeerConnection({
        iceServers: [
          {
            urls: "stun:stun.l.google.com:19302",
          },
        ],
      });

      const localStream = streamRef.current;

      if (localStream) {
        localStream.getAudioTracks().forEach((track) => {
          pc.addTrack(track, localStream);
        });

        const screenTrack =
          screenStreamRef.current?.getVideoTracks()[0];

        const cameraTrack =
          localStream.getVideoTracks()[0];

        if (screenTrack && screenStreamRef.current) {
          pc.addTrack(
            screenTrack,
            screenStreamRef.current
          );
        } else if (cameraTrack) {
          pc.addTrack(cameraTrack, localStream);
        }
      }

      // Send ICE candidates
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit("ice-candidate", {
            target: remoteId,
            candidate: event.candidate,
          });
        }
      };

      // Receive remote video/audio
      pc.ontrack = (event) => {
        const remoteStream =
          event.streams[0] ||
          new MediaStream([event.track]);

        if (mountedRef.current) {
          setRemoteStreams((previous) => ({
            ...previous,
            [remoteId]: remoteStream,
          }));
        }
      };

      peerConnections.current.set(remoteId, pc);

      return pc;
    };

    // Create and send offer
    const makeOffer = async (remoteId) => {
      try {
        const pc = createPeerConnection(remoteId);

        const offer = await pc.createOffer();

        await pc.setLocalDescription(offer);

        socket.emit("offer", {
          target: remoteId,
          offer: pc.localDescription,
        });
      } catch (err) {
        console.error("Offer error:", err);
        setError("Call connection start nahi ho paya.");
      }
    };

    // Handle incoming offer
    const handleOffer = async ({ from, offer }) => {
      try {
        const pc = createPeerConnection(from);

        await pc.setRemoteDescription(
          new RTCSessionDescription(offer)
        );

        await processQueuedCandidates(from, pc);

        const answer = await pc.createAnswer();

        await pc.setLocalDescription(answer);

        socket.emit("answer", {
          target: from,
          answer: pc.localDescription,
        });
      } catch (err) {
        console.error("Offer receive error:", err);
      }
    };

    // Handle incoming answer
    const handleAnswer = async ({ from, answer }) => {
      try {
        const pc =
          peerConnections.current.get(from);

        if (!pc) return;

        await pc.setRemoteDescription(
          new RTCSessionDescription(answer)
        );

        await processQueuedCandidates(from, pc);
      } catch (err) {
        console.error("Answer receive error:", err);
      }
    };

    // Handle incoming ICE candidate
    const handleIceCandidate = async ({
      from,
      candidate,
    }) => {
      try {
        const pc =
          peerConnections.current.get(from);

        if (pc && pc.remoteDescription) {
          await pc.addIceCandidate(
            new RTCIceCandidate(candidate)
          );
        } else {
          const queued =
            iceCandidatesQueue.current.get(from) || [];

          queued.push(candidate);

          iceCandidatesQueue.current.set(
            from,
            queued
          );
        }
      } catch (err) {
        console.error("ICE candidate error:", err);
      }
    };

    // Handle participant leaving
    const handleUserLeft = ({ socketId }) => {
      const pc =
        peerConnections.current.get(socketId);

      if (pc) {
        pc.close();
        peerConnections.current.delete(socketId);
      }

      iceCandidatesQueue.current.delete(socketId);

      setRemoteStreams((previous) => {
        const updated = { ...previous };
        delete updated[socketId];
        return updated;
      });

      // Agar pending request wala user leave kar gaya toh list se hata do
      setPendingRequests((previous) =>
        previous.filter(
          (req) => req.socketId !== socketId
        )
      );
    };

    // Participant joined
    const handleUserJoined = ({ socketId }) => {
      console.log(
        "New participant joined:",
        socketId
      );
    };

    // Existing participants
    const handleExistingUsers = async (users) => {
      for (const remoteId of users) {
        await makeOffer(remoteId);
      }
    };

    // ==================================================
    // WAITING ROOM SOCKET HANDLERS
    // ==================================================

    // Host ko nayi join request aayegi
    const handleJoinRequest = (request) => {
      if (!mountedRef.current) return;

      setPendingRequests((previous) => {
        const alreadyExists = previous.some(
          (item) =>
            item.socketId === request.socketId
        );

        if (alreadyExists) return previous;

        return [...previous, request];
      });
    };

    // Participant ko waiting room ka status milega
    const handleWaitingRoomStatus = ({
      status,
      message,
    } = {}) => {
      if (!mountedRef.current) return;

      if (status) {
        setWaitingStatus(status);
      }

      if (message) {
        setWaitingMessage(message);
      }

      if (status === "rejected") {
        alert(
          message ||
            "Host ne aapki join request reject kar di hai."
        );
        socket.disconnect();
        navigate("/dashboard");
      }
    };

    // Host ne meeting end ki toh recording save karke redirect karo
    const handleMeetingEnded = async () => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        await stopRecording();
      }

      alert("Host ne meeting end kar di hai.");
      navigate("/dashboard");
    };

    // Receive chat message
    const handleReceiveMessage = (chatMessage) => {
      if (mountedRef.current) {
        setMessages((previous) => [
          ...previous,
          chatMessage,
        ]);
      }
    };

    // Receive updated participant list
    const handleParticipantsUpdated = (updatedParticipants) => {
      if (
        mountedRef.current &&
        Array.isArray(updatedParticipants)
      ) {
        setParticipants(updatedParticipants);
      }
    };

    // Host ne remove kiya toh recording save karke redirect karo
    const handleParticipantRemoved = async ({ message } = {}) => {
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        await stopRecording();
      }

      alert(
        message || "Host has removed you from the meeting."
      );

      socket.disconnect();
      navigate("/dashboard");
    };

    // Meeting error
    const handleMeetingError = (message) => {
      alert(message || "Meeting join nahi ho payi.");
      navigate("/dashboard");
    };

    // Register socket events
    socket.on("offer", handleOffer);
    socket.on("answer", handleAnswer);
    socket.on("ice-candidate", handleIceCandidate);
    socket.on("user-left", handleUserLeft);
    socket.on("user-joined", handleUserJoined);
    socket.on("existing-users", handleExistingUsers);
    socket.on("join-request", handleJoinRequest);
    socket.on(
      "waiting-room-status",
      handleWaitingRoomStatus
    );
    socket.on("meeting-ended", handleMeetingEnded);
    socket.on("receive-message", handleReceiveMessage);
    socket.on(
      "participants-updated",
      handleParticipantsUpdated
    );
    socket.on(
      "participant-removed",
      handleParticipantRemoved
    );
    socket.on("meeting-error", handleMeetingError);

    // Join meeting after socket connects
    const handleConnect = () => {
      socket.emit("join-room", roomId);
    };

    socket.on("connect", handleConnect);

    // Start camera and microphone
    const startMeeting = async () => {
      try {
        const stream =
          await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true,
          });

        if (!mountedRef.current) {
          stream.getTracks().forEach((track) => {
            track.stop();
          });
          return;
        }

        streamRef.current = stream;

        if (
          videoRef.current &&
          !screenStreamRef.current
        ) {
          videoRef.current.srcObject = stream;
        }

        const token = localStorage.getItem("token");

        if (!token) {
          setError(
            "Login session nahi mila. Dobara login karo."
          );
          return;
        }

        socket.connect();
      } catch (err) {
        console.error("Camera error:", err);
        setError(
          "Camera/Microphone permission allow karo."
        );
      }
    };

    startMeeting();

    // Cleanup
    return () => {
      mountedRef.current = false;

      socket.emit("leave-room");
      socket.disconnect();

      socket.off("connect", handleConnect);
      socket.off("offer", handleOffer);
      socket.off("answer", handleAnswer);
      socket.off("ice-candidate", handleIceCandidate);
      socket.off("user-left", handleUserLeft);
      socket.off("user-joined", handleUserJoined);
      socket.off("existing-users", handleExistingUsers);
      socket.off("join-request", handleJoinRequest);
      socket.off(
        "waiting-room-status",
        handleWaitingRoomStatus
      );
      socket.off("meeting-ended", handleMeetingEnded);
      socket.off("receive-message", handleReceiveMessage);
      socket.off(
        "participants-updated",
        handleParticipantsUpdated
      );
      socket.off(
        "participant-removed",
        handleParticipantRemoved
      );
      socket.off("meeting-error", handleMeetingError);

      peerConnections.current.forEach((pc) => {
        pc.close();
      });

      peerConnections.current.clear();
      iceCandidatesQueue.current.clear();

      // Camera aur screen tracks ko safely stop karo
      const stopMeetingMedia = () => {
        streamRef.current
          ?.getTracks()
          .forEach((track) => track.stop());

        screenStreamRef.current
          ?.getTracks()
          .forEach((track) => track.stop());

        streamRef.current = null;
        screenStreamRef.current = null;
      };

      // Recording active hai toh pehle recording complete karo
      const activeRecorder = mediaRecorderRef.current;

      if (
        activeRecorder &&
        activeRecorder.state !== "inactive"
      ) {
        // Stop event listener pehle attach karo
        activeRecorder.addEventListener(
          "stop",
          stopMeetingMedia,
          { once: true }
        );

        // Ab recording stop karo
        try {
          activeRecorder.stop();
        } catch (err) {
          console.error("Recording cleanup error:", err);
          stopMeetingMedia();
        }
      } else {
        // Recording active nahi hai toh media directly stop karo
        stopMeetingMedia();
      }
    };
  }, [roomId, navigate]);

  // ==================================================
  // ADMIT / REJECT WAITING PARTICIPANT - HOST ONLY
  // ==================================================

  const handleAdmitParticipant = (request) => {
    if (!isHost) return;

    // Host participant ko admit karne ki request bhej raha hai
    socket.emit("admit-participant", request.socketId);

    setPendingRequests((previous) =>
      previous.filter(
        (item) => item.socketId !== request.socketId
      )
    );
  };

  const handleRejectParticipant = (request) => {
    if (!isHost) return;

    // Host participant ki request reject kar raha hai
    socket.emit("reject-participant", request.socketId);

    setPendingRequests((previous) =>
      previous.filter(
        (item) => item.socketId !== request.socketId
      )
    );
  };

  // ==================================================
  // LEAVE WAITING ROOM
  // ==================================================

  const handleLeaveWaitingRoom = () => {
    socket.emit("leave-room");
    socket.disconnect();
    navigate("/dashboard");
  };

  // ==================================================
  // REMOVE PARTICIPANT - HOST ONLY
  // ==================================================

  const handleRemoveParticipant = (participant) => {
    if (!isHost) return;

    if (participant.isHost) {
      alert("Host ko meeting se remove nahi kar sakte.");
      return;
    }

    const confirmed = window.confirm(
      `${participant.name} ko meeting se remove karna hai?`
    );

    if (confirmed) {
      socket.emit(
        "remove-participant",
        participant.socketId
      );
    }
  };

  // ==================================================
  // SEND CHAT MESSAGE
  // ==================================================

  const handleSendMessage = (event) => {
    event.preventDefault();

    const cleanMessage = messageInput.trim();

    if (!cleanMessage) return;

    if (cleanMessage.length > 1000) {
      alert(
        "Message maximum 1000 characters ka ho sakta hai."
      );
      return;
    }

    if (!socket.connected) {
      alert("Chat connection available nahi hai.");
      return;
    }

    socket.emit("send-message", cleanMessage);

    setMessageInput("");
  };

  // ==================================================
  // FORMAT CHAT MESSAGE TIME
  // ==================================================

  const formatMessageTime = (time) => {
    return new Date(time).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ==================================================
  // CAMERA ON/OFF
  // ==================================================

  const toggleCamera = () => {
    const track =
      streamRef.current?.getVideoTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setCameraOn(track.enabled);
    }
  };

  // ==================================================
  // MICROPHONE ON/OFF
  // ==================================================

  const toggleMic = () => {
    const track =
      streamRef.current?.getAudioTracks()[0];

    if (track) {
      track.enabled = !track.enabled;
      setMicOn(track.enabled);
    }
  };

  // ==================================================
  // START SCREEN SHARING
  // ==================================================

  const startScreenShare = async () => {
    try {
      const screenStream =
        await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: false,
        });

      screenStreamRef.current = screenStream;

      setScreenSharing(true);

      const screenTrack =
        screenStream.getVideoTracks()[0];

      peerConnections.current.forEach((pc) => {
        const sender = pc
          .getSenders()
          .find(
            (item) => item.track?.kind === "video"
          );

        if (sender) {
          sender.replaceTrack(screenTrack);
        }
      });

      screenTrack.onended = () => {
        stopScreenShare();
      };
    } catch (err) {
      console.error("Screen share error:", err);
      setError("Screen sharing start nahi hui.");
    }
  };

  // ==================================================
  // STOP SCREEN SHARING
  // ==================================================

  const stopScreenShare = () => {
    const screenStream =
      screenStreamRef.current;

    if (!screenStream) return;

    screenStreamRef.current = null;

    screenStream.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });

    const cameraTrack =
      streamRef.current?.getVideoTracks()[0];

    peerConnections.current.forEach((pc) => {
      const sender = pc
        .getSenders()
        .find(
          (item) => item.track?.kind === "video"
        );

      if (sender && cameraTrack) {
        sender.replaceTrack(cameraTrack);
      }
    });

    setScreenSharing(false);
  };

  // ==================================================
  // RECORDING MEDIA SYNC
  // ==================================================

  // Hidden video element create/update karna
  const createRecordingVideo = (key, stream, name) => {
    const videoElement = document.createElement("video");

    videoElement.autoplay = true;
    videoElement.muted = true;
    videoElement.playsInline = true;
    videoElement.srcObject = stream;

    // Video ko screen ke bahar rakhna
    videoElement.style.position = "fixed";
    videoElement.style.left = "-10000px";
    videoElement.style.top = "0";
    videoElement.style.width = "320px";
    videoElement.style.height = "180px";

    document.body.appendChild(videoElement);

    videoElement.play().catch((err) => {
      console.warn("Recording video play error:", err);
    });

    return { video: videoElement, stream, name };
  };

  // Audio source add/update karna
  const syncRecordingAudio = (key, stream) => {
    const audioContext = recordingAudioContextRef.current;
    const destination = recordingAudioDestinationRef.current;

    if (!audioContext || !destination) return;

    const audioTracks = stream?.getAudioTracks() || [];

    const existing = recordingAudioSourcesRef.current.get(key);

    // Audio track available nahi hai
    if (audioTracks.length === 0) {
      if (existing) {
        existing.source.disconnect();
        recordingAudioSourcesRef.current.delete(key);
      }
      return;
    }

    // Current audio tracks ki IDs
    const currentTrackIds = audioTracks
      .map((track) => track.id)
      .sort()
      .join(",");

    // Existing audio tracks ki IDs
    const existingTrackIds = existing?.trackIds || "";

    // Agar audio tracks same hain toh dobara source mat banao
    if (existing && existingTrackIds === currentTrackIds) {
      return;
    }

    // Purana audio source remove karna
    if (existing) {
      existing.source.disconnect();
      recordingAudioSourcesRef.current.delete(key);
    }

    // Naya audio source create karna
    const audioStream = new MediaStream(audioTracks);

    const source = audioContext.createMediaStreamSource(audioStream);

    source.connect(destination);

    recordingAudioSourcesRef.current.set(key, {
      source,
      stream,
      trackIds: currentTrackIds,
    });
  };

  // Local aur remote participants ko recording mein sync karna
  const syncRecordingMedia = () => {
    if (!recordingCanvasRef.current) return;

    // Local camera ya screen stream
    const localStream = screenSharing
      ? screenStreamRef.current
      : streamRef.current;

    if (localStream) {
      const existingLocal = recordingLocalVideoRef.current;

      if (!existingLocal) {
        recordingLocalVideoRef.current =
          createRecordingVideo(
            "local",
            localStream,
            "You"
          );
      } else if (existingLocal.stream !== localStream) {
        existingLocal.video.srcObject = localStream;
        existingLocal.stream = localStream;

        existingLocal.video.play().catch(() => {});
      }

      syncRecordingAudio("local", streamRef.current);
    }

    // Remote participants add/update karna
    Object.entries(remoteStreams).forEach(([id, stream]) => {
      const existing = recordingRemoteVideosRef.current.get(id);

      if (!existing) {
        const participant = participants.find(
          (item) => String(item.socketId) === String(id)
        );

        const name = participant?.name || "Participant";

        recordingRemoteVideosRef.current.set(
          id,
          createRecordingVideo(id, stream, name)
        );
      } else if (existing.stream !== stream) {
        existing.video.srcObject = stream;
        existing.stream = stream;

        existing.video.play().catch(() => {});
      }

      syncRecordingAudio(id, stream);
    });

    // Jo participants meeting se leave kar chuke hain unhe remove karo
    const activeRemoteIds = new Set(
      Object.keys(remoteStreams)
    );

    recordingRemoteVideosRef.current.forEach((item, id) => {
      if (!activeRemoteIds.has(id)) {
        item.video.pause();
        item.video.srcObject = null;
        item.video.remove();

        recordingRemoteVideosRef.current.delete(id);

        const audioSource =
          recordingAudioSourcesRef.current.get(id);

        if (audioSource) {
          audioSource.source.disconnect();
          recordingAudioSourcesRef.current.delete(id);
        }
      }
    });
  };

  // Recording active hone par naye participants ko sync karna
  useEffect(() => {
    if (!isRecording) return;

    syncRecordingMedia();
  }, [remoteStreams, participants, screenSharing, isRecording]);

  // ==================================================
  // START MEETING RECORDING
  // ==================================================

  const startRecording = async () => {
    if (isStartingRecording || isStoppingRecording || isRecording) {
      return;
    }

    setIsStartingRecording(true);

    try {
      if (!window.MediaRecorder) {
        alert("Tumhara browser recording support nahi karta.");
        setIsStartingRecording(false);
        return;
      }

      if (!HTMLCanvasElement.prototype.captureStream) {
        alert("Canvas recording tumhare browser mein supported nahi hai.");
        setIsStartingRecording(false);
        return;
      }

      if (!streamRef.current) {
        alert("Camera/Microphone stream available nahi hai.");
        setIsStartingRecording(false);
        return;
      }

      // Recording canvas create karna
      const canvas = document.createElement("canvas");
      canvas.width = 1280;
      canvas.height = 720;

      const ctx = canvas.getContext("2d");

      if (!ctx) {
        throw new Error("Recording canvas create nahi ho paya.");
      }

      recordingCanvasRef.current = canvas;

      // Audio context create karna
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) {
        throw new Error("Audio recording supported nahi hai.");
      }

      const audioContext = new AudioContextClass();
      recordingAudioContextRef.current = audioContext;

      const audioDestination =
        audioContext.createMediaStreamDestination();

      recordingAudioDestinationRef.current = audioDestination;

      // Browser audio context resume karna
      if (audioContext.state === "suspended") {
        await audioContext.resume();
      }

      // Local aur remote videos sync karna
      syncRecordingMedia();

      // Canvas par videos draw karna
      const drawRecordingCanvas = () => {
        if (!recordingCanvasRef.current) return;

        const videos = [];

        // Local video
        if (recordingLocalVideoRef.current) {
          videos.push(recordingLocalVideoRef.current);
        }

        // Remote participants
        recordingRemoteVideosRef.current.forEach((item) => {
          videos.push(item);
        });

        // Background
        ctx.fillStyle = "#111827";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const totalVideos = Math.max(videos.length, 1);
        const columns = Math.ceil(Math.sqrt(totalVideos));
        const rows = Math.ceil(totalVideos / columns);

        const tileWidth = canvas.width / columns;
        const tileHeight = canvas.height / rows;

        videos.forEach((item, index) => {
          const x = (index % columns) * tileWidth;
          const y = Math.floor(index / columns) * tileHeight;

          // Video tile background
          ctx.fillStyle = "#1f2937";
          ctx.fillRect(
            x + 8,
            y + 8,
            tileWidth - 16,
            tileHeight - 16
          );

          // Video draw karna
          if (item.video.readyState >= 2) {
            try {
              ctx.drawImage(
                item.video,
                x + 8,
                y + 8,
                tileWidth - 16,
                tileHeight - 16
              );
            } catch (err) {
              console.warn("Video draw error:", err);
            }
          }

          // Participant name
          ctx.fillStyle = "rgba(0, 0, 0, 0.65)";
          ctx.fillRect(
            x + 8,
            y + tileHeight - 48,
            tileWidth - 16,
            40
          );

          ctx.fillStyle = "#ffffff";
          ctx.font = "bold 20px Arial";
          ctx.fillText(
            item.name || "Participant",
            x + 24,
            y + tileHeight - 22
          );
        });

        // Next frame
        recordingAnimationRef.current =
          requestAnimationFrame(drawRecordingCanvas);
      };

      drawRecordingCanvas();

      // Canvas video stream
      const canvasStream = canvas.captureStream(30);

      // Final recording stream
      const recordingStream = new MediaStream();

      canvasStream.getVideoTracks().forEach((track) => {
        recordingStream.addTrack(track);
      });

      audioDestination.stream.getAudioTracks().forEach((track) => {
        recordingStream.addTrack(track);
      });

      // Recording format check
      let mimeType = "";

      if (
        MediaRecorder.isTypeSupported(
          "video/webm;codecs=vp9,opus"
        )
      ) {
        mimeType = "video/webm;codecs=vp9,opus";
      } else if (
        MediaRecorder.isTypeSupported(
          "video/webm;codecs=vp8,opus"
        )
      ) {
        mimeType = "video/webm;codecs=vp8,opus";
      } else if (MediaRecorder.isTypeSupported("video/webm")) {
        mimeType = "video/webm";
      } else {
        throw new Error("Recording format supported nahi hai.");
      }

      recordedChunksRef.current = [];

      const recorder = new MediaRecorder(recordingStream, {
        mimeType,
      });

      mediaRecorderRef.current = recorder;
      recordingStreamRef.current = recordingStream;

      // Recording start event
      recorder.onstart = () => {
        setIsStartingRecording(false);
        setIsRecording(true);

        alert("Meeting recording started!");
      };

      // Recording data collect karna
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      // Recording complete hone par download
      recorder.onstop = () => {
        const blob = new Blob(recordedChunksRef.current, {
          type: mimeType,
        });

        if (blob.size > 0) {
          const downloadUrl = URL.createObjectURL(blob);
          const link = document.createElement("a");

          link.href = downloadUrl;
          link.download = `Vibemeet-${roomId}-${Date.now()}.webm`;

          document.body.appendChild(link);
          link.click();
          link.remove();

          setTimeout(() => {
            URL.revokeObjectURL(downloadUrl);
          }, 1000);

          alert("Recording downloaded successfully!");
        } else {
          alert("Recording file empty hai.");
        }

        // Animation stop karna
        if (recordingAnimationRef.current) {
          cancelAnimationFrame(recordingAnimationRef.current);
          recordingAnimationRef.current = null;
        }

        // Hidden video elements remove karna
        if (recordingLocalVideoRef.current) {
          recordingLocalVideoRef.current.video.pause();
          recordingLocalVideoRef.current.video.srcObject = null;
          recordingLocalVideoRef.current.video.remove();
          recordingLocalVideoRef.current = null;
        }

        recordingRemoteVideosRef.current.forEach((item) => {
          item.video.pause();
          item.video.srcObject = null;
          item.video.remove();
        });

        recordingRemoteVideosRef.current.clear();

        // Audio sources disconnect karna
        recordingAudioSourcesRef.current.forEach((item) => {
          item.source.disconnect();
        });

        recordingAudioSourcesRef.current.clear();

        // Sirf recording output tracks stop karna
        recordingStream.getTracks().forEach((track) => track.stop());
        canvasStream.getTracks().forEach((track) => track.stop());

        // Audio context close karna
        if (audioContext.state !== "closed") {
          audioContext.close().catch(() => {});
        }

        recordingCanvasRef.current = null;
        recordingAudioContextRef.current = null;
        recordingAudioDestinationRef.current = null;
        recordingStreamRef.current = null;
        mediaRecorderRef.current = null;
        recordedChunksRef.current = [];

        setIsRecording(false);
        setIsStartingRecording(false);
        setIsStoppingRecording(false);
      };

      recorder.onerror = (event) => {
        console.error("Recording error:", event.error);
        setError("Recording mein problem aa gayi.");
        setIsStartingRecording(false);
        stopRecording();
      };

      recorder.start(1000);

      setRecordingTime(0);

    } catch (err) {
      console.error("Start Recording Error:", err);

      // Error hone par recording resources clean karna
      if (recordingAnimationRef.current) {
        cancelAnimationFrame(recordingAnimationRef.current);
        recordingAnimationRef.current = null;
      }

      recordingRemoteVideosRef.current.forEach((item) => {
        item.video.remove();
      });

      recordingRemoteVideosRef.current.clear();

      if (recordingLocalVideoRef.current) {
        recordingLocalVideoRef.current.video.remove();
        recordingLocalVideoRef.current = null;
      }

      recordingAudioSourcesRef.current.forEach((item) => {
        item.source.disconnect();
      });

      recordingAudioSourcesRef.current.clear();

      if (
        recordingAudioContextRef.current &&
        recordingAudioContextRef.current.state !== "closed"
      ) {
        recordingAudioContextRef.current.close().catch(() => {});
      }

      recordingCanvasRef.current = null;
      recordingAudioContextRef.current = null;
      recordingAudioDestinationRef.current = null;

      if (recordingStreamRef.current) {
        recordingStreamRef.current.getTracks().forEach((track) => {
          track.stop();
        });
        recordingStreamRef.current = null;
      }

      mediaRecorderRef.current = null;
      recordedChunksRef.current = [];

      setIsRecording(false);
      setIsStartingRecording(false);
      alert(err.message || "Recording start nahi ho payi.");
    }
  };

  // ==================================================
  // STOP MEETING RECORDING
  // ==================================================

  const stopRecording = () => {
    return new Promise((resolve) => {
      const recorder = mediaRecorderRef.current;

      // Agar recording already stop ho chuki hai
      if (!recorder || recorder.state === "inactive") {
        setIsRecording(false);
        setIsStoppingRecording(false);
        resolve();
        return;
      }

      // Stop process start
      setIsStoppingRecording(true);

      const handleRecordingStopped = () => {
        setIsRecording(false);
        setIsStoppingRecording(false);
        resolve();
      };

      recorder.addEventListener(
        "stop",
        handleRecordingStopped,
        { once: true }
      );

      try {
        recorder.stop();
      } catch (err) {
        console.error("Stop Recording Error:", err);

        recorder.removeEventListener(
          "stop",
          handleRecordingStopped
        );

        setIsRecording(false);
        setIsStoppingRecording(false);
        resolve();
      }
    });
  };

  // ==================================================
  // RECORDING TIMER
  // ==================================================

  useEffect(() => {
    if (!isRecording) return;

    const timer = setInterval(() => {
      setRecordingTime((previous) => previous + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [isRecording]);

  // ==================================================
  // FORMAT RECORDING TIMER
  // ==================================================

  const formatRecordingTime = () => {
    const minutes = Math.floor(
      recordingTime / 60
    );

    const seconds = recordingTime % 60;

    return (
      `${String(minutes).padStart(2, "0")}:` +
      `${String(seconds).padStart(2, "0")}`
    );
  };

  // ==================================================
  // COPY MEETING INVITE LINK
  // ==================================================

  const handleCopyMeetingLink = async () => {
    try {
      const meetingLink =
        `${window.location.origin}/meeting/${roomId}`;

      await navigator.clipboard.writeText(
        meetingLink
      );

      alert(
        "Meeting link copied successfully!"
      );
    } catch (err) {
      console.error("Copy Link Error:", err);

      alert(
        "Unable to copy meeting link."
      );
    }
  };

  // ==================================================
  // LEAVE / END MEETING
  // ==================================================

  const handleLeaveMeeting = async () => {
    try {
      // Recording chal rahi hai toh pehle download complete hone do
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        await stopRecording();
      }

      socket.emit("leave-room");

      if (!isHost) {
        navigate("/dashboard");
        return;
      }

      const token =
        localStorage.getItem("token");

      const response = await fetch(
        `http://localhost:5000/api/meetings/end/${roomId}`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.message || "Meeting end nahi hui."
        );
      }

      alert("Meeting successfully ended!");

      navigate("/dashboard");

    } catch (err) {
      console.error(
        "Leave/End Meeting Error:",
        err
      );

      alert(err.message);
    }
  };

  // ==================================================
  // WAITING ROOM SCREEN (FOR PARTICIPANT)
  // ==================================================

  if (
    !isHost &&
    (waitingStatus === "checking" || waitingStatus === "waiting")
  ) {
    return (
      <div className="waiting-room-screen">
        <div className="waiting-room-card">
          <div className="waiting-room-icon">⏳</div>
          <h2>
            {waitingStatus === "checking"
              ? "Connecting to meeting..."
              : "Waiting for host approval"}
          </h2>
          <p>
            {waitingStatus === "checking"
              ? "Please wait while we connect you."
              : waitingMessage}
          </p>
          <p className="waiting-room-id">
            Meeting ID: <strong>{roomId}</strong>
          </p>

          <button
            type="button"
            className="leave-waiting-btn"
            onClick={handleLeaveWaitingRoom}
          >
            Leave Waiting Room
          </button>
        </div>
      </div>
    );
  }

  // ==================================================
  // MAIN UI
  // ==================================================

  return (
    <div className="meeting-room">

      {/* MEETING HEADER */}

      <div className="meeting-header">
        <h2>Vibemeet</h2>

        <div className="meeting-header-actions">
          <span>
            Meeting ID: {roomId}
          </span>

          <button
            className="copy-link-btn"
            onClick={handleCopyMeetingLink}
          >
            🔗 Copy Invite Link
          </button>
        </div>
      </div>

      {/* MEETING CONTENT */}

      <div className="meeting-content">

        {/* VIDEO AREA */}

        <div className="video-area">

          {/* Local video or screen preview */}

          <div className="video-placeholder">

            {screenSharing ? (
              <>
                <video
                  ref={screenVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className="screen-video"
                />

                <h3>Your Screen</h3>
              </>
            ) : cameraOn ? (
              <>
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="local-video"
                />

                <h3>You</h3>
              </>
            ) : (
              <>
                <div className="user-avatar">
                  P
                </div>

                <h3>You</h3>
                <p>Camera OFF</p>
              </>
            )}

          </div>

          {/* Remote participants */}

          {Object.entries(remoteStreams).map(
            ([id, stream]) => {
              const participant = participants.find(
                (item) =>
                  String(item.socketId) === String(id)
              );

              return (
                <RemoteVideo
                  key={id}
                  stream={stream}
                  name={participant?.name || "Participant"}
                />
              );
            }
          )}

          {/* Error message */}

          {error && (
            <p className="camera-error">
              {error}
            </p>
          )}

        </div>

        {/* CHAT AND PARTICIPANTS PANEL */}

        <div className="chat-panel">

          {/* WAITING ROOM PENDING REQUESTS (HOST ONLY) */}

          {isHost && pendingRequests.length > 0 && (
            <div className="waiting-requests-panel">
              <div className="participants-header">
                <h3>⏳ Waiting Room</h3>
                <span>
                  {pendingRequests.length} pending
                </span>
              </div>

              <div className="waiting-requests-list">
                {pendingRequests.map((request) => (
                  <div
                    className="waiting-request-item"
                    key={request.socketId}
                  >
                    <div className="participant-details">
                      <span className="participant-avatar">
                        {(request.name || "P")
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                      <strong>
                        {request.name || "Participant"}
                      </strong>
                    </div>

                    <div className="waiting-request-actions">
                      <button
                        type="button"
                        className="admit-btn"
                        onClick={() =>
                          handleAdmitParticipant(request)
                        }
                      >
                        Admit
                      </button>

                      <button
                        type="button"
                        className="reject-btn"
                        onClick={() =>
                          handleRejectParticipant(request)
                        }
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LIVE PARTICIPANTS */}

          <div className="participants-panel">

            <div className="participants-header">
              <h3>👥 Participants</h3>

              <span>
                {participants.length} online
              </span>
            </div>

            <div className="participants-list">

              {participants.length === 0 ? (
                <p className="participants-empty">
                  Waiting for participants...
                </p>
              ) : (
                participants.map((participant) => (
                  <div
                    className="participant-item"
                    key={participant.socketId}
                  >

                    <div className="participant-details">

                      <span className="participant-avatar">
                        {(participant.name || "P")
                          .charAt(0)
                          .toUpperCase()}
                      </span>

                      <div className="participant-name-role">

                        <strong>
                          {String(participant.userId) === currentUserId
                            ? `${participant.name} (You)`
                            : participant.name}
                        </strong>

                        {participant.isHost && (
                          <small className="host-label">
                            Host
                          </small>
                        )}

                      </div>
                    </div>

                    {/* Host can remove other participants */}

                    {isHost &&
                      !participant.isHost &&
                      String(participant.userId) !== currentUserId && (
                        <button
                          type="button"
                          className="remove-participant-btn"
                          onClick={() =>
                            handleRemoveParticipant(participant)
                          }
                        >
                          Remove
                        </button>
                      )}

                  </div>
                ))
              )}

            </div>
          </div>

          {/* CHAT HEADER */}

          <div className="chat-header">
            <h3>💬 Meeting Chat</h3>

            <span>
              {messages.length} messages
            </span>
          </div>

          {/* CHAT MESSAGES */}

          <div className="chat-messages">

            {messages.length === 0 ? (
              <div className="chat-empty">
                <span>💬</span>
                <p>No messages yet</p>
                <small>
                  Start the conversation!
                </small>
              </div>
            ) : (
              messages.map((msg) => {
                const isOwnMessage =
                  String(msg.senderId) === currentUserId;

                return (
                  <div
                    key={msg.id}
                    className={`chat-message ${
                      isOwnMessage
                        ? "own-message"
                        : ""
                    }`}
                  >
                    <div className="chat-message-info">
                      <strong>
                        {isOwnMessage
                          ? "You"
                          : msg.senderName}
                      </strong>

                      <span>
                        {formatMessageTime(msg.time)}
                      </span>
                    </div>

                    <p>{msg.message}</p>
                  </div>
                );
              })
            )}

            <div ref={chatEndRef} />

          </div>

          {/* CHAT INPUT */}

          <form
            className="chat-input-area"
            onSubmit={handleSendMessage}
          >
            <input
              type="text"
              placeholder="Type a message..."
              value={messageInput}
              onChange={(event) =>
                setMessageInput(event.target.value)
              }
              maxLength={1000}
            />

            <button
              type="submit"
              disabled={!messageInput.trim()}
            >
              Send
            </button>
          </form>

        </div>
      </div>

      {/* MEETING CONTROLS */}

      <div className="meeting-controls">

        {/* Microphone */}

        <button onClick={toggleMic}>
          {micOn
            ? "🎤 Mic ON"
            : "🔇 Mic OFF"}
        </button>

        {/* Camera */}

        <button onClick={toggleCamera}>
          {cameraOn
            ? "📹 Camera ON"
            : "🚫 Camera OFF"}
        </button>

        {/* Screen sharing */}

        <button
          onClick={
            screenSharing
              ? stopScreenShare
              : startScreenShare
          }
        >
          {screenSharing
            ? "⏹ Stop Sharing"
            : "🖥️ Share Screen"}
        </button>

        {/* Recording */}

        <button
          className={
            isRecording
              ? "recording-active"
              : "recording-btn"
          }
          onClick={
            isRecording
              ? stopRecording
              : startRecording
          }
          disabled={
            roleLoading ||
            isStartingRecording ||
            isStoppingRecording
          }
        >
          {isStartingRecording
            ? "⏳ Starting Recording..."
            : isStoppingRecording
            ? "⏳ Saving Recording..."
            : isRecording
            ? `⏹ Stop Recording (${formatRecordingTime()})`
            : "🔴 Start Recording"}
        </button>

        {/* Leave / End meeting */}

        <button
          className="leave-btn"
          onClick={handleLeaveMeeting}
          disabled={
            roleLoading ||
            isStartingRecording ||
            isStoppingRecording
          }
        >
          {roleLoading
            ? "Checking..."
            : isHost
            ? "End Meeting"
            : "Leave Meeting"}
        </button>

      </div>

    </div>
  );
}

export default MeetingRoom;