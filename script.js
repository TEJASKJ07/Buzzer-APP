import { db } from "./firebase-config.js";
import { playBuzzerSound, unlockBuzzerAudio } from "./buzzer-sound.js";

import {
    ref,
    runTransaction,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

const buzzerRef = ref(db, "buzzer");

const buzzButton = document.getElementById("buzzButton");
const playerName = document.getElementById("playerName");
const winnerName = document.getElementById("winnerName");
const winnerTime = document.getElementById("winnerTime");
const status = document.getElementById("status");
const sessionInfo = document.getElementById("sessionInfo");

let currentData = null;

document.addEventListener("pointerdown", unlockBuzzerAudio, { once: true });
document.addEventListener("keydown", unlockBuzzerAudio, { once: true });

// Listen for database changes
onValue(buzzerRef, (snapshot) => {

    currentData = snapshot.val();

    const session = currentData?.currentSession;

    if (!session) {
        sessionInfo.textContent = "NO ACTIVE SESSION";
        winnerName.textContent = "---";
        winnerTime.textContent = "";
        status.textContent = "Waiting for admin";
        buzzButton.disabled = true;
        return;
    }

    sessionInfo.textContent = "SESSION " + session.id;

    if (session.winner) {

        winnerName.textContent = session.winner.name;

        winnerTime.textContent =
            new Date(session.winner.timestamp).toLocaleTimeString();

        status.textContent = "BUZZER LOCKED!";
        buzzButton.disabled = true;

    } else if (session.status === "active") {

        winnerName.textContent = "---";
        winnerTime.textContent = "";
        status.textContent = "BUZZER IS OPEN!";
        buzzButton.disabled = false;

    } else {

        winnerName.textContent = "---";
        winnerTime.textContent = "";
        status.textContent = "SESSION ENDED";
        buzzButton.disabled = true;

    }

}, (error) => {

    console.error("Firebase listener error:", error);
    status.textContent = "DATABASE ERROR: " + error.message;
    buzzButton.disabled = true;

});


// Buzzer button
buzzButton.addEventListener("click", async () => {

    const name = playerName.value.trim();

    if (!name) {
        alert("Enter your name first!");
        return;
    }

    playBuzzerSound();

    buzzButton.disabled = true;
    status.textContent = "REGISTERING...";

    try {

        const result = await runTransaction(buzzerRef, (data) => {

            if (!data || !data.currentSession) {
                return;
            }

            if (data.currentSession.status !== "active") {
                return;
            }

            // Check whether someone has already won
            if (data.currentSession.winner) {
                return;
            }

            data.currentSession.winner = {
                name: name,
                timestamp: Date.now()
            };

            return data;

        });

        if (result.committed) {

            status.textContent = "YOU BUZZED FIRST!";

        } else {

            const latestSession = result.snapshot.val()?.currentSession;

            if (latestSession?.winner) {
                status.textContent = "SOMEONE WAS FASTER!";
            } else if (latestSession?.status !== "active") {
                status.textContent = "SESSION ENDED";
            } else {
                status.textContent = "TRY AGAIN!";
                buzzButton.disabled = false;
            }

        }

    } catch (error) {

        console.error("BUZZ ERROR:", error);

        status.textContent = "ERROR: " + error.message;

        if (
            currentData?.currentSession?.status === "active" &&
            !currentData?.currentSession?.winner
        ) {
            buzzButton.disabled = false;
        }

    }

});
