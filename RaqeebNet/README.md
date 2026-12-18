# RaqeebNet

RaqeebNet is a multi-label classifier for Arabic tweets. It flags insults, religious offense, obscenity and hate speech, and is used for content moderation in the 16chan project.

The model is **RaqeebNet-MARBERTv2**: [MARBERTv2](https://huggingface.co/UBC-NLP/MARBERTv2) fine-tuned on 23,690 labeled Arabic tweets. See `training/model.md` for why this model was chosen.

**The version in use is training round two** (`training/output/round_two/`).

---

## Classes

The model has 5 output classes. A tweet can have more than one class, but `clean` is never combined with another.

| ID | Label | Meaning |
|----|-------|---------|
| 0 | `insult` | Curses, vulgar words and attacks on honor. Harsh talk without curse words (يا غبي، يا حمار) is not an insult. |
| 1 | `religious_offense` | Cursing religion, God or the prophets; mocking religious rituals; promoting alcohol, gambling, drugs or zina. |
| 2 | `obscenity` | Explicit sexual content, sexual ads, and requests for sexual contact. |
| 3 | `hate_incitement` | Hate or incitement against people because of their religion, race or nationality only. |
| 4 | `clean` | None of the above. |

The full definitions, in Arabic, are in `CLASSES.md`. The tweets were annotated with 7 classes, and `blasphemy`, `ritual_mockery` and `haram_promotion` were later merged into `religious_offense` because they had too few examples.

## Results (round two, test set of 2,372 tweets)

| Class | Precision | Recall | F1 | Test tweets |
|-------|--------:|--------:|--------:|--------:|
| clean | 0.97 | 0.98 | 0.98 | 2,180 |
| insult | 0.76 | 0.89 | 0.82 | 142 |
| hate_incitement | 0.47 | 0.75 | 0.57 | 36 |
| religious_offense | 0.29 | 0.50 | 0.36 | 8 |
| obscenity | 0.33 | 0.33 | 0.33 | 21 |
| **macro average** | 0.56 | 0.69 | **0.61** | |

**What this means for 16chan:**
- `insult` and `clean` are reliable.
- `hate_incitement`, `obscenity` and `religious_offense` are weak. Use them to flag posts for a human moderator, not to remove posts automatically.

---

## Project structure

```
RaqeebNet/
├── config.py                 all settings and paths (rounds, classes, model, hyperparameters)
├── CLASSES.md                class definitions (also sent to the LLM in its prompt)
├── requirements.txt
├── data/                     the raw datasets: L-HSAB, OSACT2020, OSACT2022 (parquet, not in git)
├── annotation/
│   ├── setup_ollama.py       downloads Ollama and the Qwen3 model
│   ├── ollama_local.py       starts the local Ollama server
│   ├── annotate.py           labels every tweet with the LLM
│   └── review.cpp            program to review the uncertain tweets by hand
├── preprocessing/
│   ├── preprocess.py         cleans the text (URLs, mentions, diacritics, alef forms, repeated letters)
│   └── merge_classes.py      merges the small classes into religious_offense
├── visualization/
│   └── visualize.py          charts of the classes
├── training/
│   ├── model.md              why MARBERTv2
│   ├── model.py              dataset, model, data loader and predict function
│   ├── train.py              fine-tunes the model and tunes the thresholds
│   └── test.py               tests the trained model on the test set
└── reports/                  one report for each annotation and training round
```

Each step writes to `<step>/output/<round>/`. The `output/` folders, the data and the model files are **not in git** (see `.gitignore`), so copy them between machines yourself.

## The pipeline

```
data/  ──annotate.py──>  annotations.csv  ──review──>  reviewed_labels
       ──preprocess.py──>  ready_data.csv  ──merge_classes.py──>  merged_data.csv
       ──train.py──>  RaqeebNet-MARBERTv2 + thresholds.json  ──test.py──>  test_report.txt
```

1. **Annotation.** A local LLM (Qwen3 30B through Ollama) labels every tweet with the 7 annotation classes. The code also checks its answers: curse words are matched against a list, and `hate_incitement` needs a religion, race or nationality target. This took 6 rounds of prompt changes (see `reports/`).
2. **Review.** The 1,614 tweets with the uncertain classes were reviewed, and the answers saved in the `reviewed_labels` column. When it is filled, it wins over `llm_labels`.
3. **Preprocessing.** The text is cleaned the same way it must be cleaned before prediction.
4. **Merging.** The 7 annotation classes become 5 training classes.
5. **Training.** MARBERTv2 is fine-tuned on an 80/10/10 stratified split. Only 6,000 clean tweets are kept in the train set, the loss is weighted for rare classes, and a threshold is tuned for each class on the validation set.

---

## Setup

Trained on Windows with an RTX 3080 (12 GB).

```
cd RaqeebNet
python -m venv .venv
.venv\Scripts\activate

# PyTorch with CUDA first, then the rest
pip install torch --index-url https://download.pytorch.org/whl/cu126
pip install -r requirements.txt

# Check the GPU is found (should print True)
python -c "import torch; print(torch.cuda.is_available())"
```

Put the datasets in `data/l_hsab/`, `data/osact2020/` and `data/osact2022/` as `.parquet` files. Each folder has a `README.md` describing its dataset.

## Using the model (16chan)

Copy the folder `training/output/round_two/RaqeebNet-MARBERTv2/` and `training/output/round_two/thresholds.json` to the machine that runs 16chan.

**Clean the text with the same `clean_text()` used in training before predicting**, or the results will be worse.

```python
import json

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from preprocessing.preprocess import clean_text

MODEL_DIR = "training/output/round_two/RaqeebNet-MARBERTv2"
THRESHOLDS_FILE = "training/output/round_two/thresholds.json"

tokenizer = AutoTokenizer.from_pretrained(MODEL_DIR)
model = AutoModelForSequenceClassification.from_pretrained(MODEL_DIR).eval()
with open(THRESHOLDS_FILE, encoding="utf-8") as f:
    thresholds = json.load(f)


def classify(text):
    inputs = tokenizer(clean_text(text), truncation=True, max_length=128, return_tensors="pt")
    with torch.no_grad():
        probs = torch.sigmoid(model(**inputs).logits)[0]

    labels = []
    for i, prob in enumerate(probs):
        name = model.config.id2label[i]
        if name != "clean" and prob >= thresholds[name]:
            labels.append(name)
    return labels or ["clean"]


print(classify("مثال على تغريدة"))
```

Notes:
- `classify()` returns the offensive classes that pass their threshold, or `["clean"]` if none do.
- The class names come from the model's `config.json`, so they always match the trained model.
- The model runs on CPU too. It is a BERT-base model, so one tweet takes a fraction of a second.

---

## Developing it further

### Settings
Everything is in `config.py`:
- `ROUND`: which annotation round the data comes from (`final`).
- `TRAINING_ROUND`: which folder training writes to (`round_two`). **Change it before every new training round**, so the old model is not overwritten.
- `EPOCHS`, `LEARNING_RATE`, `BATCH_SIZE`, `MAX_LENGTH`, `CLEAN_KEEP`, `THRESHOLD_MIN`, `THRESHOLD_MAX`, `SEED`: training settings.

### Training a new round
1. Set `TRAINING_ROUND = "round_three"` in `config.py` and make your change.
2. Train and test, from the `RaqeebNet` folder:
   ```
   python training/train.py
   python training/test.py
   ```
3. Compare `training/output/round_three/test_report.txt` with round two. The test set is the same as long as the data and `SEED` don't change, so the numbers can be compared directly.
4. Write `reports/round_three_of_training.md` with the sections the other reports use: What we did, Results, What we found, Decisions, Next.
5. If the new round is better, use it in 16chan and update this README.

### Rebuilding the data
Only needed if you change the annotation, the text cleaning or the classes:
```
python annotation/setup_ollama.py      # once: downloads Ollama and the model
python annotation/annotate.py          # about 7 hours for all tweets on an RTX 3080
python preprocessing/preprocess.py
python preprocessing/merge_classes.py
python visualization/visualize.py
```
Set `ROUND` in `config.py` to a new name first, so the old annotations are kept. `annotate.py` can be stopped with Ctrl+C and continues where it stopped on the next run.

Note: if you change `preprocess.py`, the text the model sees changes, so the model must be trained again. 16chan must use the same `clean_text()` as the model it loads.

### Ideas for improving the model
- **More data for the small classes.** This is the biggest problem: `religious_offense` has 76 tweets and `obscenity` 212. Find more tweets with religious, alcohol, drug or sexual keywords, annotate them, and add them to the data.
- **Better labels.** The small classes still have some wrong labels. Reviewing a random sample, and fixing it, will help more than tuning settings.
- **Settings to try:** `CLEAN_KEEP` (4,000–10,000), `LEARNING_RATE` (3e-5), `EPOCHS` (2–3), and the threshold range for `obscenity`.
- **Several seeds.** The small classes have only 8–36 test tweets, so one run can be lucky or unlucky. Train with 2–3 values of `SEED` before deciding a change really helps.
- **Other models to compare:** `CAMeL-Lab/bert-base-arabic-camelbert-da` or `aubmindlab/bert-base-arabertv02-twitter`. Change `BERT_MODEL` in `config.py`.
