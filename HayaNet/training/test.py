"""Test the trained model on the test set. Run it once for each round, at the end."""

import json
import os
import sys

import pandas as pd
import torch
from sklearn.metrics import classification_report, confusion_matrix

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (BLOCKED_CLASSES, CLASSES, MISTAKES_FILE, MODEL_FILE, PREDICTIONS_FILE, SPLIT_FILE,
                    TEST_REPORT_FILE, THRESHOLD_FILE)
from model import blocked_score, load_model, make_loader, predict


def make_report(results, threshold):
    """results has one row for each picture: class, predicted, score and blocked."""
    true, predicted = results["class"], results["predicted"]
    bad = true.isin(BLOCKED_CLASSES)
    blocked = results["blocked"]

    lines = [f"Pictures: {len(results)} | Threshold: {threshold}", ""]
    lines.append(f"Porn and hentai caught: {blocked[bad].mean():.1%} (goal: 95% or more)")
    lines.append("Blocked pictures in each class:")
    for name in CLASSES:
        goal = " (goal: 2% or less)" if name == "neutral" else ""
        lines.append(f"  {name:<10}{blocked[true == name].mean():>7.1%}{goal}")

    lines += ["", "The 5 classes:"]
    lines.append(classification_report(true, predicted, labels=CLASSES, zero_division=0))
    lines.append("Confusion matrix (row = true class, column = what the model said):")
    matrix = confusion_matrix(true, predicted, labels=CLASSES)
    lines.append(pd.DataFrame(matrix, index=CLASSES, columns=CLASSES).to_string())
    return "\n".join(lines)


def find_mistakes(results):
    """The wrong decisions, the most confident first. They may be wrong labels."""
    wrong = results[results["blocked"] != results["class"].isin(BLOCKED_CLASSES)]
    # A high score is a confident mistake if we blocked it, a low score if we didn't
    confidence = wrong["score"].where(wrong["blocked"], 1 - wrong["score"])
    return wrong.loc[confidence.sort_values(ascending=False).index]


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print("Device:", device)

    df = pd.read_csv(SPLIT_FILE, encoding="utf-8-sig")
    results = df[df["split"] == "test"][["file", "class"]].reset_index(drop=True)
    with open(THRESHOLD_FILE, encoding="utf-8") as f:
        threshold = json.load(f)["threshold"]

    probs, _ = predict(load_model(MODEL_FILE, device), make_loader(results, training=False), device)
    results["predicted"] = [CLASSES[i] for i in probs.argmax(axis=1)]
    results["score"] = blocked_score(probs)
    results["blocked"] = results["score"] >= threshold

    report = make_report(results, threshold)
    print(report)
    with open(TEST_REPORT_FILE, "w", encoding="utf-8") as f:
        f.write(report)
    results.to_csv(PREDICTIONS_FILE, index=False, encoding="utf-8-sig")
    find_mistakes(results).to_csv(MISTAKES_FILE, index=False, encoding="utf-8-sig")
    print("Saved to:", os.path.dirname(TEST_REPORT_FILE))


if __name__ == "__main__":
    main()
