import io
import json
import sys
from pathlib import Path

import torch
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DIR = ROOT / "HayaNet" / "training" / "output" / "round_one"

# RaqeebNet has folders and files with the same names, so hide them while HayaNet's are imported.
SAME_NAMES = ("config", "preprocessing", "training")


def take_out():
    names = [name for name in sys.modules if name.split(".")[0] in SAME_NAMES]
    return {name: sys.modules.pop(name) for name in names}


other_modules = take_out()
old_path = sys.path[:]
sys.path.insert(0, str(ROOT / "HayaNet"))
try:
    from config import SMALL_SIZE
    from preprocessing.prepare import open_picture
    from training.model import blocked_score, load_model, make_transform
finally:
    # HayaNet's files also add to sys.path, so put the whole list back.
    sys.path[:] = old_path
    take_out()
    sys.modules.update(other_modules)


class HayaNet:
    def __init__(self, model, threshold):
        self.model = model
        self.threshold = threshold
        self.transform = make_transform(training=False)

    def classify(self, picture):
        """Return the score of the picture, and True if it must be blocked."""
        image = open_picture(picture)
        image.thumbnail((SMALL_SIZE, SMALL_SIZE))
        small = io.BytesIO()
        image.save(small, "JPEG", quality=90)
        image = Image.open(small)

        with torch.no_grad():
            probs = torch.softmax(self.model(self.transform(image).unsqueeze(0)), dim=1).numpy()

        score = float(blocked_score(probs)[0])
        return score, score >= self.threshold


def load_hayanet(folder=DEFAULT_DIR):
    folder = Path(folder)

    model = load_model(folder / "HayaNet.pt", torch.device("cpu")).eval()
    with open(folder / "threshold.json", encoding="utf-8") as f:
        threshold = json.load(f)["threshold"]

    return HayaNet(model, threshold)
