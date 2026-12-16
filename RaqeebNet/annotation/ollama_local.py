"""Shared settings and helpers for running Ollama from inside this folder."""

import os
import subprocess
import time
import urllib.request

MODEL = "qwen3:14b"
PARALLEL = 4  # how many tweets the server works on at the same time

HERE = os.path.dirname(os.path.abspath(__file__))
OLLAMA_DIR = os.path.join(HERE, "ollama")    # the Ollama program
MODELS_DIR = os.path.join(HERE, "models")    # the downloaded model files
OLLAMA_EXE = os.path.join(OLLAMA_DIR, "ollama.exe")
SERVER_URL = "http://127.0.0.1:11434"


def ollama_env():
    """Environment that tells Ollama to keep its models in our folder."""
    env = os.environ.copy()
    env["OLLAMA_MODELS"] = MODELS_DIR
    env["OLLAMA_NUM_PARALLEL"] = str(PARALLEL)  # answer several requests at once
    env["OLLAMA_FLASH_ATTENTION"] = "1"         # faster, uses less memory
    env["OLLAMA_KV_CACHE_TYPE"] = "q8_0"        # smaller cache, more room on the GPU
    return env


def server_is_running():
    try:
        urllib.request.urlopen(SERVER_URL, timeout=2)
        return True
    except Exception:
        return False


def start_server():
    """Start the Ollama server. Returns the process (or None if it was already running)."""
    if server_is_running():
        print("Ollama server is already running.")
        return None

    if not os.path.exists(OLLAMA_EXE):
        raise SystemExit("Ollama not found. Run: python annotation/setup_ollama.py")

    print("Starting Ollama server...")
    process = subprocess.Popen([OLLAMA_EXE, "serve"], env=ollama_env(),
                               stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # wait until it answers (max 60 seconds)
    for _ in range(60):
        if server_is_running():
            return process
        time.sleep(1)
    raise SystemExit("Ollama server did not start.")
