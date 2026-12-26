"""Prepare the pictures for training: remove the bad ones, make small copies and split them."""

import hashlib
import os
import random
import shutil
import sys
from collections import defaultdict
from multiprocessing import Pool

import numpy as np
import pandas as pd
from PIL import Image, ImageOps

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from config import (CLASSES, DATA_DIR, IMAGES_DIR, MAX_DIFFERENT_BITS, REMOVED_FILE, SEED, SMALL_SIZE,
                    SPLIT_FILE, TEST_SHARE, VAL_SHARE, WORKERS)


# ---------------- One picture ----------------
def open_picture(path):
    """Open a picture as RGB. The transparent parts become white."""
    with Image.open(path) as image:
        image = ImageOps.exif_transpose(image)  # phones save the rotation separately
        if image.mode in ("RGBA", "LA", "PA") or "transparency" in image.info:
            image = image.convert("RGBA")
            white = Image.new("RGBA", image.size, "white")
            image = Image.alpha_composite(white, image)
        return image.convert("RGB")


def picture_hash(image):
    """256 bits that describe the picture: is each point brighter than the one next to it?

    A resized or compressed copy gets almost the same bits.
    """
    gray = np.asarray(image.convert("L").resize((17, 16), Image.Resampling.BOX), dtype=np.int16)
    bits = gray[:, 1:] > gray[:, :-1]
    return np.packbits(bits).tobytes()


def read_picture(task):
    """Save a small copy of one picture, and return its two hashes. A broken picture returns an error."""
    source, target = task
    try:
        with open(source, "rb") as f:
            file_hash = hashlib.sha256(f.read()).hexdigest()
        image = open_picture(source)
    except Exception as error:  # Pillow raises many kinds of errors for broken pictures
        return {"file_hash": "", "similar_hash": b"", "error": type(error).__name__}

    # Not inside the try: if saving fails (like a full disk), the picture is not broken, so we must stop.
    similar_hash = picture_hash(image)
    image.thumbnail((SMALL_SIZE, SMALL_SIZE))  # keeps the shape, and never makes it bigger
    image.save(target, "JPEG", quality=90)
    return {"file_hash": file_hash, "similar_hash": similar_hash, "error": ""}


def read_all(data_dir, images_dir):
    """Read every picture with all the processors. Returns one row for each picture."""
    rows, tasks = [], []
    for name in CLASSES:
        os.makedirs(os.path.join(images_dir, name), exist_ok=True)
        for file in sorted(os.listdir(os.path.join(data_dir, name))):
            small = f"{name}/{os.path.splitext(file)[0]}.jpg"
            rows.append({"file": small, "class": name})
            tasks.append((os.path.join(data_dir, name, file), os.path.join(images_dir, small)))

    if len({row["file"] for row in rows}) != len(rows):
        raise ValueError("Two pictures have the same name")

    with Pool(WORKERS) as pool:
        results = []
        for result in pool.imap(read_picture, tasks, chunksize=32):
            results.append(result)
            if len(results) % 5000 == 0:
                print(f"  {len(results)} / {len(tasks)}")
    return pd.concat([pd.DataFrame(rows), pd.DataFrame(results)], axis=1)


# ---------------- Duplicates ----------------
def find_exact_copies(df):
    """Returns {row: reason} for the copies to remove. The first copy stays, if they agree on the class."""
    removed = {}
    for _, copies in df.groupby("file_hash"):
        if copies["class"].nunique() > 1:
            removed.update({i: "same picture in two classes" for i in copies.index})
        else:
            removed.update({i: "exact copy" for i in copies.index[1:]})
    return removed


def find_similar_pairs(hashes):
    """Compare every picture with every other one. Returns the pairs (i, j) that look the same."""
    # 256 bits = 4 numbers of 64 bits, so numpy compares them very fast.
    numbers = np.frombuffer(b"".join(hashes), dtype=np.uint64).reshape(-1, 4)
    pairs = []
    for i in range(len(numbers) - 1):
        different_bits = np.bitwise_count(numbers[i + 1:] ^ numbers[i]).sum(axis=1)
        for j in np.flatnonzero(different_bits <= MAX_DIFFERENT_BITS):
            pairs.append((i, i + 1 + int(j)))
    return pairs


def make_groups(count, pairs):
    """Pictures that are connected by similar pairs get the same group number."""
    parent = list(range(count))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for i, j in pairs:
        parent[find(j)] = find(i)
    return [find(i) for i in range(count)]


# ---------------- Split ----------------
def split_groups(df):
    """80% train, 10% validation, 10% test, in each class. A group is never divided.

    Otherwise the model is tested on pictures it already saw, and the score is too good.
    """
    split = pd.Series("train", index=df.index)
    for name in CLASSES:
        pictures = df[df["class"] == name]
        groups = defaultdict(list)
        for i, group in pictures["group"].items():
            groups[group].append(i)

        groups = list(groups.values())
        random.Random(SEED).shuffle(groups)

        room = {"test": round(len(pictures) * TEST_SHARE), "val": round(len(pictures) * VAL_SHARE)}
        for group in groups:
            for part in room:
                if len(group) <= room[part]:
                    split[group] = part
                    room[part] -= len(group)
                    break
    return split


# ---------------- Everything ----------------
def remove(df, reasons, removed):
    """Move the rows in reasons ({row: reason}) from df to the removed list."""
    for i, reason in reasons.items():
        removed.append({"file": df.at[i, "file"], "reason": reason})
    return df.drop(index=list(reasons)).reset_index(drop=True)


def prepare(data_dir, images_dir):
    """Returns the table of the good pictures with their split, and the table of the removed ones."""
    shutil.rmtree(images_dir, ignore_errors=True)  # the small copies of the last run

    print("Reading the pictures and making small copies...")
    df = read_all(data_dir, images_dir)
    removed = []

    broken = df[df["error"] != ""]
    df = remove(df, {i: f"broken: {error}" for i, error in broken["error"].items()}, removed)
    df = remove(df, find_exact_copies(df), removed)

    print("Looking for similar pictures...")
    pairs = find_similar_pairs(df["similar_hash"])
    classes = df["class"].tolist()
    # The same picture in two classes: we can't know which label is right, so both go.
    confused = {i for pair in pairs for i in pair if classes[pair[0]] != classes[pair[1]]}
    groups = make_groups(len(df), [pair for pair in pairs if not confused & set(pair)])
    df["group"] = groups
    df = remove(df, {i: "similar picture in two classes" for i in sorted(confused)}, removed)

    df["split"] = split_groups(df)
    removed = pd.DataFrame(removed, columns=["file", "reason"])
    for file in removed["file"]:
        path = os.path.join(images_dir, file)
        if os.path.exists(path):
            os.remove(path)
    return df[["file", "class", "split", "group"]], removed


def main():
    df, removed = prepare(DATA_DIR, IMAGES_DIR)
    df.to_csv(SPLIT_FILE, index=False, encoding="utf-8-sig")
    removed.to_csv(REMOVED_FILE, index=False, encoding="utf-8-sig")

    print("\nRemoved:", len(removed))
    print(removed["reason"].value_counts().to_string())
    sizes = df["group"].value_counts()
    print("\nGroups of similar pictures:", (sizes > 1).sum(), "| Biggest:", sizes.max())
    print("\nPictures in each split:")
    print(pd.crosstab(df["class"], df["split"], margins=True)[["train", "val", "test", "All"]].to_string())
    print("\nSaved to:", os.path.dirname(SPLIT_FILE))


if __name__ == "__main__":
    main()
