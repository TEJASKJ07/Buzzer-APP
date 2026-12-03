function renderCurrentBuzzes(buzzesObj) {
    const listEl = document.getElementById("currentBuzzList");
    const winnerEl = document.getElementById("adminWinner");
    const timeEl = document.getElementById("adminTime");

    if (!buzzesObj) {
        winnerEl.textContent = "---";
        timeEl.textContent = "";
        listEl.innerHTML = "No buzzes yet.";
        return;
    }

    const sorted = Object.values(buzzesObj).sort((a, b) => a.timestamp - b.timestamp);

    winnerEl.textContent = sorted[0].name;
    timeEl.textContent = new Date(sorted[0].timestamp).toLocaleTimeString();

    listEl.innerHTML = sorted
        .map((entry, idx) => {
            const formattedTime = new Date(entry.timestamp).toLocaleTimeString();
            return `<div><strong>#${idx + 1} ${entry.name}</strong> — ${formattedTime}</div>`;
        })
        .join("");
}