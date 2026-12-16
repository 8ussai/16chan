"""Annotate the RaqeebNet datasets with a local LLM (Qwen3 on Ollama)"""

import csv
import os
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import List, Literal

import ollama
import pandas as pd
from pydantic import BaseModel, ValidationError

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # so we can import config
from config import ANNOTATIONS_FILE, CLASSES, CLASSES_FILE, DATA_DIR, LIMIT, MODEL, NUM_CTX, PARALLEL, TEMPERATURE
from ollama_local import start_server

# The shape of the answer we want back from the model
class Annotation(BaseModel):
    labels: List[Literal[tuple(CLASSES)]]
    reason: str


# ---------------- Load the data ----------------
def read_folder(name):
    """Read all .parquet files in data/<name> into one table."""
    folder = os.path.join(DATA_DIR, name)
    files = [os.path.join(folder, f) for f in os.listdir(folder) if f.endswith(".parquet")]
    return pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)


def load_tweets():
    """Read all datasets and put them in one table: text, source, original_label."""
    tables = []

    # L-HSAB: label 1 = abusive, 2 = hate, 3 = normal
    df = read_folder("l_hsab")
    lhsab_names = {0: "none", 1: "abusive", 2: "hate", 3: "normal"}
    tables.append(pd.DataFrame({
        "text": df["Tweet"].map(lambda s: s.encode("latin-1").decode("utf-8")),
        "source": "l_hsab",
        "original_label": df["label"].map(lhsab_names),
    }))

    # OSACT 2020: offensive (0/1) and hate (0/1)
    df = read_folder("osact2020")
    tables.append(pd.DataFrame({
        "text": df["tweet"],
        "source": "osact2020",
        "original_label": "off=" + df["offensive"].astype(str) + " hate=" + df["hate"].astype(str),
    }))

    # OSACT 2022: off, hs, vlg (vulgar), vio (violence)
    df = read_folder("osact2022")
    tables.append(pd.DataFrame({
        "text": df["tweet"],
        "source": "osact2022",
        "original_label": "off=" + df["off"].astype(str) + " hs=" + df["hs"].astype(str)
                          + " vlg=" + df["vlg"].astype(str) + " vio=" + df["vio"].astype(str),
    }))

    all_tweets = pd.concat(tables, ignore_index=True)
    all_tweets = all_tweets.drop_duplicates(subset="text").reset_index(drop=True)
    return all_tweets


def load_done_texts():
    """Return the set of texts that are already in the output file."""
    if not os.path.exists(ANNOTATIONS_FILE):
        return set()
    done = pd.read_csv(ANNOTATIONS_FILE, encoding="utf-8-sig")
    return set(done["text"])


# ---------------- Call the LLM ----------------
def build_system_prompt():
    with open(CLASSES_FILE, encoding="utf-8") as f:
        classes = f.read()
    return (
        "You are an expert annotator for Arabic text classification.\n"
        "Read the tweet and choose ALL the labels that apply, using these class definitions:\n\n"
        + classes
        + "\n\nRules:\n"
        "- A tweet can have more than one label.\n"
        "- 'clean' is used only alone, when no other label applies.\n"
        "- Tokens like @USER, URL and <LF> are placeholders, ignore them.\n"
        "- 'insult' needs a real curse or vulgar word. Harsh words or criticism alone are not 'insult'.\n"
        "- The word 'يا' is a normal way to call someone. 'يا قمر', 'يا شيخ', 'يا فندم', 'يا حبيبي' are not insults.\n"
        "- Emojis alone (like 😡 😤 😷 🖕) are not enough for any label. Judge the words.\n"
        "- Praise, love, complaints and jokes are not 'insult' unless they contain a curse.\n"
        "- Just mentioning a politician or a group is not 'insult' or 'hate_incitement'.\n"
        "- Give a very short reason (at most 10 words, in Arabic)."
    )


def annotate_tweet(system_prompt, text):
    response = ollama.chat(
        model=MODEL,
        messages=[
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": "Tweet:\n" + text},
        ],
        format=Annotation.model_json_schema(),  # force the answer to match our labels
        think=False,                            # no long reasoning, faster
        options={
            "temperature": TEMPERATURE,  # same answer every time
            "num_ctx": NUM_CTX,  # our prompt is short, a small context is faster
            "num_predict": 200,                 # stop runaway answers
        },
    )

    # If the answer is broken, we mark it for manual review
    try:
        result = Annotation.model_validate_json(response.message.content)
    except ValidationError:
        return ["NEEDS_REVIEW"], "bad model answer"

    labels = result.labels
    # Make sure 'clean' is never mixed with other labels
    if "clean" in labels and len(labels) > 1:
        labels = [label for label in labels if label != "clean"]
    return labels, result.reason


def main():
    tweets = load_tweets()
    done = load_done_texts()
    todo = tweets[~tweets["text"].isin(done)]
    if LIMIT is not None:
        todo = todo.head(LIMIT)

    print(f"Total tweets: {len(tweets)} | already done: {len(done)} | this run: {len(todo)}")

    server = start_server()
    system_prompt = build_system_prompt()

    os.makedirs(os.path.dirname(ANNOTATIONS_FILE), exist_ok=True)
    write_header = not os.path.exists(ANNOTATIONS_FILE)

    with open(ANNOTATIONS_FILE, "a", newline="", encoding="utf-8-sig") as f:
        writer = csv.writer(f)
        if write_header:
            writer.writerow(["text", "source", "original_label", "llm_labels", "reason", "reviewed_labels"])

        # Send several tweets at once; the server works on them in parallel
        with ThreadPoolExecutor(max_workers=PARALLEL) as pool:
            jobs = {pool.submit(annotate_tweet, system_prompt, row.text): row
                    for row in todo.itertuples()}

            try:
                for i, job in enumerate(as_completed(jobs), start=1):
                    row = jobs[job]
                    try:
                        labels, reason = job.result()
                    except Exception as e:  # Ollama error, timeout, ...
                        print(f"[{i}] error, skipping (will be retried next run): {e}")
                        continue

                    writer.writerow([row.text, row.source, row.original_label, "|".join(labels), reason, ""])
                    f.flush()  # save after every tweet, so nothing is lost if it stops
                    print(f"[{i}/{len(todo)}] {'|'.join(labels)}")
            except KeyboardInterrupt:
                print("Stopping... (run again to continue where you left off)")
                pool.shutdown(wait=False, cancel_futures=True)

    if server is not None:
        server.terminate()
    print("Done. Results in:", ANNOTATIONS_FILE)


if __name__ == "__main__":
    main()
