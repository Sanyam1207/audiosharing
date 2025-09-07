// AudioCall.jsx
import { useEffect, useRef, useState } from "react";
import socketConnection from "../utils/socketConnection";
import peerConfiguration from "../utils/peerConfiguration";
import ActionButtons from "./ActionButton"; // ensure filename matches

const AudioCall = ({ userName }) => {
  const [haveMedia, setHaveMedia] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(null);
  const [localStream, setLocalStream] = useState(null);

  const pcRef = useRef(null);
  const socketRef = useRef(null);
  const audioRef = useRef(null);
  const isOffererRef = useRef(false);

  useEffect(() => {
    let mounted = true;

    const setup = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { 
            sampleSize: 16,
            channelCount: 1,
            sampleRate: 16000,
          },
          video: false
        });
        if (!mounted) return;

        setLocalStream(stream);
        setHaveMedia(true);
        setAudioEnabled(true);

        const pc = new RTCPeerConnection(peerConfiguration);
        pcRef.current = pc;

        // Add local tracks
        stream.getTracks().forEach(track => {
          const sender = pc.addTrack(track, stream);
          // Optimize for low bandwidth (Opus)
          const params = sender.getParameters();
          if (!params.encodings) params.encodings = [{}];
          params.encodings[0].maxBitrate = 16000; // 16 kbps
          sender.setParameters(params).catch(() => {});
        });

        // When remote track arrives, attach to audio element
        pc.addEventListener("track", (event) => {
          if (audioRef.current) {
            audioRef.current.srcObject = event.streams[0];
          }
        });

        // ICE candidates — send to server with role flag
        pc.addEventListener("icecandidate", (event) => {
          if (event.candidate && socketRef.current) {
            socketRef.current.emit("sendIceCandidateToSignalingServer", {
              didIOffer: isOffererRef.current,
              iceUserName: userName,
              iceCandidate: event.candidate
            });
          }
        });

        // Connect socket
        const socket = socketConnection(userName);
        socketRef.current = socket;

        // Listen for offers to answer
        socket.on("availableOffers", (offers) => {
          tryAnswerIfPossible(offers, pc, socket);
        });
        socket.on("newOfferAwaiting", (recentOffers) => {
          tryAnswerIfPossible(recentOffers, pc, socket);
        });

        // AnswerResponse received by offerer
        socket.on("answerResponse", async (entireOffer) => {
          if (!pcRef.current) return;
          await pcRef.current.setRemoteDescription(entireOffer.answer);
        });

        // Incoming ICE candidates
        socket.on("receivedIceCandidateFromServer", async (candidate) => {
          if (candidate && pcRef.current) {
            try {
              await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
            } catch (err) {
              console.warn("addIceCandidate error:", err);
            }
          }
        });

        // Wait a moment for any existing offers
        await new Promise(res => setTimeout(res, 200));

        // Create initial offer if none
        if (pc.signalingState === "stable") {
          isOffererRef.current = true;
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit("newOffer", offer, (ack) => {
            console.log("Offer sent ack:", ack);
          });
        }

      } catch (err) {
        console.error("getUserMedia / setup failed:", err);
      }
    };

    setup();

    return () => {
      mounted = false;
      if (socketRef.current) {
        socketRef.current.off("availableOffers");
        socketRef.current.off("newOfferAwaiting");
        socketRef.current.off("answerResponse");
        socketRef.current.off("receivedIceCandidateFromServer");
      }
      if (pcRef.current) {
        pcRef.current.getSenders().forEach(sender => sender.track?.stop());
        pcRef.current.close();
      }
      if (localStream) localStream.getTracks().forEach(t => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userName]);

  // Answer any offers safely
  async function tryAnswerIfPossible(offers, pc, socket) {
    if (!Array.isArray(offers)) return;
    const candidateOffer = offers.find(o => o.offererUserName && o.offererUserName !== userName && !o.answer);
    if (!candidateOffer) return;

    // Only answer if signaling state allows
    if (!["stable", "have-remote-offer"].includes(pc.signalingState)) return;

    try {
      isOffererRef.current = false;
      await pc.setRemoteDescription(candidateOffer.offer);

      if (pc.signalingState === "have-remote-offer") {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("newAnswer", { offererUserName: candidateOffer.offererUserName, answer }, async (offererIceCandidates) => {
          if (Array.isArray(offererIceCandidates)) {
            for (const c of offererIceCandidates) {
              try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch {}
            }
          }
        });
      }
    } catch (err) {
      console.error("Answering failed:", err);
    }
  }

  const toggleAudio = () => {
    if (!localStream) return;
    const enabled = localStream.getAudioTracks()[0]?.enabled ?? false;
    localStream.getAudioTracks().forEach(track => track.enabled = !enabled);
    setAudioEnabled(!enabled);
  };

  return (
    <div>
      <h2>Audio Call — {userName}</h2>
      <audio ref={audioRef} controls autoPlay />
      <ActionButtons localStream={localStream} toggleAudio={toggleAudio} />
      <div style={{ marginTop: 10 }}>
        <div>Microphone available: {haveMedia ? "Yes" : "No"}</div>
        <div>Audio enabled: {audioEnabled ? "Yes" : "No"}</div>
      </div>
    </div>
  );
};

export default AudioCall;
