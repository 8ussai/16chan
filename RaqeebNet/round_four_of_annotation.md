# Round Four of Annotation — Results and Decisions

## What we did
1. Added `NOT_CURSES` in code: harsh words like حمار, غبي, تافه and احا never count as curses.
2. Added `STRONG_CURSES` in code: tweets with words like كس, عرص and شرموط are always `insult`, even if the model misses them.
3. Added at least one example for every class to the prompt.
4. Counted sexual ads and requests for sexual contact as `obscenity`.
5. Counted 🖕 as a curse only when it is aimed at someone.
6. Dropped 6 broken OSACT2020 rows, which leaves 23,718 tweets.
7. Re-annotated with Qwen3:14b.

Outputs are in `*/output/round_four/`.

## Results
Tweets per class:

| Class | Round 2 | Round 3 | Round 4 |
|-------|--------:|--------:|--------:|
| clean | 7,635 | 19,095 | 17,289 |
| insult | 15,276 | 3,163 | 3,905 |
| hate_incitement | 2,123 | 1,519 | 3,226 |
| obscenity | 442 | 97 | 156 |
| haram_promotion | 357 | 274 | 115 |
| blasphemy | 104 | 33 | 31 |
| ritual_mockery | 105 | 53 | 52 |
| NEEDS_REVIEW | 0 | 0 | 1 |

Share of tweets labeled `insult`, compared with the human labels of the datasets:

| Group (tweets) | Round 3 | Round 4 |
|-------|--------:|--------:|
| OSACT2022 "vulgar" (150) | 66% | 77% |
| OSACT2022 offensive, not vulgar (3,426) | 18% | 25% |
| L-HSAB "abusive" (1,713) | 46% | 47% |
| L-HSAB "normal" (3,576) | 2% | 3% |
| OSACT2022 not offensive (6,581) | 2% | 6% |

85.3% of tweets got the same labels as in round three.

## What we found
- **Better:** `obscenity` came back (97 → 156), and the samples are real sexual content and sexual ads. More real vulgar tweets were caught, and `insult` false alarms stayed low.
- **`hate_incitement` doubled, with nonsense reasons.** 1,041 of them were labeled normal by humans. Examples:
  - "اتمنى انه يعدي هالترم بأسرع مايمكن" → "تحريض على العدوان"
  - "#بايع_الكليجا هطلع لك بكل برنامج" → "تحريض على العنف"
  - A tweet about someone's weight got "تحريض على العنف ضد اللاجئين", which copies the refugee example almost word for word.
  - Criticism of women ("قليلات الأدب") was also labeled hate.
- **`haram_promotion` is triggered by the word "حرام".** "حرام خليك عم تنبح", "ان رحت حرام لشتري", "ترا انا ابيع كليجا" (because of the hashtag), and "سحاقيات" (which should be `obscenity`) were all labeled `haram_promotion`.
- **`NOT_CURSES` cannot keep up.** The model keeps finding new harsh words that are not on the list (ارعن, تف, سارق, ذليل, 🔪, شفيك). It even quoted words from praise: "يا وحش يا جلاد يا قناص" in a tweet saying "راهنت عليك ولم اخسر ❤️". Only about half of a random `insult` sample had a real curse.
- **Conclusion:** after four rounds, changing the prompt only moves the mistakes from one class to another. A 14B model cannot hold this fine a line on its own, so the code has to decide what it can check reliably.

## Decisions
1. **`insult` uses an allow-list.** `insult` is kept only if the tweet contains a word from our curse lists:
   - `STRONG_CURSES` (كس، عرص، شرموط، ابن الكلب، خرا…): always `insult`, found by the code.
   - `MILD_CURSES` (كلب، خنزير، يلعن، طز، تفو، 🖕…): count only when the model quotes them, because "كلب" can be a real dog.
   - Any other word the model quotes is ignored.
   - Run on round four's answers, this keeps `insult` for 1,293 of 3,905 tweets: OSACT2022 "vulgar" 77% → 68%, OSACT2022 not offensive 6% → 1%, L-HSAB normal 3% → 0%. Most "vulgar" tweets it misses are sexual ads, which belong in `obscenity`.
2. **`hate_incitement` covers only religion, race and nationality.** Criticism of politicians, governments, parties, women, men or one person is not hate. The refugee example is replaced by a religion example and a nationality example, plus counter-examples for political criticism, criticism of girls, and a personal wish.
3. **The word "حرام" alone is not `haram_promotion`.** It needs actual promotion of alcohol, gambling, drugs or zina. Added a "حرام عليك" counter-example.
4. **Curse matching fixes:** it now handles "ياكلب" written without a space and Levantine endings like "يلعنو" and "طيزنا". Added a few missed spellings: شرميط, تشرمط, تكسم, فك يو.

## Next
Round five: `ROUND = "round_five"` is set in `config.py`, and a change of the model as will. 
