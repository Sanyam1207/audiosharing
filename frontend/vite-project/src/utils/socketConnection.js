import { io } from "socket.io-client";

let socket = null;
let currentAuthUser = null;

const socketConnection = (userName) => {
  if (socket && socket.connected && currentAuthUser === userName) return socket;
  if (socket && socket.connected) socket.disconnect();

  currentAuthUser = userName;
  socket = io("http://localhost:8181", { auth: { password: "x", userName } });

  return socket;
};

export default socketConnection;
