"""Fine-tune MARBERTv2 on the merged data. Run test.py after it."""

import json
import os
import sys

import numpy as np
import pandas as pd
import torch
from iterstrat.ml_stratifiers import MultilabelStratifiedShuffleSplit
from sklearn.metrics import f1_score
from transformers import get_linear_schedule_with_warmup

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (CLEAN_KEEP, EPOCHS, LEARNING_RATE, MERGED_DATA_FILE, SEED, TEST_DATA_FILE,
                    THRESHOLD_MAX, THRESHOLD_MIN, THRESHOLDS_FILE, TRAIN_CLASSES, TRAINED_MODEL_DIR,
                    TRAINING_OUTPUT_DIR)
from model import labels_to_vector, load_model, load_tokenizer, make_loader, predict


def split_data(df):
    """80% train, 10% validation, 10% test. Every split gets some of each class."""
    y = np.array(df["labels"].apply(labels_to_vector).tolist())

    first = MultilabelStratifiedShuffleSplit(n_splits=1, test_size=0.2, random_state=SEED)
    train_idx, rest_idx = next(first.split(df, y))
    train, rest = df.iloc[train_idx], df.iloc[rest_idx]

    y_rest = y[rest_idx]
    second = MultilabelStratifiedShuffleSplit(n_splits=1, test_size=0.5, random_state=SEED)
    val_idx, test_idx = next(second.split(rest, y_rest))
    val, test = rest.iloc[val_idx], rest.iloc[test_idx]

    return train.reset_index(drop=True), val.reset_index(drop=True), test.reset_index(drop=True)


def drop_some_clean(train):
    """Keep only CLEAN_KEEP clean tweets in the train set, so clean is not 92% of it."""
    clean = train[train["labels"] == "clean"]
    others = train[train["labels"] != "clean"]
    clean = clean.sample(n=min(CLEAN_KEEP, len(clean)), random_state=SEED)
    return pd.concat([clean, others]).sample(frac=1, random_state=SEED).reset_index(drop=True)


def class_weights(train):
    """Rare classes get a bigger weight. sqrt keeps the weight of the tiny class from getting huge."""
    y = np.array(train["labels"].apply(labels_to_vector).tolist())
    positives = y.sum(axis=0)
    negatives = len(y) - positives
    return torch.tensor(np.sqrt(negatives / positives), dtype=torch.float)


def best_thresholds(probs, labels):
    """For each class, try thresholds from THRESHOLD_MIN to THRESHOLD_MAX and keep the one with the best F1 on validation."""
    thresholds = []
    for i in range(len(TRAIN_CLASSES)):
        best_t, best_f1 = 0.5, -1
        for t in np.arange(THRESHOLD_MIN, THRESHOLD_MAX + 0.01, 0.05):
            f1 = f1_score(labels[:, i], probs[:, i] >= t, zero_division=0)
            if f1 > best_f1:
                best_t, best_f1 = t, f1
        thresholds.append(round(float(best_t), 2))
    return thresholds


def main():
    torch.manual_seed(SEED)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print("Device:", device)

    df = pd.read_csv(MERGED_DATA_FILE, encoding="utf-8-sig")
    train, val, test = split_data(df)
    print("Train:", len(train), "| Validation:", len(val), "| Test:", len(test))
    train = drop_some_clean(train)
    print("Train after dropping some clean tweets:", len(train))

    # Save the test set so test.py uses the same tweets
    os.makedirs(TRAINING_OUTPUT_DIR, exist_ok=True)
    test.to_csv(TEST_DATA_FILE, index=False, encoding="utf-8-sig")

    tokenizer = load_tokenizer()
    model = load_model().to(device)

    train_loader = make_loader(train, tokenizer, shuffle=True)
    val_loader = make_loader(val, tokenizer, shuffle=False)

    loss_fn = torch.nn.BCEWithLogitsLoss(pos_weight=class_weights(train).to(device))
    optimizer = torch.optim.AdamW(model.parameters(), lr=LEARNING_RATE)
    total_steps = len(train_loader) * EPOCHS
    scheduler = get_linear_schedule_with_warmup(optimizer, int(0.1 * total_steps), total_steps)
    scaler = torch.amp.GradScaler(enabled=device.type == "cuda")

    best_f1 = -1
    for epoch in range(1, EPOCHS + 1):
        model.train()
        total_loss = 0
        for step, batch in enumerate(train_loader, start=1):
            labels = batch.pop("labels").to(device)
            batch = {key: value.to(device) for key, value in batch.items()}

            optimizer.zero_grad()
            with torch.autocast(device_type=device.type, enabled=device.type == "cuda"):
                logits = model(**batch).logits
            loss = loss_fn(logits.float(), labels)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
            scheduler.step()

            total_loss += loss.item()
            if step % 50 == 0:
                print(f"  epoch {epoch} | step {step}/{len(train_loader)} | loss {total_loss / step:.4f}")

        probs, labels = predict(model, val_loader, device)
        val_f1 = f1_score(labels, probs >= 0.5, average="macro", zero_division=0)
        print(f"Epoch {epoch} | train loss {total_loss / len(train_loader):.4f} | validation macro F1 {val_f1:.4f}")

        # Keep the epoch with the best validation score
        if val_f1 > best_f1:
            best_f1 = val_f1
            model.save_pretrained(TRAINED_MODEL_DIR)
            tokenizer.save_pretrained(TRAINED_MODEL_DIR)
            print("  Saved the best model so far")

    # Load the best model and find a threshold for each class on validation
    model = load_model(TRAINED_MODEL_DIR).to(device)
    probs, labels = predict(model, val_loader, device)
    thresholds = dict(zip(TRAIN_CLASSES, best_thresholds(probs, labels)))
    print("Thresholds:", thresholds)

    with open(THRESHOLDS_FILE, "w", encoding="utf-8") as f:
        json.dump(thresholds, f, indent=2)
    print("Saved to:", TRAINING_OUTPUT_DIR)
    print("Now run test.py")


if __name__ == "__main__":
    main()
