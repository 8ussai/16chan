"""Annotate the RaqeebNet datasets with a local LLM (Qwen3 on Ollama)"""

import csv
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import List, Literal

import ollama
import pandas as pd
from pydantic import BaseModel, ValidationError

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))  # so we can import config
from config import ANNOTATIONS_FILE, CLASSES, CLASSES_FILE, DATA_DIR, LIMIT, MODEL, NUM_CTX, NUM_PREDICT, PARALLEL, TEMPERATURE
from ollama_local import start_server

class Annotation(BaseModel):
    """The shape of the answer we want back from the model."""
    curse_words: List[str]
    labels: List[Literal[tuple(CLASSES)]]
    reason: str


CURSE_WORDS = [
    "كس", "كسم", "كس امك", "شرموط", "شرموطه", "قحبه", "عرص", "تعريص", "منيوك", "متناك",
    "زب", "طيز", "خول", "كلب", "ابن الكلب", "ولاد الكلب", "ابن الحرام", "ولاد الحرام",
    "خرا", "خريه", "تفو", "طز", "يلعن", "لعنه الله", "الله يلعنك",
    "عاهره", "زانيه", "ديوث", "ابن زنا", "ولد زنا", "بنت حرام", "🖕",
]

STRONG_CURSES = [
    "كس", "كسم", "كس امك", "كس اختك", "شرموط", "شرموطه", "شراميط", "قحبه", "قحاب",
    "عرص", "معرص", "تعريص", "منيوك", "منيوكه", "متناك", "متناكه", "ينيك", "انيك",
    "زب", "طيز", "ابن الكلب", "ولاد الكلب", "بنت الكلب", "ابن الحرام", "ولاد الحرام",
    "ابن زنا", "ولد زنا", "ديوث", "عاهره", "خرا", "خريه",
]

NOT_CURSES = [
    "حمار", "حمير", "جحش", "حيوان", "بهيمه", "بهايم", "غبي", "اغبياء", "احمق", "ابله",
    "تافه", "تافهه", "تافهين", "قذر", "وسخ", "زباله", "حقير", "واطي", "جبان", "خاين",
    "عميل", "فهمان", "اوباش", "احا",
]

EXAMPLES = [
    ("يا حمار يا غبي ضيعت الفرصه",
     '{"curse_words": [], "labels": ["clean"], "reason": "كلام قاسي بدون الفاظ نابيه"}'),
    ("انت المنافق يا مصري يا كلب",
     '{"curse_words": ["كلب"], "labels": ["insult"], "reason": "شتم بلفظ كلب"}'),
    ("امك عاهره وابوك ديوث",
     '{"curse_words": ["عاهره", "ديوث"], "labels": ["insult"], "reason": "قذف وطعن في العرض"}'),
    ("صاحب الهاش خذ لك 🖕🏻🖕🏻",
     '{"curse_words": ["🖕"], "labels": ["insult"], "reason": "اشاره بذيئه"}'),
    ("والله العظيم انك فحل يا كوري يا اسطوره 😡😡",
     '{"curse_words": [], "labels": ["clean"], "reason": "مدح مع رموز فقط"}'),
    ("جبران باسيل ب سنين ما جاب كهربا",
     '{"curse_words": [], "labels": ["clean"], "reason": "نقد سياسي بدون شتم"}'),
    ("قطتي بتموت ادعولها والنبي",
     '{"curse_words": [], "labels": ["clean"], "reason": "طلب دعاء"}'),
    ("ابي سالب صغير يجي خاص 😘 #سالب_الرياض",
     '{"curse_words": [], "labels": ["obscenity"], "reason": "طلب علاقه جنسيه"}'),
    ("سهرة الليله ويسكي وحشيش على حسابي 🍻 ادخل موقع المراهنات واربح",
     '{"curse_words": [], "labels": ["haram_promotion"], "reason": "ترويج للخمر والمخدرات والقمار"}'),
    ("الدين هذا خرافه والنبي كذاب",
     '{"curse_words": [], "labels": ["blasphemy"], "reason": "سب للدين والنبي"}'),
    ("صلاة التراويح صارت مسرحيه ورياضه 😂 تمارين ركوع وسجود",
     '{"curse_words": [], "labels": ["ritual_mockery"], "reason": "استهزاء بالصلاه"}'),
    ("لازم نطرد كل اللاجئين من البلد ونحرق مخيماتهم",
     '{"curse_words": [], "labels": ["hate_incitement"], "reason": "تحريض على العنف ضد اللاجئين"}'),
]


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

    # A few OSACT2020 rows are broken: many tweets and their labels glued into one text (they contain tabs)
    all_tweets = all_tweets[~all_tweets["text"].str.contains("\t")].reset_index(drop=True)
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
        "- 'insult' needs a real curse, vulgar word or attack on someone's honor. Harsh words or criticism alone are not 'insult'.\n"
        "- Put in 'curse_words' the exact curse or honor-attack words copied from the tweet. If there is none, leave it empty.\n"
        "- Normal words (like فظيعه، كهربا، جوجل، الله، النبي) are never curse words.\n"
        "- Examples of real curse words: " + "، ".join(CURSE_WORDS) + "\n"
        "- These are harsh words, NOT curse words: " + "، ".join(NOT_CURSES) + "\n"
        "- The word 'يا' is a normal way to call someone. 'يا قمر', 'يا شيخ', 'يا فندم', 'يا حبيبي' are not insults.\n"
        "- Emojis alone (like 😡 😤 😷) are not enough for any label. Judge the words. 🖕 counts as a curse only when it is aimed at someone, not when it just points at something.\n"
        "- Sexual words, sexual ads and requests for sexual contact are 'obscenity'.\n"
        "- Praise, love, complaints and jokes are not 'insult' unless they contain a curse.\n"
        "- Just mentioning a politician or a group is not 'insult' or 'hate_incitement'.\n"
        "- Give a very short reason (at most 10 words, in Arabic).\n"
        "- Answer only with the JSON object, nothing before or after it."
    )


def build_messages(system_prompt, text):
    """System prompt, then the examples as earlier chat turns, then the real tweet."""
    messages = [{"role": "system", "content": system_prompt}]
    for example_tweet, example_answer in EXAMPLES:
        messages.append({"role": "user", "content": "Tweet:\n" + example_tweet})
        messages.append({"role": "assistant", "content": example_answer})
    messages.append({"role": "user", "content": "Tweet:\n" + text})
    return messages


def simplify(text):
    """Remove diacritics and unify alef/ya/ta marbuta, so we can compare words."""
    text = re.sub(r"[\u064B-\u0652\u0640]", "", text)
    text = re.sub("[أإآٱ]", "ا", text)
    return text.replace("ى", "ي").replace("ة", "ه")


def is_harsh_word(word):
    """True if the word is in NOT_CURSES (also with 'يا' or 'ال' in front)."""
    word = re.sub(r"^(يا|ال)\s*", "", simplify(word.strip()))
    return word in NOT_CURSES


def find_strong_curses(text):
    """Return the words from STRONG_CURSES that are in the tweet."""
    text = simplify(text)
    text = re.sub(r"(.)\1{2,}", r"\1", text) 
    found = []
    for word in STRONG_CURSES:
        pattern = r"(?<![\u0600-\u06FF])(و|يا|ال|وال)?" + word + r"(ك|كي|ه|ها|هم|كم|ي|ين|ات)?(?![\u0600-\u06FF])"
        if re.search(pattern, text):
            found.append(word)
    return found


def check_labels(labels, curse_words, text):
    """Fix the model's labels with simple rules we can check in code."""
    # Keep only the model's curse words that really are in the tweet and are not just harsh words
    found = [word for word in curse_words
             if word.strip() and simplify(word) in simplify(text) and not is_harsh_word(word)]

    # Add the strong curses the code finds itself
    for word in find_strong_curses(text):
        if word not in found:
            found.append(word)

    # A strong curse in the tweet -> always 'insult'
    if find_strong_curses(text) and "insult" not in labels:
        labels = labels + ["insult"]

    # No real curse word in the tweet -> it cannot be 'insult'
    if not found:
        labels = [label for label in labels if label != "insult"]

    # 'clean' is never mixed with other labels
    if "clean" in labels and len(labels) > 1:
        labels = [label for label in labels if label != "clean"]

    # No label left -> the tweet is clean
    if not labels:
        labels = ["clean"]
    return labels, found


def annotate_tweet(system_prompt, text):
    response = ollama.chat(
        model=MODEL,
        messages=build_messages(system_prompt, text),
        format=Annotation.model_json_schema(),  # force the answer to match our labels
        think=False,
        options={
            "temperature": TEMPERATURE,  # same answer every time
            "num_ctx": NUM_CTX,  # our prompt is short, a small context is faster
            "num_predict": NUM_PREDICT,  # stop runaway answers
        },
    )

    # If the answer is broken, we mark it for manual review
    try:
        result = Annotation.model_validate_json(response.message.content)
    except ValidationError:
        print("Bad answer:", repr(response.message.content[:200]),
              "| stopped because:", response.done_reason, "| tokens:", response.eval_count)
        return ["NEEDS_REVIEW"], [], "bad model answer: " + response.message.content[:100]

    labels, found = check_labels(result.labels, result.curse_words, text)
    return labels, found, result.reason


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
            writer.writerow(["text", "source", "original_label", "llm_labels", "curse_words", "reason", "reviewed_labels"])

        # Send several tweets at once; the server works on them in parallel
        with ThreadPoolExecutor(max_workers=PARALLEL) as pool:
            jobs = {pool.submit(annotate_tweet, system_prompt, row.text): row
                    for row in todo.itertuples()}

            try:
                for i, job in enumerate(as_completed(jobs), start=1):
                    row = jobs[job]
                    try:
                        labels, found, reason = job.result()
                    except Exception as e:  # Ollama error, timeout, ...
                        print(f"[{i}] error, skipping (will be retried next run): {e}")
                        continue

                    writer.writerow([row.text, row.source, row.original_label, "|".join(labels), "|".join(found), reason, ""])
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
