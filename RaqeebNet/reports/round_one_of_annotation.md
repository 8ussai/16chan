# Round One of Annotation — Results and Decisions

## What we did
1. Annotated 23,724 tweets (OSACT2020, OSACT2022, L-HSAB) with Qwen3:14b via Ollama.
2. Preprocessed them with PyArabic (`preprocessing/preprocess.py`) → 23,696 tweets.
3. Visualized the classes (`visualization/visualize.py`).

Outputs are in `*/output/round_one/`.

## Results
Tweets per class (LLM labels):

| Class | Tweets |
|-------|-------:|
| insult | 15,299 |
| clean | 6,244 |
| defamation | 4,213 |
| hate_incitement | 3,388 |
| obscenity | 535 |
| haram_promotion | 369 |
| blasphemy | 293 |
| ritual_mockery | 251 |

The data is very imbalanced: `insult` is on about 65% of the tweets.

## What we found
We read 100 random `insult` tweets. Only about 35–40 were real insults.
The model gave `insult` to tweets that:
- Use "يا" in a normal or kind way: "يا قمر", "يا فندم", "يا شيخ".
- Only have angry emojis: 😡 😤 😷.
- Are praise or love: "انك فحل يا كوري", "يا واحشني".
- Only mention a politician: "زين العمر لهذا احب جبران باسيل".
- Are normal complaints: "ياربي انا كيف حعدي من دي الماده".

Some were harsh talk without curses, and we do not want the model to flag those.

## Decisions
1. **`insult` means curses and vulgar words only.** Harsh words, criticism or scolding without curses are allowed.
   - Insult: كس، شرموط، كلب، ابن الكلب، ولاد الحرام، طز.
   - Not insult: يا غبي، يا جبان، يا تافه، يا حمار، يا بهايم، اسكت.
2. **Updated `CLASSES.md`** with the new `insult` definition.
3. **Added rules to the annotation prompt** (`annotation/annotate.py`):
   - `insult` needs a real curse or vulgar word.
   - "يا" alone is not an insult.
   - Emojis alone are not enough for any label.
   - Praise, love, complaints and jokes are not `insult` unless they contain a curse.
   - Just mentioning a politician or a group is not `insult` or `hate_incitement`.
4. **We will not change labels just to balance the data.** In training we will handle imbalance with class weights, and measure with macro-F1.
