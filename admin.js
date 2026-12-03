import { db } from "./firebase-config.js";
import { playBuzzerSound, unlockBuzzerAudio } from "./buzzer-sound.js";

import {
    ref,
    runTransaction,
    onValue
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

const buzzerRef = ref(db, "buzzer");

const sessionNumber = document.getElementById("sessionNumber");
const sessionStatus = document.getElementById("sessionStatus");
const adminWinner = document.getElementById("adminWinner");
const adminTime = document.getElementById("adminTime");
const startSessionButton = document.getElementById("startSession");
const endSessionButton = document.getElementById("endSession");
const currentBuzzList = document.getElementById("currentBuzzList");

let currentData = null;
let hasInitialized = false;
let lastAnnouncedWinnerKey = null;

document.addEventListener("pointerdown", unlockBuzzerAudio, { once: true });
document.addEventListener("keydown", unlockBuzzerAudio, { once: true });

function getSortedBuzzes(session) {
    if (!session) return [];

    const entries = session.buzzes
        ? Object.values(session.buzzes)
        : session.winner
            ? [session.winner]
            : [];

    return entries
        .filter((entry) => entry && entry.name && typeof entry.timestamp === "number")
        .sort((a, b) => a.timestamp - b.timestamp);
}

function renderCurrentBuzzes(session) {
    const sorted = getSortedBuzzes(session);

    if (sorted.length === 0) {
        adminWinner.textContent = "---";
        adminTime.textContent = "";
        currentBuzzList.textContent = "No buzzes yet.";
        return sorted;
    }

    adminWinner.textContent = sorted[0].name;
    adminTime.textContent = new Date(sorted[0].timestamp).toLocaleTimeString();

    currentBuzzList.replaceChildren();
    sorted.forEach((entry, idx) => {
        const row = document.createElement("div");
        row.className = "buzz-item";

        const label = document.createElement("strong");
        label.textContent = `#${idx + 1} ${entry.name}`;

        const timeText = document.createTextNode(
            ` — ${new Date(entry.timestamp).toLocaleTimeString()}`
        );

        row.appendChild(label);
        row.appendChild(timeText);
        currentBuzzList.appendChild(row);
    });

    return sorted;
}

// Listen for database changes
onValue(buzzerRef, (snapshot) => {
    currentData = snapshot.val();
    const session = currentData?.currentSession;

    const sortedBuzzes = renderCurrentBuzzes(session);
    const firstBuzz = sortedBuzzes[0] || session?.winner || null;

    const winnerKey = session && firstBuzz
        ? `${session.id}:${firstBuzz.timestamp}`
        : null;

    if (!hasInitialized) {
        hasInitialized = true;
        lastAnnouncedWinnerKey = winnerKey;
    } else if (session?.status === "active" && winnerKey && winnerKey !== lastAnnouncedWinnerKey) {
        lastAnnouncedWinnerKey = winnerKey;
        playBuzzerSound();
    } else if (!winnerKey) {
        lastAnnouncedWinnerKey = null;
    }

    if (!session) {
        sessionNumber.textContent = "NONE";
        sessionStatus.textContent = "No active session";
        endSessionButton.disabled = true;
        return;
    }

    sessionNumber.textContent = "SESSION " + session.id;

    if (session.status === "active") {
        endSessionButton.disabled = false;
        sessionStatus.textContent = sortedBuzzes.length > 0
            ? `ACTIVE - ${sortedBuzzes.length} buzz${sortedBuzzes.length === 1 ? "" : "es"} recorded`
            : "ACTIVE - Waiting for buzz";
    } else {
        endSessionButton.disabled = true;
        sessionStatus.textContent = "SESSION ENDED";
    }
}, (error) => {
    console.error("Firebase listener error:", error);
    sessionStatus.textContent = "DATABASE ERROR: " + error.message;
});

// Start a new session
startSessionButton.addEventListener("click", async () => {
    unlockBuzzerAudio();
    startSessionButton.disabled = true;

    try {
        await runTransaction(buzzerRef, (data) => {
            const updated = data ? { ...data } : {};

            if (updated.currentSession) {
                updated.history = updated.history ? { ...updated.history } : {};

                if (
                    updated.currentSession.status !== "ended" ||
                    !updated.history["session_" + updated.currentSession.id]
                ) {
                    updated.history["session_" + updated.currentSession.id] = {
                        ...updated.currentSession,
                        status: "ended",
                        endedAt: updated.currentSession.endedAt || Date.now()
                    };
                }
            }

            const nextId = (updated.lastSessionId || updated.currentSession?.id || 0) + 1;

            updated.lastSessionId = nextId;
            updated.currentSession = {
                id: nextId,
                status: "active",
                startedAt: Date.now()
            };

            return updated;
        });
    } catch (error) {
        console.error("START SESSION ERROR:", error);
        sessionStatus.textContent = "ERROR: " + error.message;
    } finally {
        startSessionButton.disabled = false;
    }
});

// End current session
endSessionButton.addEventListener("click", async () => {
    endSessionButton.disabled = true;

    try {
        await runTransaction(buzzerRef, (data) => {
            if (!data || !data.currentSession || data.currentSession.status === "ended") {
                return;
            }

            const updated = { ...data };
            const endedAt = Date.now();

            updated.currentSession = {
                ...updated.currentSession,
                status: "ended",
                endedAt
            };

            updated.history = updated.history ? { ...updated.history } : {};
            updated.history["session_" + updated.currentSession.id] = {
                ...updated.currentSession
            };

            return updated;
        });
    } catch (error) {
        console.error("END SESSION ERROR:", error);
        sessionStatus.textContent = "ERROR: " + error.message;

        if (currentData?.currentSession?.status === "active") {
            endSessionButton.disabled = false;
        }
    }
});
