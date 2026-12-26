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
