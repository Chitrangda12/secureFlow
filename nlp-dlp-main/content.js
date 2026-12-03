
console.log("DLP Guardian loaded successfully");

let warningShown = false;

const timers = new WeakMap();

const ENTITY_META = {
    "PII.Email": {
        label: "Email",
        bg: "#fff8ec",
        border: "#f5dfa0",
        dot: "#fbbf24"
    },
    "PII.Mobile": {
        label: "Phone",
        bg: "#fff8ec",
        border: "#f5dfa0",
        dot: "#fbbf24"
    },
    "PII.SSN": {
        label: "SSN",
        bg: "#fff0ee",
        border: "#f5c4ba",
        dot: "#f87171"
    },
    "PFI.Credit_Card": {
        label: "Credit Card",
        bg: "#fff0ee",
        border: "#f5c4ba",
        dot: "#f87171"
    },
    "Auth.API_KEY": {
        label: "API Key",
        bg: "#fff0ee",
        border: "#f5c4ba",
        dot: "#f87171"
    },
    "Auth.Password": {
        label: "Password",
        bg: "#fff0ee",
        border: "#f5c4ba",
        dot: "#f87171"
    },
    "PII.Name": {
        label: "Name",
        bg: "#f5f0ff",
        border: "#d4c4f5",
        dot: "#a78bfa"
    },
    "PII.Address": {
        label: "Address",
        bg: "#eef4ff",
        border: "#b8cff5",
        dot: "#60a5fa"
    }
};


// Safely escape displayed values
function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[char]);
}


// Read text from input fields
function getElementText(el) {
    if (el.isContentEditable) {
        return el.innerText || el.textContent || "";
    }

    return el.value || "";
}


// Send scan request through background.js
async function scanText(text) {

    return new Promise(resolve => {

        chrome.runtime.sendMessage(
            {
                action: "SCAN_TEXT",
                text: text
            },

            response => {

                if (chrome.runtime.lastError) {
                    console.error(
                        "Extension error:",
                        chrome.runtime.lastError.message
                    );

                    resolve([]);
                    return;
                }

                if (!response || !response.success) {
                    console.error(
                        "DLP scan failed:",
                        response?.error
                    );

                    resolve([]);
                    return;
                }

                console.log(
                    "DLP scan results:",
                    response.findings
                );

                resolve(response.findings || []);
            }
        );

    });
}


// Attach listeners to text fields
function attachListeners() {

    const elements = document.querySelectorAll(
        'input:not([type="password"]), textarea, [contenteditable="true"], [role="textbox"]'
    );

    elements.forEach(el => {

        if (el.dataset.dlpAttached) return;

        el.dataset.dlpAttached = "true";

        // Scan when user types
        el.addEventListener("input", function () {

            clearTimeout(timers.get(el));

            const timer = setTimeout(async () => {

                const text = getElementText(el);

                if (text.trim().length < 5 || warningShown) {
                    return;
                }

                const findings = await scanText(text);

                if (findings.length > 0 && !warningShown) {

                    warningShown = true;

                    showWarning(findings, el);
                }

            }, 800);

            timers.set(el, timer);

        }, true);


        // Scan when user presses Enter
        el.addEventListener("keydown", async function (event) {

            if (event.key !== "Enter" || event.shiftKey) {
                return;
            }

            const text = getElementText(el);

            if (text.trim().length < 5) return;

            const findings = await scanText(text);

            if (findings.length > 0) {

                event.preventDefault();
                event.stopImmediatePropagation();

                if (!warningShown) {

                    warningShown = true;

                    showWarning(findings, el);
                }
            }

        }, true);

    });
}


// Add warning styles
function injectStyles() {

    if (document.getElementById("dlp-styles")) return;

    const style = document.createElement("style");

    style.id = "dlp-styles";

    style.textContent = `
        @keyframes dlp-in {
            from {
                opacity: 0;
                transform: translateY(-6px) scale(0.98);
            }
            to {
                opacity: 1;
                transform: translateY(0) scale(1);
            }
        }

        #dlp-warning * {
            box-sizing: border-box;
            font-family: Arial, sans-serif;
        }

        #dlp-warning button {
            cursor: pointer;
        }

        #dlp-warning .dlp-stop {
            background: #fde8d0;
            color: #8a3010;
            border: 1px solid #f5c4a0;
        }

        #dlp-warning .dlp-allow {
            background: white;
            color: #a08070;
            border: 1px solid #ede8df;
        }

        #dlp-warning .dlp-x {
            background: none;
            border: none;
            color: #a08070;
            font-size: 16px;
        }
    `;

    (document.head || document.documentElement).appendChild(style);
}


// Display warning
function showWarning(findings, inputEl) {

    document.getElementById("dlp-warning")?.remove();

    injectStyles();

    const isHighRisk = findings.some(f => [
        "Auth.API_KEY",
        "Auth.Password",
        "PFI.Credit_Card",
        "PII.SSN"
    ].includes(f.entity));


    const rows = findings.map(f => {

        const meta = ENTITY_META[f.entity] || {
            label: f.entity,
            bg: "#f5f0ff",
            border: "#d4c4f5",
            dot: "#a78bfa"
        };

        const confidence = Math.round(
            Number(f.confidence || 0) * 100
        );

        return `
            <div style="
                display:flex;
                align-items:center;
                gap:8px;
                padding:8px;
                border-radius:7px;
                background:${meta.bg};
                border:1px solid ${meta.border};
            ">
                <div style="
                    width:7px;
                    height:7px;
                    border-radius:50%;
                    background:${meta.dot};
                "></div>

                <strong style="font-size:11px;color:#4a2010;">
                    ${escapeHTML(meta.label)}
                </strong>

                <span style="
                    flex:1;
                    font-size:11px;
                    color:#a08070;
                    overflow:hidden;
                    text-overflow:ellipsis;
                    white-space:nowrap;
                ">
                    "${escapeHTML(f.value)}"
                </span>

                <span style="font-size:10px;color:#a08070;">
                    ${confidence}%
                </span>
            </div>
        `;

    }).join("");


    const warning = document.createElement("div");

    warning.id = "dlp-warning";

    warning.style.cssText = `
        position:fixed;
        top:18px;
        right:18px;
        z-index:2147483647;
        width:320px;
        background:#fdfaf6;
        border:1px solid #ede8df;
        border-radius:14px;
        padding:16px;
        box-shadow:0 4px 20px rgba(80,40,20,0.15);
        animation:dlp-in 0.25s ease;
    `;


    warning.innerHTML = `
        <div style="
            display:flex;
            align-items:center;
            justify-content:space-between;
            margin-bottom:12px;
        ">

            <div style="display:flex;align-items:center;gap:9px;">

                <div style="
                    width:32px;
                    height:32px;
                    border-radius:8px;
                    background:#fde8d0;
                    display:flex;
                    align-items:center;
                    justify-content:center;
                    font-size:17px;
                ">🛡️</div>

                <div>
                    <div style="
                        font-size:13px;
                        font-weight:700;
                        color:#2c1810;
                    ">
                        Sensitive data found!
                    </div>

                    <div style="
                        font-size:10px;
                        color:#a08070;
                        margin-top:2px;
                    ">
                        ${findings.length} item(s) detected ·
                        ${isHighRisk ? "High Risk" : "Medium Risk"}
                    </div>
                </div>

            </div>

            <button class="dlp-x" id="dlp-close">✕</button>

        </div>

        <div style="
            display:flex;
            flex-direction:column;
            gap:6px;
            margin-bottom:13px;
        ">
            ${rows}
        </div>

        <div style="
            height:1px;
            background:#ede8df;
            margin-bottom:12px;
        "></div>

        <div style="display:flex;gap:8px;">

            <button id="dlp-cancel" class="dlp-stop"
                style="
                    flex:1;
                    padding:9px;
                    border-radius:8px;
                    font-size:12px;
                    font-weight:600;
                ">
                Don't send
            </button>

            <button id="dlp-allow" class="dlp-allow"
                style="
                    flex:1;
                    padding:9px;
                    border-radius:8px;
                    font-size:12px;
                ">
                Send anyway
            </button>

        </div>
    `;


    document.body.appendChild(warning);


    function dismiss() {

        warning.remove();

        warningShown = false;
    }


    warning.querySelector("#dlp-close").onclick = dismiss;

    warning.querySelector("#dlp-allow").onclick = dismiss;


    warning.querySelector("#dlp-cancel").onclick = () => {

        if (inputEl) {

            if (inputEl.isContentEditable) {
                inputEl.innerText = "";
            } else {
                inputEl.value = "";
            }

            inputEl.dispatchEvent(
                new Event("input", { bubbles: true })
            );
        }

        dismiss();
    };

}


// Initialize extension
attachListeners();


// Detect dynamically created text fields
setInterval(attachListeners, 2000);
