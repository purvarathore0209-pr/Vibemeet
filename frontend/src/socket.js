
import { io } from "socket.io-client";

// Backend Socket.IO server se connection
const socket = io("http://localhost:5000", {
  autoConnect: false,

  // Login ke baad localStorage se JWT token lena
  auth: (callback) => {
    callback({
      token: localStorage.getItem("token"),
    });
  },
});

export default socket;
