"""Make charts of the data, the training and the test results. It never shows a picture from the dataset.

Run it after training/test.py.
"""

import json
import os
import sys

import matplotlib

matplotlib.use("Agg")  # only save files, don't open windows
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (BLOCKED_CLASSES, CHARTS_DIR, CLASSES, HISTORY_FILE, PREDICTIONS_FILE, SPLIT_FILE,
                    THRESHOLD_FILE)

BLUE, ORANGE, GREEN = "#257de0", "#f47230", "#00b894"  # easy to tell apart for color blind people
DARK, GRAY, LIGHT = "#191919", "#666666", "#e7e7e7"

plt.rcParams.update({
    "axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": "#c2c2c2",
    "axes.labelcolor": GRAY, "axes.titlecolor": DARK, "axes.titlelocation": "left", "axes.axisbelow": True,
    "xtick.color": GRAY, "ytick.color": GRAY, "text.color": DARK, "grid.color": LIGHT,
    "legend.frameon": False, "legend.labelcolor": GRAY,
})


def class_color(name):
    return ORANGE if name in BLOCKED_CLASSES else BLUE


def save_chart(name):
    path = os.path.join(CHARTS_DIR, name)
    plt.tight_layout()
    plt.savefig(path, dpi=120)
    plt.close()
    print("Saved:", path)


def plot_split_counts(df):
    table = pd.crosstab(df["class"], df["split"]).reindex(CLASSES)

    plt.figure(figsize=(8, 4.5))
    bottom = np.zeros(len(CLASSES))
    for split, label, color in [("train", "Train", BLUE), ("val", "Validation", ORANGE), ("test", "Test", GREEN)]:
        plt.bar(CLASSES, table[split], bottom=bottom, width=0.4, color=color, edgecolor="white", label=label)
        bottom += table[split].to_numpy()
    for i, total in enumerate(bottom):
        plt.annotate(f"{total:,.0f}", (i, total), xytext=(0, 5), textcoords="offset points", ha="center")
    plt.title("Pictures in each class")
    plt.ylabel("Pictures")
    plt.gca().yaxis.set_major_formatter("{x:,.0f}")
    plt.grid(axis="y")
    plt.legend(loc="upper left", bbox_to_anchor=(1, 1))
    save_chart("split_counts.png")


def plot_history(history):
    best = history.loc[history["val_accuracy"].idxmax()]

    _, (top, bottom) = plt.subplots(2, 1, figsize=(8, 6), sharex=True)
    top.plot(history["epoch"], history["train_loss"], color=BLUE, linewidth=2)
    top.set_title("Training loss (lower is better)")
    bottom.plot(history["epoch"], history["val_accuracy"], color=BLUE, linewidth=2)
    bottom.plot(best["epoch"], best["val_accuracy"], "o", color=BLUE, markersize=9, markeredgecolor="white")
    bottom.annotate(f"best: {best['val_accuracy']:.1%} (epoch {best['epoch']:.0f})",
                    (best["epoch"], best["val_accuracy"]), xytext=(0, 10), textcoords="offset points", ha="right")
    bottom.set_title("Validation accuracy (higher is better)")
    bottom.set_ylim(0, 1.05)
    bottom.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1))
    bottom.set_xlabel("Epoch")
    for chart in (top, bottom):
        chart.grid(axis="y")
    save_chart("history.png")


def plot_confusion_matrix(results):
    table = pd.crosstab(results["class"], results["predicted"]).reindex(index=CLASSES, columns=CLASSES, fill_value=0)

    plt.figure(figsize=(7, 6))
    plt.imshow(table, cmap="Blues")
    for i in range(len(CLASSES)):
        for j in range(len(CLASSES)):
            count = table.iloc[i, j]
            plt.text(j, i, count, ha="center", va="center", color="white" if count > table.values.max() / 2 else DARK)
    plt.xticks(range(len(CLASSES)), CLASSES)
    plt.yticks(range(len(CLASSES)), CLASSES)
    plt.tick_params(length=0)
    plt.gca().spines[:].set_visible(False)
    plt.xlabel("What the model said")
    plt.ylabel("True class")
    plt.title("Confusion matrix (test pictures)")
    save_chart("confusion_matrix.png")


def plot_blocked(results):
    shares = results.groupby("class")["blocked"].mean()
    good = [name for name in CLASSES if name not in BLOCKED_CLASSES]

    plt.figure(figsize=(8, 4))
    for names, label in [(BLOCKED_CLASSES, "Should be blocked"), (good, "Should not be blocked")]:
        bars = plt.barh(names, shares[names], height=0.4, color=class_color(names[0]), label=label)
        plt.bar_label(bars, fmt="{:.1%}", padding=4)
    plt.gca().invert_yaxis()
    plt.gca().xaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1))
    plt.xlim(0, 1.1)
    plt.xticks(np.arange(0, 1.1, 0.25))
    plt.grid(axis="x")
    plt.title("Blocked pictures in each class (test)")
    plt.legend(loc="upper left", bbox_to_anchor=(1, 1))
    save_chart("blocked_by_class.png")


def plot_scores(results, threshold):
    """Good classes should be on the left of the threshold, and the blocked classes on the right."""
    _, charts = plt.subplots(len(CLASSES), 1, figsize=(8, 9), sharex=True, sharey=True)
    for chart, name in zip(charts, CLASSES):
        scores = results.loc[results["class"] == name, "score"]
        # Each picture weighs 1 / all, so the bars show a share and not a count
        chart.hist(scores, bins=np.linspace(0, 1, 26), weights=np.full(len(scores), 1 / len(scores)),
                   color=class_color(name), rwidth=0.9)
        chart.axvline(threshold, color=GRAY, linewidth=1.5, linestyle=(0, (4, 3)))
        chart.set_title(f"{name} ({'should' if name in BLOCKED_CLASSES else 'should not'} be blocked)", fontsize=10)
        chart.yaxis.set_major_formatter(matplotlib.ticker.PercentFormatter(1))
        chart.grid(axis="y")
    charts[0].text(threshold + 0.01, 0.9, f"threshold {threshold}", color=GRAY, va="top",
                   transform=charts[0].get_xaxis_transform())
    charts[-1].set_xlabel("Score = P(" + ") + P(".join(BLOCKED_CLASSES) + ")")
    plt.suptitle("Scores of the test pictures (share of each class)", x=0.02, ha="left")
    save_chart("scores.png")


def main():
    results = pd.read_csv(PREDICTIONS_FILE, encoding="utf-8-sig")
    with open(THRESHOLD_FILE, encoding="utf-8") as f:
        threshold = json.load(f)["threshold"]

    os.makedirs(CHARTS_DIR, exist_ok=True)
    plot_split_counts(pd.read_csv(SPLIT_FILE, encoding="utf-8-sig"))
    plot_history(pd.read_csv(HISTORY_FILE))
    plot_confusion_matrix(results)
    plot_blocked(results)
    plot_scores(results, threshold)


if __name__ == "__main__":
    main()
