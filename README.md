# SecureFlow

SecureFlow is an AI-powered Data Loss Prevention (DLP) solution designed to identify and prevent sensitive information from being exposed through browser-based activities.

## Features
- NLP-based sensitive information detection
- DistilBERT-based trained model
- Flask backend for model inference
- Browser extension for content monitoring
- Text processing and analysis

## Tech Stack
- Python
- Flask
- DistilBERT
- Hugging Face Transformers
- JavaScript
- HTML/CSS

## Project Structure
- nlp-dlp-main/: Backend and browser extension
- model/: Trained model (stored separately)

## Model Information
The trained DistilBERT model and training checkpoints are maintained separately because of their large storage requirements. They are not included in this repository.

## Setup
1. Clone this repository.
2. Install the required Python dependencies.
3. Obtain the trained model separately.
4. Configure the model path in the Flask application.
5. Run the Flask backend.
6. Load the browser extension in Chrome.

## Note
This repository contains the application source code. The trained model files must be obtained separately.
