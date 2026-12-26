"""The dataset, the CNN and the predict function."""

import os
import sys

import numpy as np
import torch
from PIL import Image, ImageOps
from torch import nn
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (BATCH_SIZE, BLOCKED_CLASSES, CLASSES, DROPOUT, FILTERS, IMAGE_SIZE, IMAGES_DIR,
                    LOADER_WORKERS)


# ---------------- Data ----------------
def make_square(image):
    """Resize the whole picture and fill the empty sides with black. Nothing is cut."""
    return ImageOps.pad(image, (IMAGE_SIZE, IMAGE_SIZE))


def make_transform(training):
    """Picture -> numbers from -1 to 1. In training, each picture is changed a little every time."""
    steps = [make_square]
    if training:
        steps += [
            transforms.RandomResizedCrop(IMAGE_SIZE, scale=(0.7, 1.0), ratio=(0.9, 1.1)),
            transforms.RandomHorizontalFlip(),
            # Changing the colors stops the model from learning "skin color = porn"
            transforms.ColorJitter(brightness=0.3, contrast=0.3, saturation=0.3, hue=0.05),
        ]
    steps += [transforms.ToTensor(), transforms.Normalize([0.5] * 3, [0.5] * 3)]
    return transforms.Compose(steps)


class PictureDataset(Dataset):
    """Reads the small copies that prepare.py made."""

    def __init__(self, df, training):
        self.files = df["file"].tolist()
        self.labels = [CLASSES.index(name) for name in df["class"]]
        self.transform = make_transform(training)

    def __len__(self):
        return len(self.files)

    def __getitem__(self, index):
        with Image.open(os.path.join(IMAGES_DIR, self.files[index])) as image:
            return self.transform(image.convert("RGB")), self.labels[index]


def make_loader(df, training):
    return DataLoader(
        PictureDataset(df, training),
        batch_size=BATCH_SIZE,
        shuffle=training,
        num_workers=LOADER_WORKERS,
        persistent_workers=LOADER_WORKERS > 0,
        pin_memory=torch.cuda.is_available(),
    )


# ---------------- Model ----------------
def make_block(inputs, outputs):
    """Two convolutions, then the picture becomes half the size."""
    return nn.Sequential(
        nn.Conv2d(inputs, outputs, kernel_size=3, padding=1, bias=False),
        nn.BatchNorm2d(outputs),
        nn.ReLU(),
        nn.Conv2d(outputs, outputs, kernel_size=3, padding=1, bias=False),
        nn.BatchNorm2d(outputs),
        nn.ReLU(),
        nn.MaxPool2d(2),
    )


class HayaNet(nn.Module):
    """A simple CNN: 5 blocks, then one number for each class."""

    def __init__(self):
        super().__init__()
        sizes = [3] + FILTERS  # 3 = red, green, blue
        self.blocks = nn.Sequential(*[make_block(sizes[i], sizes[i + 1]) for i in range(len(FILTERS))])
        self.classifier = nn.Sequential(
            nn.AdaptiveAvgPool2d(1),  # the average of each filter
            nn.Flatten(),
            nn.Dropout(DROPOUT),
            nn.Linear(FILTERS[-1], len(CLASSES)),
        )

    def forward(self, pictures):
        return self.classifier(self.blocks(pictures))


def load_model(path, device):
    model = HayaNet()
    model.load_state_dict(torch.load(path, map_location=device, weights_only=True))
    return model.to(device)


# ---------------- Predict ----------------
def use_autocast(device):
    """On the GPU, use smaller numbers (bfloat16). It is faster and needs less memory."""
    return torch.autocast(device_type=device.type, dtype=torch.bfloat16, enabled=device.type == "cuda")


def predict(model, loader, device):
    """Return the probabilities and the true labels for a whole split."""
    model.eval()
    all_probs, all_labels = [], []
    with torch.no_grad():
        for pictures, labels in loader:
            with use_autocast(device):
                logits = model(pictures.to(device))
            all_probs.append(torch.softmax(logits.float(), dim=1).cpu().numpy())
            all_labels.append(labels.numpy())
    return np.concatenate(all_probs), np.concatenate(all_labels)


def blocked_score(probs):
    """P(hentai) + P(porn) for each picture."""
    return probs[:, [CLASSES.index(name) for name in BLOCKED_CLASSES]].sum(axis=1)
