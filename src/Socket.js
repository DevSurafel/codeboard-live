import { io } from "socket.io-client";

// REACT_APP_BACKEND_URL points the UI at a separately deployed backend.
// Without it, development uses the local server and production uses the
// same origin (server.js serves the build).
export const BACKEND_URL =
  process.env.REACT_APP_BACKEND_URL ||
  (process.env.NODE_ENV === "development" ? "http://localhost:8000" : window.location.origin);

const SOCKET_CONFIG = {
  reconnectionAttempts: 5,
  reconnectionDelay: 2000,
  timeout: 20000,
  transports: ["websocket", "polling"],
  autoConnect: false,
  withCredentials: true,
};

// Resolves once the socket is connected, rejects on the first connection error.
export const initSocket = () => {
  const socket = io(BACKEND_URL, SOCKET_CONFIG);

  return new Promise((resolve, reject) => {
    const cleanup = () => {
      socket.off("connect", onConnect);
      socket.off("connect_error", onError);
    };
    const onConnect = () => {
      cleanup();
      resolve(socket);
    };
    const onError = (err) => {
      cleanup();
      socket.disconnect();
      reject(new Error(`Failed to connect: ${err.message}`));
    };
    socket.once("connect", onConnect);
    socket.once("connect_error", onError);
    socket.connect();
  });
};

export const disconnectSocket = (socket) => {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
  }
};
