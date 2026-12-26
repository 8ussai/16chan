"""Train HayaNet and choose the threshold. Run test.py after it."""

import json
import os
import sys

import numpy as np
import pandas as pd
import torch
from torch import nn

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (BLOCKED_CLASSES, CLASSES, EPOCHS, HISTORY_FILE, LABEL_SMOOTHING, LEARNING_RATE,
                    MAX_NEUTRAL_BLOCKED, MODEL_FILE, PATIENCE, SEED, SPLIT_FILE, THRESHOLD_FILE,
                    TRAINING_OUTPUT_DIR, WEIGHT_DECAY)
from model import HayaNet, blocked_score, load_model, make_loader, predict, use_autocast


def train_one_epoch(model, loader, loss_function, optimizer, scheduler, device):
    """Show every training picture to the model once. Returns the average loss."""
    model.train()
    total = 0
    for pictures, labels in loader:
        pictures, labels = pictures.to(device), labels.to(device)
        with use_autocast(device):
            loss = loss_function(model(pictures), labels)
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
        scheduler.step()
        total += loss.item() * len(labels)
    return total / len(loader.dataset)


def choose_threshold(scores, labels):
    """The lowest threshold that blocks at most MAX_NEUTRAL_BLOCKED of the neutral pictures.

    A lower threshold catches more porn, but also blocks more normal pictures.
    """
    neutral = scores[labels == CLASSES.index("neutral")]
    for threshold in np.arange(0.01, 1, 0.01):
        if (neutral >= threshold).mean() <= MAX_NEUTRAL_BLOCKED:
            return round(float(threshold), 2)
    raise ValueError("No threshold is good enough, the model blocks too many neutral pictures")


def main():
    torch.manual_seed(SEED)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print("Device:", device)

    df = pd.read_csv(SPLIT_FILE, encoding="utf-8-sig")
    train, val = df[df["split"] == "train"], df[df["split"] == "val"]
    print("Train:", len(train), "| Validation:", len(val))
    train_loader, val_loader = make_loader(train, training=True), make_loader(val, training=False)

    model = HayaNet().to(device)
    loss_function = nn.CrossEntropyLoss(label_smoothing=LABEL_SMOOTHING)
    optimizer = torch.optim.AdamW(model.parameters(), lr=LEARNING_RATE, weight_decay=WEIGHT_DECAY)
    # The learning rate goes up in the first 10% of the training, then slowly down
    scheduler = torch.optim.lr_scheduler.OneCycleLR(
        optimizer, max_lr=LEARNING_RATE, total_steps=EPOCHS * len(train_loader), pct_start=0.1
    )

    os.makedirs(TRAINING_OUTPUT_DIR, exist_ok=True)
    history = []
    best_accuracy, best_epoch = -1, 0
    for epoch in range(1, EPOCHS + 1):
        loss = train_one_epoch(model, train_loader, loss_function, optimizer, scheduler, device)
        probs, labels = predict(model, val_loader, device)
        accuracy = float((probs.argmax(axis=1) == labels).mean())
        print(f"Epoch {epoch}: train loss {loss:.3f} | validation accuracy {accuracy:.3f}")

        history.append({"epoch": epoch, "train_loss": loss, "val_accuracy": accuracy})
        pd.DataFrame(history).to_csv(HISTORY_FILE, index=False)

        if accuracy > best_accuracy:
            best_accuracy, best_epoch = accuracy, epoch
            torch.save(model.state_dict(), MODEL_FILE)
        elif epoch - best_epoch >= PATIENCE:
            print(f"No improvement in {PATIENCE} epochs, stopping")
            break

    print("Best epoch:", best_epoch)
    probs, labels = predict(load_model(MODEL_FILE, device), val_loader, device)
    scores = blocked_score(probs)
    threshold = choose_threshold(scores, labels)
    bad = np.isin(labels, [CLASSES.index(name) for name in BLOCKED_CLASSES])
    print(f"Threshold: {threshold} | catches {(scores[bad] >= threshold).mean():.1%} of validation porn and hentai")

    with open(THRESHOLD_FILE, "w", encoding="utf-8") as f:
        json.dump({"threshold": threshold}, f, indent=2)
    print("Saved to:", TRAINING_OUTPUT_DIR)
    print("Now run test.py")


if __name__ == "__main__":
    main()
