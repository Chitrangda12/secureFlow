
console.log("DLP Guardian background service started");

const API_URL = "http://127.0.0.1:5000/scan";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {

    if (message.action !== "SCAN_TEXT") {
        return;
    }

    fetch(API_URL, {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({
            text: message.text
        })
    })
    .then(response => {
        if (!response.ok) {
            throw new Error("Flask API error: " + response.status);
        }

        return response.json();
    })
    .then(findings => {
        console.log("DLP findings:", findings);

        sendResponse({
            success: true,
            findings: Array.isArray(findings) ? findings : []
        });
    })
    .catch(error => {
        console.error("DLP connection failed:", error);

        sendResponse({
            success: false,
            error: error.message,
            findings: []
        });
    });

    return true;
});
