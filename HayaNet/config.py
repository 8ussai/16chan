"""All the settings and paths of HayaNet in one place."""

import os

# ---------------- Classes ----------------
CLASSES = ["drawings", "hentai", "neutral", "porn", "sexy"]  # also the folder names

# ---------------- Folders ----------------
ROOT = os.path.dirname(os.path.abspath(__file__))  # the HayaNet folder
DATA_DIR = os.path.join(ROOT, "data", "nsfw_detect")
PREPROCESSING_OUTPUT_DIR = os.path.join(ROOT, "preprocessing", "output")

# ---------------- Files of each step ----------------
IMAGES_DIR = os.path.join(PREPROCESSING_OUTPUT_DIR, "images")
SPLIT_FILE = os.path.join(PREPROCESSING_OUTPUT_DIR, "split.csv")
REMOVED_FILE = os.path.join(PREPROCESSING_OUTPUT_DIR, "removed.csv")

# ---------------- Preprocessing ----------------
WORKERS = 8             # how many pictures to read at the same time
SMALL_SIZE = 256        # the longest side of the small copies
MAX_DIFFERENT_BITS = 16 # two pictures are similar if at most 16 of the 256 bits of their hashes differ
VAL_SHARE = 0.1
TEST_SHARE = 0.1        # the rest (80%) is the train set
SEED = 42

# ---------------- Training ----------------
TRAINING_ROUND = "round_one"
TRAINING_OUTPUT_DIR = os.path.join(ROOT, "training", "output", TRAINING_ROUND)
MODEL_FILE = os.path.join(TRAINING_OUTPUT_DIR, "HayaNet.pt")
THRESHOLD_FILE = os.path.join(TRAINING_OUTPUT_DIR, "threshold.json")
HISTORY_FILE = os.path.join(TRAINING_OUTPUT_DIR, "history.csv")
TEST_REPORT_FILE = os.path.join(TRAINING_OUTPUT_DIR, "test_report.txt")
PREDICTIONS_FILE = os.path.join(TRAINING_OUTPUT_DIR, "predictions.csv")
MISTAKES_FILE = os.path.join(TRAINING_OUTPUT_DIR, "mistakes.csv")
CHARTS_DIR = os.path.join(ROOT, "visualization", "output", TRAINING_ROUND)

IMAGE_SIZE = 224
FILTERS = [32, 64, 128, 256, 256]  # one block for each number
DROPOUT = 0.3
BATCH_SIZE = 64
EPOCHS = 40
PATIENCE = 7            # stop after 7 epochs with no improvement
LEARNING_RATE = 1e-3
WEIGHT_DECAY = 1e-4
LABEL_SMOOTHING = 0.1   # helps with wrong labels
LOADER_WORKERS = 6      # processes that read the pictures

# ---------------- Decision ----------------
BLOCKED_CLASSES = ["hentai", "porn"]  # score = the sum of their probabilities
MAX_NEUTRAL_BLOCKED = 0.02            # block at most 2% of the neutral pictures by mistake
