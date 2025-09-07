import { useState } from "react";
import AudioCall from "./components/AudioCall";

function App() {
    const [userName, setUserName] = useState("user" + Math.floor(Math.random() * 1000));

    return (
        <div style={{ padding: "20px" }}>
            <h1>Audio Share App</h1>
            <p>User: {userName}</p>
            <AudioCall userName={userName} />
        </div>
    );
}

export default App;
