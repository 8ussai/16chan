import json
import sys
from pathlib import Path

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

ROOT = Path(__file__).resolve().parents[2]
sys.path.append(str(ROOT / "RaqeebNet"))

from preprocessing.preprocess import clean_text

DEFAULT_DIR = ROOT / "RaqeebNet" / "training" / "output" / "round_two"
MAX_TOKENS = 128
OVERLAP = 32


class RaqeebNet:
    def __init__(self, tokenizer, model, thresholds):
        self.tokenizer = tokenizer
        self.model = model
        self.thresholds = thresholds

    def split(self, text):
        # The model reads only 128 tokens, so a long text becomes many chunks.
        # The overlap keeps a bad sentence from being cut between two chunks.
        chunks = self.tokenizer(
            clean_text(text),
            truncation=True,
            max_length=MAX_TOKENS,
            stride=OVERLAP,
            return_overflowing_tokens=True,
            padding=True,
            return_tensors="pt",
        )
        chunks.pop("overflow_to_sample_mapping", None)
        return chunks

    def classify(self, text):
        """Return the offensive labels of the text. An empty list means clean."""
        with torch.no_grad():
            logits = self.model(**self.split(text)).logits

        # One bad chunk is enough, so keep the highest probability of each class.
        probs = torch.sigmoid(logits).max(dim=0).values

        labels = []
        for i, name in self.model.config.id2label.items():
            if name != "clean" and probs[i] >= self.thresholds[name]:
                labels.append(name)
        return labels


def load_raqeebnet(folder=DEFAULT_DIR):
    folder = Path(folder)
    model_dir = folder / "RaqeebNet-MARBERTv2"

    tokenizer = AutoTokenizer.from_pretrained(model_dir, local_files_only=True)
    model = AutoModelForSequenceClassification.from_pretrained(model_dir, local_files_only=True).eval()
    with open(folder / "thresholds.json", encoding="utf-8") as f:
        thresholds = json.load(f)

    return RaqeebNet(tokenizer, model, thresholds)
