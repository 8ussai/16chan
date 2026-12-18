"""The dataset and the MARBERTv2 model for multi-label classification."""

import os
import sys

import numpy as np
import torch
from torch.utils.data import DataLoader, Dataset
from transformers import AutoModelForSequenceClassification, AutoTokenizer

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import BATCH_SIZE, BERT_MODEL, MAX_LENGTH, TRAIN_CLASSES


class TweetDataset(Dataset):
    """Turns the tweets into token ids, and the labels into a list of 0s and 1s."""

    def __init__(self, texts, labels, tokenizer):
        self.encodings = tokenizer(
            list(texts),
            truncation=True,
            padding="max_length",
            max_length=MAX_LENGTH,
        )
        self.labels = labels

    def __len__(self):
        return len(self.labels)

    def __getitem__(self, index):
        item = {key: torch.tensor(values[index]) for key, values in self.encodings.items()}
        item["labels"] = torch.tensor(self.labels[index], dtype=torch.float)
        return item


def labels_to_vector(labels):
    """'insult|hate_incitement' -> [1, 0, 0, 1, 0]"""
    labels = str(labels).split("|")
    return [1 if name in labels else 0 for name in TRAIN_CLASSES]


def load_tokenizer(path=BERT_MODEL):
    return AutoTokenizer.from_pretrained(path)


def load_model(path=BERT_MODEL):
    """MARBERTv2 with one output for each class. Each output is a yes/no (sigmoid)."""
    return AutoModelForSequenceClassification.from_pretrained(
        path,
        num_labels=len(TRAIN_CLASSES),
        problem_type="multi_label_classification",
        id2label={i: name for i, name in enumerate(TRAIN_CLASSES)},
        label2id={name: i for i, name in enumerate(TRAIN_CLASSES)},
    )


def make_loader(df, tokenizer, shuffle):
    labels = df["labels"].apply(labels_to_vector).tolist()
    dataset = TweetDataset(df["text"], labels, tokenizer)
    return DataLoader(dataset, batch_size=BATCH_SIZE, shuffle=shuffle)


def predict(model, loader, device):
    """Return the probabilities and the true labels for a whole split."""
    model.eval()
    all_probs, all_labels = [], []
    with torch.no_grad():
        for batch in loader:
            labels = batch.pop("labels")
            batch = {key: value.to(device) for key, value in batch.items()}
            with torch.autocast(device_type=device.type, enabled=device.type == "cuda"):
                logits = model(**batch).logits
            all_probs.append(torch.sigmoid(logits.float()).cpu().numpy())
            all_labels.append(labels.numpy())
    return np.concatenate(all_probs), np.concatenate(all_labels)
