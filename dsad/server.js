const express = require("express");
const http = require("http");
const socketio = require("socket.io");

const app = express();
const server = http.createServer(app);

const io = socketio(server, {
  cors: {
    origin: ["http://localhost:5173"], // React app port
    methods: ["GET", "POST"],
  },
});

const offers = [];
const connectedSockets = [];

io.on("connection", (socket) => {
  const userName = socket.handshake.auth.userName;
  const password = socket.handshake.auth.password;

  if (password !== "x") {
    socket.disconnect(true);
    return;
  }

  connectedSockets.push({ socketId: socket.id, userName });

  if (offers.length) socket.emit("availableOffers", offers);

  socket.on("newOffer", (newOffer, ack) => {
    offers.push({
      offererUserName: userName,
      offer: newOffer,
      offerIceCandidates: [],
      answererUserName: null,
      answer: null,
      answererIceCandidates: [],
    });
    socket.broadcast.emit("newOfferAwaiting", offers.slice(-1));
    io.emit("availableOffers", offers);

    if (typeof ack === "function") ack({ status: "ok", offersCount: offers.length });
  });

  socket.on("newAnswer", (answerData, ackFunction) => {
    const offerToUpdate = offers.find((o) => o.offererUserName === answerData.offererUserName);
    if (!offerToUpdate) return;

    offerToUpdate.answer = answerData.answer;
    offerToUpdate.answererUserName = userName;

    ackFunction(offerToUpdate.offerIceCandidates);

    const offerSocket = connectedSockets.find((s) => s.userName === answerData.offererUserName);
    if (offerSocket) socket.to(offerSocket.socketId).emit("answerResponse", offerToUpdate);
  });

  socket.on("sendIceCandidateToSignalingServer", ({ didIOffer, iceUserName, iceCandidate }) => {
    let targetSocket;
    if (didIOffer) {
      const offer = offers.find((o) => o.offererUserName === iceUserName);
      if (!offer) return;
      offer.offerIceCandidates.push(iceCandidate);
      if (offer.answererUserName) {
        targetSocket = connectedSockets.find((s) => s.userName === offer.answererUserName);
      }
    } else {
      const offer = offers.find((o) => o.answererUserName === iceUserName);
      if (!offer) return;
      targetSocket = connectedSockets.find((s) => s.userName === offer.offererUserName);
    }
    if (targetSocket) socket.to(targetSocket.socketId).emit("receivedIceCandidateFromServer", iceCandidate);
  });

  socket.on("disconnect", () => {
    const idx = offers.findIndex((o) => o.offererUserName === userName);
    if (idx !== -1) offers.splice(idx, 1);
    socket.broadcast.emit("availableOffers", offers);
  });
});

server.listen(8181, () => console.log("Server running on port 8181"));
