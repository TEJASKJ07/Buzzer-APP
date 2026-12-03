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

function getPlayerId() {
    const storageKey = "quickbuzz_player_id";
    try {
        let id = sessionStorage.getItem(storageKey);
        if (!id) {
            id = typeof crypto !== "undefined" && crypto.randomUUID
                ? crypto.randomUUID()
                : `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
            sessionStorage.setItem(storageKey, id);
        }
        return id;
    } catch {
        return `p_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
}

const playerId = getPlayerId();
let currentData = null;

document.addEventListener("pointerdown", unlockBuzzerAudio, { once: true });
document.addEventListener("keydown", unlockBuzzerAudio, { once: true });

function getSortedBuzzEntries(session) {
    if (!session?.buzzes) return [];
    return Object.entries(session.buzzes)
        .filter(([, entry]) => entry && entry.name && typeof entry.timestamp === "number")
        .sort((a, b) => a[1].timestamp - b[1].timestamp);
}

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

    const sortedEntries = getSortedBuzzEntries(session);
    const firstBuzz = sortedEntries[0]?.[1] || session.winner || null;

    if (firstBuzz) {
        winnerName.textContent = firstBuzz.name;
        winnerTime.textContent = new Date(firstBuzz.timestamp).toLocaleTimeString();
    } else {
        winnerName.textContent = "---";
        winnerTime.textContent = "";
    }

    const myIndex = sortedEntries.findIndex(([id]) => id === playerId);
    const hasBuzzed = myIndex !== -1;

    if (session.status !== "active") {
        status.textContent = "SESSION ENDED";
        buzzButton.disabled = true;
    } else if (hasBuzzed) {
        status.textContent = myIndex === 0
            ? "YOU BUZZED FIRST!"
            : `YOU BUZZED (#${myIndex + 1})!`;
        buzzButton.disabled = true;
    } else {
        status.textContent = firstBuzz
            ? "SOMEONE BUZZED FIRST — YOU CAN STILL BUZZ!"
            : "BUZZER IS OPEN!";
        buzzButton.disabled = false;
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
        playerName.focus();
        return;
    }

    playBuzzerSound();

    buzzButton.disabled = true;
    status.textContent = "REGISTERING...";

    try {
        const result = await runTransaction(buzzerRef, (data) => {
            if (!data || !data.currentSession || data.currentSession.status !== "active") {
                return;
            }

            const existingBuzzes = data.currentSession.buzzes
                ? { ...data.currentSession.buzzes }
                : {};

            if (existingBuzzes[playerId]) {
                return;
            }

            const buzzEntry = {
                name,
                timestamp: Date.now()
            };

            existingBuzzes[playerId] = buzzEntry;

            const updatedSession = {
                ...data.currentSession,
                buzzes: existingBuzzes
            };

            if (!updatedSession.winner) {
                updatedSession.winner = buzzEntry;
            }

            return {
                ...data,
                currentSession: updatedSession
            };
        });

        const latestSession = result.snapshot.val()?.currentSession;
        const sortedEntries = getSortedBuzzEntries(latestSession);
        const myIndex = sortedEntries.findIndex(([id]) => id === playerId);

        if (result.committed) {
            status.textContent = myIndex === 0
                ? "YOU BUZZED FIRST!"
                : `YOU BUZZED (#${myIndex + 1})!`;
        } else if (myIndex !== -1) {
            status.textContent = myIndex === 0
                ? "YOU BUZZED FIRST!"
                : `YOU BUZZED (#${myIndex + 1})!`;
        } else if (!latestSession || latestSession.status !== "active") {
            status.textContent = "SESSION ENDED";
        } else {
            status.textContent = "TRY AGAIN!";
            buzzButton.disabled = false;
        }
    } catch (error) {
        console.error("BUZZ ERROR:", error);
        status.textContent = "ERROR: " + error.message;

        const latestSession = currentData?.currentSession;
        const alreadyBuzzed = Boolean(latestSession?.buzzes?.[playerId]);
        if (latestSession?.status === "active" && !alreadyBuzzed) {
            buzzButton.disabled = false;
        }
    }
});
