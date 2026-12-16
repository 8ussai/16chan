# Round Two of Annotation — Results and Decisions

## What we did
1. Narrowed `insult` to curses and vulgar words only (see `round_one_of_annotation.md`).
2. Added rules to the annotation prompt for "يا", emojis, praise and complaints, and mentions of politicians.
3. Re-annotated the same 23,724 tweets with Qwen3:14b, then preprocessed and visualized them.

Outputs are in `*/output/round_two/`.

## Results
Tweets per class (LLM labels):

| Class | Round 1 | Round 2 | Change |
|-------|--------:|--------:|-------:|
| insult | 15,316 | 14,704 | −4% |
| clean | 6,254 | 7,637 | +22% |
| defamation | 4,213 | 3,207 | −24% |
| hate_incitement | 3,389 | 2,123 | −37% |
| obscenity | 535 | 442 | −17% |
| haram_promotion | 370 | 357 | −4% |
| blasphemy | 293 | 104 | −65% |
| ritual_mockery | 251 | 105 | −58% |
| no label | 3 | 36 | |

- 73.9% of tweets got exactly the same labels as in round one.
- 1,592 tweets lost `insult` (1,258 became `clean`), but 980 others gained it.

## What we found
- **`insult` barely changed.** In 40 random `insult` tweets, only about 10 had a real curse.
- **The model invented curse words** to follow the new rule. Its reasons called normal words curses:
  - "الكلمة 'فظيعة' تُعتبر لفظًا نابيًا"
  - "لفظ نابي (كهربا)"
  - "لفظ نابي (النبى)" on "قطتى بيموت ادعولة والنبى"
  - "'الله' تُستخدم بأسلوب غير لائق" on "والله😠"
- **L-HSAB "normal" tweets got worse.** 59% of them were tagged `insult`, up from 45%.
- **Good:** `blasphemy` and `ritual_mockery` dropped by about 60%. Most of these were false positives in round one.
- **Bug:** 36 tweets got an empty label list, all of them neutral news or politics.

## Decisions
1. **The model must quote the curse.** The answer has a `curse_words` field before `labels`. In code, `insult` is removed if none of the quoted words appear in the tweet.
2. **Added a guide list of real curse words and example tweets** to the prompt. The examples are based on round two's mistakes.
3. **An empty label list becomes `clean`.**
4. **Merged `defamation` into `insult`** (سبّ وشتم وقذف). They overlapped a lot: 3,355 of 4,213 `defamation` tweets in round one were also `insult`. Honor-attack words (عاهره، ديوث، ابن زنا) count as curse words. There are now 7 classes.
5. **Kept `qwen3:14b`.** It is the largest model that fits fully in the RTX 3080's 12 GB, and changing only the prompt keeps the comparison clear. `gemma3:12b` can be tested later on a small sample.

## Next
Round three: `ROUND = "round_three"` is set in `config.py`. Re-run the annotation and compare with round two.
