
import os
import re

from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
from transformers import pipeline, AutoTokenizer

app = Flask(__name__, template_folder="templates")
CORS(app)

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DEFAULT_MODEL_PATH = os.path.join(
    PROJECT_ROOT, "model", "dlp-model-final", "checkpoint-985"
)

print(f"Loading DLP NER model from: {DEFAULT_MODEL_PATH}")

try:
    tokenizer = AutoTokenizer.from_pretrained(
        DEFAULT_MODEL_PATH,
        use_fast=True
    )

    tokenizer.model_input_names = [
        "input_ids",
        "attention_mask"
    ]

    dlp_scanner = pipeline(
        "token-classification",
        model=DEFAULT_MODEL_PATH,
        tokenizer=tokenizer,
        aggregation_strategy="first"
    )

    print("DLP Model loaded successfully.")

except Exception as e:
    print(f"Error loading model: {e}")
    dlp_scanner = None


ADAPTER_MAP = {
    "EMAIL": "PII.Email",
    "PHONE": "PII.Mobile",
    "SSN": "PII.SSN",
    "CREDIT_CARD": "PFI.Credit_Card",
    "API_KEY": "Auth.API_KEY",
    "PASSWORD": "Auth.Password",
    "NAME": "PII.Name",
    "ADDRESS": "PII.Address"
}


def adapt_label(label):
    clean_label = label

    if clean_label.startswith(("B-", "I-")):
        clean_label = clean_label[2:]

    return ADAPTER_MAP.get(clean_label, clean_label)


def merge_entities(results, original_text):
    if not results:
        return []

    merged = []

    for nxt in results:
        if (
            merged
            and nxt["entity_group"] == merged[-1]["entity_group"]
            and nxt["start"] <= merged[-1]["end"] + 2
        ):
            current = merged[-1]
            current["end"] = nxt["end"]
            current["value"] = original_text[
                current["start"]:current["end"]
            ]
            current["score"] = min(
                current["score"],
                float(nxt["score"])
            )
        else:
            merged.append({
                "entity_group": nxt["entity_group"],
                "score": float(nxt["score"]),
                "start": nxt["start"],
                "end": nxt["end"],
                "value": original_text[
                    nxt["start"]:nxt["end"]
                ]
            })

    email_pattern = (
        r'\b[A-Za-z0-9._%+-]+@'
        r'[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b'
    )

    email_matches = list(re.finditer(email_pattern, original_text))

    for entity in merged:
        if entity["entity_group"] == "EMAIL":
            for match in email_matches:
                if (
                    match.start() <= entity["end"]
                    and match.end() >= entity["start"]
                ):
                    entity["start"] = match.start()
                    entity["end"] = match.end()
                    entity["value"] = match.group()
                    break

    return merged


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "healthy",
        "model": "distilbert-ner",
        "model_loaded": dlp_scanner is not None
    })


@app.route("/scan", methods=["POST"])
def scan():
    if dlp_scanner is None:
        return jsonify({"error": "Model not loaded"}), 500

    data = request.get_json(silent=True)

    if not data:
        return jsonify([])

    input_text = data.get("text", "").strip()

    if not input_text:
        return jsonify([])

    try:
        raw_results = dlp_scanner(input_text)
        merged = merge_entities(raw_results, input_text)

        findings = []

        for result in merged:
            entity_type = result["entity_group"]
            adapted_type = adapt_label(entity_type)

            findings.append({
                "entity": adapted_type,
                "value": result["value"],
                "confidence": round(float(result["score"]), 4),
                "start": int(result["start"]),
                "end": int(result["end"])
            })

        return jsonify(findings)

    except Exception as e:
        print(f"Error during scan: {e}")
        return jsonify({"error": str(e)}), 500


if __name__ == "__main__":
    print("Starting DLP Flask Server...")
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=False
    )
