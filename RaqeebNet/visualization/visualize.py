"""Make charts of the ready data and its classes."""

import os
import sys

import matplotlib.pyplot as plt
import pandas as pd

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import CHARTS_DIR, CLASSES, READY_DATA_FILE


def get_labels(row):
    """Use the reviewed labels if a human filled them, otherwise the LLM labels."""
    labels = row["reviewed_labels"]
    if pd.isna(labels) or labels == "":
        labels = row["llm_labels"]
    return [label for label in str(labels).split("|") if label in CLASSES]


def save_chart(name):
    plt.tight_layout()
    path = os.path.join(CHARTS_DIR, name)
    plt.savefig(path, dpi=120)
    plt.close()
    print("Saved:", path)


def plot_class_counts(df):
    counts = df["labels"].explode().value_counts().reindex(CLASSES, fill_value=0)

    plt.figure(figsize=(10, 5))
    bars = plt.bar(counts.index, counts.values, color="steelblue")
    plt.bar_label(bars)
    plt.title("Number of tweets per class")
    plt.ylabel("Tweets")
    plt.xticks(rotation=30, ha="right")
    save_chart("class_counts.png")


def plot_labels_per_tweet(df):
    counts = df["labels"].apply(len).value_counts().sort_index()

    plt.figure(figsize=(6, 4))
    bars = plt.bar(counts.index.astype(str), counts.values, color="darkorange")
    plt.bar_label(bars)
    plt.title("Number of labels per tweet")
    plt.xlabel("Labels")
    plt.ylabel("Tweets")
    save_chart("labels_per_tweet.png")


def plot_classes_by_source(df):
    exploded = df.explode("labels")
    table = pd.crosstab(exploded["labels"], exploded["source"]).reindex(CLASSES, fill_value=0)

    table.plot(kind="bar", figsize=(10, 5))
    plt.title("Classes in each dataset")
    plt.xlabel("")
    plt.ylabel("Tweets")
    plt.xticks(rotation=30, ha="right")
    save_chart("classes_by_source.png")


def plot_text_length(df):
    lengths = df["text"].str.split().apply(len)

    plt.figure(figsize=(8, 4))
    plt.hist(lengths, bins=50, color="seagreen")
    plt.title("Tweet length (words)")
    plt.xlabel("Words")
    plt.ylabel("Tweets")
    save_chart("text_length.png")


def plot_class_pairs(df):
    """Show how often two classes appear together in the same tweet."""
    table = pd.DataFrame(0, index=CLASSES, columns=CLASSES)
    for labels in df["labels"]:
        for a in labels:
            for b in labels:
                table.loc[a, b] += 1

    plt.figure(figsize=(8, 7))
    plt.imshow(table, cmap="Blues")
    plt.colorbar()
    plt.xticks(range(len(CLASSES)), CLASSES, rotation=45, ha="right")
    plt.yticks(range(len(CLASSES)), CLASSES)
    for i in range(len(CLASSES)):
        for j in range(len(CLASSES)):
            plt.text(j, i, table.iloc[i, j], ha="center", va="center", fontsize=8)
    plt.title("Classes that appear together")
    save_chart("class_pairs.png")


def main():
    df = pd.read_csv(READY_DATA_FILE, encoding="utf-8-sig")
    df["labels"] = df.apply(get_labels, axis=1)

    # Skip tweets with no valid label
    df = df[df["labels"].apply(len) > 0]
    print("Tweets used:", len(df))

    os.makedirs(CHARTS_DIR, exist_ok=True)
    plot_class_counts(df)
    plot_labels_per_tweet(df)
    plot_classes_by_source(df)
    plot_text_length(df)
    plot_class_pairs(df)


if __name__ == "__main__":
    main()
