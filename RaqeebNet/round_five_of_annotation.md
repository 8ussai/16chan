# Round Five of Annotation — Results and Decisions

## What we did
1. **`insult` uses an allow-list.** It is kept only if the tweet contains a word from our curse lists:
   - `STRONG_CURSES`: always `insult`, found by the code.
   - `MILD_CURSES`: count only when the model quotes them.
2. Limited `hate_incitement` to religion, race and nationality, with counter-examples.
3. Stopped counting the word "حرام" alone as `haram_promotion`.
4. Switched the model from `qwen3:14b` to `qwen3:30b-a3b`. It is bigger and only partly fits on the RTX 3080 (12 GB), so the rest runs from the PC's 24 GB of RAM.
5. Re-annotated the same 23,718 tweets.

Outputs are in `*/output/round_five/`.

## Results
Tweets per class:

| Class | Round 3 | Round 4 | Round 5 |
|-------|--------:|--------:|--------:|
| clean | 19,095 | 17,289 | 20,456 |
| insult | 3,163 | 3,905 | 1,310 |
| hate_incitement | 1,519 | 3,226 | 1,458 |
| obscenity | 97 | 156 | 531 |
| ritual_mockery | 53 | 52 | 148 |
| haram_promotion | 274 | 115 | 91 |
| blasphemy | 33 | 31 | 87 |
| NEEDS_REVIEW | 0 | 1 | 5 |

Share of tweets labeled `insult`, compared with the human labels of the datasets:

| Group (tweets) | Round 4 | Round 5 |
|-------|--------:|--------:|
| OSACT2022 "vulgar" (150) | 77% | 66% |
| L-HSAB "abusive" (1,713) | 47% | 20% |
| L-HSAB "normal" (3,576) | 3% | 0% |
| OSACT2020 not offensive (6,259) | 6% | 0% |
| OSACT2022 not offensive (6,581) | 6% | 1% |

78.5% of tweets got the same labels as in round four.

## What we found
- **`insult` is solved.** It almost never fires on tweets humans labeled normal, and the samples are real curses: كلب, كلاب, يلعن, طز and خنزير aimed at people, plus the strong curses. L-HSAB "abusive" fell to 20%, which is expected: most of those tweets are harsh talk without curses, and harsh talk is allowed.
- **`hate_incitement` halved, but about 80% of a sample is still wrong.** In 15 random tweets, only about 3 targeted a religion, race or nationality. The model ignores the rule, and its own reasons show it:
  - "تحريض على العنف ضد شخص"
  - "كراهية ضد فئة اجتماعية"
  - "استخدام لقب عرقي مهين" for "يا اسود المدرج", which is a football nickname
  - "#بايع_الكليجا غثيتونا 🔪" → "ضد جماعة"
- **`obscenity` (531):** about half are wrong. Emojis like 👅💦 set it off, and so do words like "رجلها" and "سواقك". Real sexual ads ("كلابي المطيعة… #شروطي") are caught.
- **`ritual_mockery` (148):** mostly wrong. It is triggered by the hashtag #صلاه_الجنازه_القادمه_انت, and by tweets like "الهندي والخروف" and "الافلام الهنديه".
- **`blasphemy` (87) and `haram_promotion` (91):** mostly insults that mention religious words, or the #بايع_الكليجا hashtag.
- **5 `NEEDS_REVIEW`:** the bigger model sometimes gets stuck repeating a word inside `curse_words` ("تف", "تف", "تف"…) until it hits the token limit.

## Decisions
1. **Add a `hate_target` field.** It must be `religion`, `race`, `nationality` or `none`, and the model fills it in before `labels`. The code removes `hate_incitement` when it is `none`. This uses the same idea that fixed `insult`: the model has to commit to an answer that code can check. It is saved in a new `hate_target` column. All examples now include it.
2. **Cap `curse_words` at 5 words** in the answer format, to stop the repeat loops.
3. **Keep `qwen3:30b-a3b`.**
4. **The small classes need a human review.** `obscenity`, `ritual_mockery`, `blasphemy` and `haram_promotion` together are only about 850 tweets. No model at this size labels them reliably, and they are the classes the model needs clean data for most.

## Next
Round six: `ROUND = "round_six"` is set in `config.py`.
