"""Merge the three small classes into one class, religious_offense."""

import os
import sys

import pandas as pd

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import PREPROCESSING_DIR, READY_DATA_FILE, ROUND

MERGED_DATA_FILE = os.path.join(PREPROCESSING_DIR, "output", ROUND, "merged_data.csv")

FINAL_CLASSES = ["insult", "religious_offense", "obscenity", "hate_incitement", "clean"]

MERGED_CLASSES = {
    "blasphemy": "religious_offense",
    "ritual_mockery": "religious_offense",
    "haram_promotion": "religious_offense",
}


def merge_labels(row):
    """Take the reviewed labels if filled, otherwise the LLM labels, and merge the small classes."""
    labels = row["reviewed_labels"]
    if pd.isna(labels) or labels == "":
        labels = row["llm_labels"]

    result = []
    for label in str(labels).split("|"):
        label = MERGED_CLASSES.get(label, label)
        if label in FINAL_CLASSES and label not in result:
            result.append(label)
    return "|".join(result)


def main():
    df = pd.read_csv(READY_DATA_FILE, encoding="utf-8-sig")
    print("Rows read:", len(df))

    df["labels"] = df.apply(merge_labels, axis=1)
    df = df[df["labels"] != ""].reset_index(drop=True)

    print(df["labels"].str.split("|").explode().value_counts())

    df.to_csv(MERGED_DATA_FILE, index=False, encoding="utf-8-sig")
    print("Rows saved:", len(df))
    print("Saved to:", MERGED_DATA_FILE)


if __name__ == "__main__":
    main()
