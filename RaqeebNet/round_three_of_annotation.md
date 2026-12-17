# Round Three of Annotation — Results and Decisions

## What we did
1. Made the model quote the curse words it found (`curse_words` field). In code, `insult` is removed if none of the quoted words are in the tweet.
2. Added a guide list of real curse words and example tweets to the prompt.
3. Merged `defamation` into `insult` (سبّ وشتم وقذف). There are now 7 classes.
4. Turned an empty label list into `clean`.
5. Re-annotated the same 23,724 tweets with Qwen3:14b.

Outputs are in `*/output/round_three/`.

### Problems while running
- **Most answers came back `NEEDS_REVIEW`.** The cause was `think=True`: Qwen3 spent the whole 300-token answer limit on its reasoning, so the JSON answer was empty or cut off. We turned thinking off.
- We also raised `NUM_CTX` from 2048 to 4096, sent the examples as earlier chat turns, and started logging why a bad answer stopped.

## Results
Tweets per class (for rounds 1–2, `defamation` is counted as `insult`):

| Class | Round 1 | Round 2 | Round 3 |
|-------|--------:|--------:|--------:|
| clean | 6,254 | 7,637 | 19,098 |
| insult | 16,174 | 15,277 | 3,165 |
| hate_incitement | 3,389 | 2,123 | 1,520 |
| haram_promotion | 370 | 357 | 274 |
| obscenity | 535 | 442 | 97 |
| ritual_mockery | 251 | 105 | 53 |
| blasphemy | 293 | 104 | 33 |
| NEEDS_REVIEW | 3 | 3 | 1 |

Share of tweets labeled `insult`, compared with the human labels of the datasets:

| Group | Round 2 | Round 3 |
|-------|--------:|--------:|
| L-HSAB "normal" | 68% | 2% |
| OSACT2022 not offensive | 59% | 2% |
| OSACT2022 "vulgar" | 85% | 66% |
| L-HSAB "abusive" | 96% | 46% |

## What we found
- **False alarms are almost gone,** but the model went too far: 80% of tweets are now `clean`, and real cases are missed.
- **Sexual content is mostly missed.** `obscenity` fell from 442 to 97. Sexual ads like "ابي سالب صغير… تعال خاص" were labeled `clean`. All the examples were about `insult` (most of them `clean`), so the model leaned to `clean` for every class.
- **Real vulgar words are missed:** "صباح التعريص", "خرية", "بعبوص".
- **The model still calls harsh words curses.** Its `curse_words` include حمار (136 times), غبي, تافه, حيوان, بهيمة and قذر. These words really are in the tweets, so the code check cannot catch them. Only about half of a random `insult` sample had a real curse.
- **🖕 is often not an insult.** In Gulf tweets it is often used to point at something ("صبحكم الله بالخير 🖕🏻", "الصورة🖕🏻"), and humans labeled these tweets normal.
- **6 broken rows in OSACT2020.** Each one holds dozens of tweets and their labels glued together (about 3,500 characters each, with tabs inside).

## Decisions
1. **A "not a curse" list in code** (`NOT_CURSES`: حمار، غبي، تافه، حيوان، بهيمه، قذر، حقير، احا…). These words are removed from `curse_words`, so they can never make a tweet `insult`.
2. **A strong-curse list in code** (`STRONG_CURSES`: كس، عرص، تعريص، شرموط، ابن الكلب، خرا…). If a tweet contains one, it is always `insult`, even if the model missed it. On round three's data this list matches 453 tweets, and only 2 of them were labeled normal by humans (both really contain خرا or تعريص).
3. **At least one example for every class** in the prompt (obscenity, haram_promotion, blasphemy, ritual_mockery, hate_incitement), so the model stops leaning to `clean`.
4. **Sexual ads and requests for sexual contact are `obscenity`.** Added to `CLASSES.md` and the prompt.
5. **🖕 is left to the model.** It counts as a curse only when it is aimed at someone. The code does not force it.
6. **Drop the 6 broken OSACT2020 rows** when loading the data.

## Next
Round four: `ROUND = "round_four"` is set in `config.py`.
