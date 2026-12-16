"""Clean the annotated tweets so they are ready for training."""

import os
import re

import pandas as pd
from pyarabic import araby

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
INPUT_FILE = os.path.join(ROOT, "annotation", "outputs", "annotations.csv")
OUTPUT_FILE = os.path.join(HERE, "output", "ready_data.csv")


def normalize_alef(text):
    """Turn all forms of alef into a plain alef, and fix two common spelling swaps."""
    for letter in ["أ", "إ", "آ", "ٱ"]:
        text = text.replace(letter, "ا")
    text = text.replace("ى", "ي")  # alef maqsura -> ya
    text = text.replace("ة", "ه")  # ta marbuta -> ha
    return text


def clean_text(text):
    text = str(text)

    # Replace links, mentions and line-break tokens
    text = re.sub(r"https?://\S+|www\.\S+", " URL ", text)
    text = re.sub(r"@\w+", " USER ", text)
    text = text.replace("<LF>", " ")

    text = araby.strip_tashkeel(text)  # remove diacritics
    text = araby.strip_tatweel(text)   # remove the stretch letter
    text = normalize_alef(text)

    # Collapse letters repeated 3+ times into one
    text = re.sub(r"(.)\1{2,}", r"\1", text)

    # Remove extra spaces
    text = re.sub(r"\s+", " ", text).strip()
    return text


def main():
    df = pd.read_csv(INPUT_FILE, encoding="utf-8-sig")
    print("Rows read:", len(df))

    df["text"] = df["text"].apply(clean_text)

    # Cleaning can make some tweets empty or identical, so drop those
    df = df[df["text"] != ""]
    df = df.drop_duplicates(subset="text").reset_index(drop=True)

    os.makedirs(os.path.dirname(OUTPUT_FILE), exist_ok=True)
    df.to_csv(OUTPUT_FILE, index=False, encoding="utf-8-sig")
    print("Rows saved:", len(df))
    print("Saved to:", OUTPUT_FILE)


if __name__ == "__main__":
    main()
