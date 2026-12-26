# HayaNet

HayaNet is an image classifier that finds pornographic pictures. It is made for content moderation in the 16chan project.

The model is a simple CNN, trained from zero on 22,241 pictures. It has 2.4 million parameters, and the file is about 9 MB. See `training/model.md` for why this model was chosen.

**The version in use is training round one** (`training/output/round_one/`).

---

## Classes

The model has 5 classes, and gives a probability for each one.

| ID | Class | Meaning | Blocked |
|----|-------|---------|:-------:|
| 0 | `drawings` | Normal drawings, including anime | |
| 1 | `hentai` | Pornographic drawings | ✅ |
| 2 | `neutral` | Normal pictures | |
| 3 | `porn` | Pornographic pictures | ✅ |
| 4 | `sexy` | Revealing, but not pornographic | |

A picture is blocked when `P(hentai) + P(porn)` is **0.43** or more.

## Results (round one, test set of 2,781 pictures)

| | Result | Goal |
|---|--------:|--------:|
| Porn and hentai caught | **91.4%** | 95% or more |
| `neutral` blocked by mistake | **2.0%** | 2% or less |
| Accuracy on the 5 classes | 89.1% | |

| Class | Precision | Recall | F1 | Blocked |
|-------|--------:|--------:|--------:|--------:|
| porn | 0.97 | 0.92 | 0.94 | 93.3% |
| sexy | 0.90 | 0.95 | 0.93 | 2.9% |
| hentai | 0.88 | 0.88 | 0.88 | 89.4% |
| neutral | 0.90 | 0.86 | 0.88 | 2.0% |
| drawings | 0.82 | 0.85 | 0.83 | 11.2% |

**What this means for 16chan:**
- It is a good result for a simple CNN, and good enough to continue developing 16chan with it. We will improve it later.
- About 1 in 12 porn and hentai pictures will pass.
- About 1 in 9 normal drawings will be blocked by mistake, because `drawings` and `hentai` look alike.
- Pictures from real users can be different from the dataset, so the real results may be lower.
- **It cannot detect child abuse images.** It was not made for this.

---

## Project structure

```
HayaNet/
├── config.py                 all settings and paths
├── requirements.txt
├── data/nsfw_detect/         the dataset, one folder for each class (not in git)
├── preprocessing/
│   └── prepare.py            removes bad pictures, makes small copies and splits them
├── training/
│   ├── model.md              why this CNN
│   ├── model.py              dataset, CNN and predict function
│   ├── train.py              trains the model and chooses the threshold
│   └── test.py               tests the trained model on the test set
├── visualization/
│   └── visualize.py          charts of the data and the results
├── tests/                    unit tests, they use generated pictures only
└── reports/                  one report for each training round
```

The `output/` folders, the pictures and the model file are **not in git** (see `.gitignore`), so copy them between machines yourself.

## The pipeline

```
data/  ──prepare.py──>  images/ + split.csv + removed.csv
       ──train.py──>  HayaNet.pt + threshold.json + history.csv
       ──test.py──>  test_report.txt + predictions.csv + mistakes.csv
       ──visualize.py──>  charts
```

1. **Preparing.** Exact copies, broken pictures and pictures that are in two classes are removed (197 of 28,000). The rest is split 80/10/10, and similar pictures always stay in the same split.
2. **Training.** The CNN trains for up to 40 epochs, and the epoch with the best validation accuracy is kept. The threshold is the lowest one that blocks at most 2% of the `neutral` validation pictures.
3. **Testing.** The test set is used once for each round, and never to choose settings.

No script shows a picture from the dataset. The reports and charts have only numbers and file names.

---

## The dataset

[deepghs/nsfw_detect](https://huggingface.co/datasets/deepghs/nsfw_detect) from Hugging Face: 28,000 pictures, 5,600 in each class. You must log in and accept its terms to download it. See `data/nsfw_detect/README.md`.

**Be careful with it:**
- It contains real pornography. Check that it is legal where you are.
- It does not say where the pictures came from, or whether anyone checked them for illegal content.
- Never commit it, and never put it in a synced folder like OneDrive or Google Drive.

## Setup

Trained on Windows with an RTX 3080.

```
cd HayaNet
python -m venv .venv
.venv\Scripts\activate

# PyTorch with CUDA first, then the rest
pip install torch==2.14.1 torchvision==0.29.1 --index-url https://download.pytorch.org/whl/cu126
pip install -r requirements.txt

# Check the GPU is found (should print True)
python -c "import torch; print(torch.cuda.is_available())"
```

Unzip the dataset so that the class folders are directly in `data/nsfw_detect/`, like `data/nsfw_detect/porn/`.

Then run everything, from the `HayaNet` folder:

```
python preprocessing/prepare.py
python training/train.py
python training/test.py
python visualization/visualize.py
```

If training stops with `DataLoader worker exited unexpectedly`, set `LOADER_WORKERS = 0` in `config.py`. It is slower, but it works.

Run the tests with `python -m pytest`.

## Using the model (16chan)

Copy `HayaNet.pt` and `threshold.json` from `training/output/round_one/` to the same folder on the machine that runs 16chan.

**Prepare the picture the same way as in training**, or the results will be worse. This example does it:

```python
import io
import json

import torch
from PIL import Image

from config import MODEL_FILE, SMALL_SIZE, THRESHOLD_FILE
from preprocessing.prepare import open_picture
from training.model import blocked_score, load_model, make_transform

model = load_model(MODEL_FILE, torch.device("cpu")).eval()
transform = make_transform(training=False)
with open(THRESHOLD_FILE, encoding="utf-8") as f:
    threshold = json.load(f)["threshold"]


def classify(path):
    image = open_picture(path)
    image.thumbnail((SMALL_SIZE, SMALL_SIZE))
    small = io.BytesIO()
    image.save(small, "JPEG", quality=90)  # the model learned from JPEG copies like this one
    image = Image.open(small)

    with torch.no_grad():
        probs = torch.softmax(model(transform(image).unsqueeze(0)), dim=1).numpy()

    score = float(blocked_score(probs)[0])
    return score, score >= threshold


score, blocked = classify("picture.jpg")
print(f"Score: {score:.2f} | Blocked: {blocked}")
```

Notes:
- `open_picture()` raises an error if the file is broken or is not a picture. Refuse these files.
- Don't skip the JPEG step. Without it, 5 of 200 test pictures got a different decision.
- The model also runs on CPU.

---

## Developing it further

### Settings
Everything is in `config.py`:
- `TRAINING_ROUND`: which folder training writes to (`round_one`). **Change it before every new round**, so the old model is not overwritten.
- `BLOCKED_CLASSES`: add `"sexy"` to block it too. This needs a new threshold, but not a new model.
- `MAX_NEUTRAL_BLOCKED`: how many `neutral` pictures can be blocked by mistake. A higher number catches more porn.

### Training a new round
1. Set `TRAINING_ROUND = "round_two"` in `config.py` and make your change.
2. Run `train.py`, `test.py` and `visualize.py`.
3. Compare the new `test_report.txt` with round one. The test set is the same as long as the data and `SEED` don't change.
4. Write `reports/round_two.md` with the same sections: What we did, Results, What we found, Decisions, Next.
5. If the new round is better, use it in 16chan and update this README.

### Ideas for improving the model
- **A pretrained model.** MobileNetV3 is the next step. It already learned from millions of pictures.
- **Better labels.** `mistakes.csv` lists the wrong decisions, the most confident first. Some of them may be wrong labels.
- **A test set of hard normal pictures:** beach, sports, medical, statues, memes and screenshots.
