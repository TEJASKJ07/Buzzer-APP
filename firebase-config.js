import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";

import { getDatabase } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyAO3MOd9a-5usjetti hpcdKw9nYh63AElI".replace(" ", ""),
    authDomain: "buzzer-app-1e9a0.firebaseapp.com",
    databaseURL: "https://buzzer-app-1e9a0-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "buzzer-app-1e9a0",
    storageBucket: "buzzer-app-1e9a0.firebasestorage.app",
    messagingSenderId: "712797037972",
    appId: "1:712797037972:web:a7480e431e08b71f395b81",
    measurementId: "G-8JZLRN1WP5"
};

const app = initializeApp(firebaseConfig);

export const db = getDatabase(app);