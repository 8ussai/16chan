"""Test the trained model on the test set that train.py saved."""

import json
import os
import sys

import numpy as np
import pandas as pd
import torch
from sklearn.metrics import classification_report

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import TEST_DATA_FILE, TEST_REPORT_FILE, THRESHOLDS_FILE, TRAIN_CLASSES, TRAINED_MODEL_DIR
from model import load_model, load_tokenizer, make_loader, predict


def main():
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print("Device:", device)

    test = pd.read_csv(TEST_DATA_FILE, encoding="utf-8-sig")
    print("Test tweets:", len(test))

    with open(THRESHOLDS_FILE, encoding="utf-8") as f:
        thresholds = json.load(f)
    print("Thresholds:", thresholds)

    tokenizer = load_tokenizer(TRAINED_MODEL_DIR)
    model = load_model(TRAINED_MODEL_DIR).to(device)
    test_loader = make_loader(test, tokenizer, shuffle=False)

    probs, labels = predict(model, test_loader, device)
    preds = probs >= np.array([thresholds[name] for name in TRAIN_CLASSES])

    report = classification_report(labels, preds, target_names=TRAIN_CLASSES, zero_division=0)
    print(report)

    with open(TEST_REPORT_FILE, "w", encoding="utf-8") as f:
        f.write(report)
    print("Saved to:", TEST_REPORT_FILE)


if __name__ == "__main__":
    main()
