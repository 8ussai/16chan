"""Download Ollama and the Qwen3 model into the annotation folder (Windows)."""

import os
import subprocess
import sys
import urllib.request
import zipfile

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import MODEL, MODELS_DIR, OLLAMA_DIR, OLLAMA_EXE, OLLAMA_ZIP_URL
from ollama_local import ollama_env, start_server


def show_progress(blocks, block_size, total_size):
    done_mb = blocks * block_size / 1e6
    total_mb = total_size / 1e6
    print(f"\r  {done_mb:,.0f} / {total_mb:,.0f} MB", end="")


def download_ollama():
    if os.path.exists(OLLAMA_EXE):
        print("Ollama is already downloaded.")
        return

    os.makedirs(OLLAMA_DIR, exist_ok=True)
    zip_path = os.path.join(OLLAMA_DIR, "ollama.zip")

    print("Downloading Ollama...")
    urllib.request.urlretrieve(OLLAMA_ZIP_URL, zip_path, show_progress)
    print()

    print("Extracting...")
    with zipfile.ZipFile(zip_path) as z:
        z.extractall(OLLAMA_DIR)
    os.remove(zip_path)


def download_model():
    os.makedirs(MODELS_DIR, exist_ok=True)
    server = start_server()

    print(f"Downloading model {MODEL} (this takes a while)...")
    subprocess.run([OLLAMA_EXE, "pull", MODEL], env=ollama_env(), check=True)

    if server is not None:
        server.terminate()


if __name__ == "__main__":
    download_ollama()
    download_model()
    print("Setup done. Now run: python annotation/annotate.py")
