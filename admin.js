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
const historyContainer = document.getElementById("history");

let currentData = null;
let hasInitialized = false;
let lastAnnouncedWinnerKey = null;

document.addEventListener("pointerdown", unlockBuzzerAudio, { once: true });
document.addEventListener("keydown", unlockBuzzerAudio, { once: true });

function renderHistory(historyData) {
    historyContainer.innerHTML = "";

    if (!historyData) {
        historyContainer.textContent = "No previous sessions.";
        return;
    }

    const entries = (Array.isArray(historyData) ? historyData : Object.values(historyData))
        .filter(Boolean)
        .sort((a, b) => (b.id || 0) - (a.id || 0));

    if (entries.length === 0) {
        historyContainer.textContent = "No previous sessions.";
        return;
    }

    for (const item of entries) {
        const row = document.createElement("div");
        row.className = "history-item";

        const title = document.createElement("strong");
        title.textContent = `Session ${item.id}`;

        const details = document.createElement("span");
        if (item.winner) {
            const timeStr = new Date(item.winner.timestamp).toLocaleTimeString();
            details.textContent = ` — ${item.winner.name} (${timeStr})`;
        } else {
            details.textContent = " — No winner";
        }

        row.appendChild(title);
        row.appendChild(details);
        historyContainer.appendChild(row);
    }
}

// Listen for database changes
onValue(buzzerRef, (snapshot) => {

    currentData = snapshot.val();
    const session = currentData?.currentSession;

    const winnerKey = session?.winner
        ? `${session.id}:${session.winner.timestamp}`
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

    renderHistory(currentData?.history);

    if (!session) {
        sessionNumber.textContent = "NONE";
        sessionStatus.textContent = "No active session";
        adminWinner.textContent = "---";
        adminTime.textContent = "";
        endSessionButton.disabled = true;
        return;
    }

    sessionNumber.textContent = "SESSION " + session.id;

    if (session.winner) {
        adminWinner.textContent = session.winner.name;
        adminTime.textContent = new Date(session.winner.timestamp).toLocaleTimeString();
    } else {
        adminWinner.textContent = "---";
        adminTime.textContent = "";
    }

    if (session.status === "active") {
        endSessionButton.disabled = false;
        sessionStatus.textContent = session.winner
            ? "BUZZER LOCKED - Winner found"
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
