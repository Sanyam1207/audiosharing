const peerConfiguration = {
    iceServers: [
        {
            urls: [
                'stun:stun.l.google.com:19302',
                'stun:stun1.l.google.com:19302'
            ]
        }
    ],
    bundlePolicy: "max-bundle",   // bundle all media to a single transport
    rtcpMuxPolicy: "require"      // reduce overhead
};

export default peerConfiguration;
