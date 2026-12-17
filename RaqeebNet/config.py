"""All the settings and paths of RaqeebNet in one place."""

import os

# ---------------- Round ----------------
ROUND = "round_six"

# ---------------- Classes ----------------
CLASSES = [
    "insult",
    "blasphemy",
    "ritual_mockery",
    "obscenity",
    "haram_promotion",
    "hate_incitement",
    "clean",
]

# ---------------- Folders ----------------
ROOT = os.path.dirname(os.path.abspath(__file__))  # the RaqeebNet folder
DATA_DIR = os.path.join(ROOT, "data")
CLASSES_FILE = os.path.join(ROOT, "CLASSES.md")
ANNOTATION_DIR = os.path.join(ROOT, "annotation")
PREPROCESSING_DIR = os.path.join(ROOT, "preprocessing")
VISUALIZATION_DIR = os.path.join(ROOT, "visualization")

# ---------------- Files of each step ----------------
ANNOTATIONS_FILE = os.path.join(ANNOTATION_DIR, "output", ROUND, "annotations.csv")
READY_DATA_FILE = os.path.join(PREPROCESSING_DIR, "output", ROUND, "ready_data.csv")
CHARTS_DIR = os.path.join(VISUALIZATION_DIR, "output", ROUND)

# ---------------- Annotation (LLM) ----------------
MODEL = "qwen3:30b-a3b-instruct-2507-q4_K_M"
PARALLEL = 4         # how many tweets the server works on at the same time
LIMIT = None         # how many tweets to annotate in one run (None = all of them)
TEMPERATURE = 0      # same answer every time
NUM_CTX = 4096       # room for the prompt (with examples), the tweet and the answer
NUM_PREDICT = 300    # max tokens in the answer, stops runaway answers

# ---------------- Ollama ----------------
OLLAMA_DIR = os.path.join(ANNOTATION_DIR, "ollama")   # the Ollama program
MODELS_DIR = os.path.join(ANNOTATION_DIR, "models")   # the downloaded model files
OLLAMA_EXE = os.path.join(OLLAMA_DIR, "ollama.exe")
SERVER_URL = "http://127.0.0.1:11434"
OLLAMA_ZIP_URL = "https://github.com/ollama/ollama/releases/latest/download/ollama-windows-amd64.zip"
