# Round Six of Annotation — Results and Decisions

## What we did
1. **Added a `hate_target` field** (`religion`, `race`, `nationality` or `none`). The model fills it in before `labels`, and the code removes `hate_incitement` when it is `none`. It is saved in a new `hate_target` column.
2. **Capped `curse_words` at 5 words**, to stop the model repeating a word until it hits the token limit.
3. Kept `qwen3:30b-a3b` and re-annotated the same 23,718 tweets.

Outputs are in `*/output/round_six/`.

## Results
Tweets per class:

| Class | Round 4 | Round 5 | Round 6 |
|-------|--------:|--------:|--------:|
| clean | 17,289 | 20,456 | 20,991 |
| insult | 3,905 | 1,310 | 1,329 |
| hate_incitement | 3,226 | 1,458 | 932 |
| obscenity | 156 | 531 | 493 |
| ritual_mockery | 52 | 148 | 117 |
| haram_promotion | 115 | 91 | 95 |
| blasphemy | 31 | 87 | 60 |
| NEEDS_REVIEW | 1 | 5 | 0 |

`hate_target` was set to something other than `none` for 941 tweets: 520 nationality, 347 religion and 74 race.

OSACT2022 gives a type for each of its hate tweets, so we can compare:

| OSACT2022 hate type (tweets) | Labeled `hate_incitement` | Should be |
|-------|--------:|-------|
| Race (288) | 42% | high |
| Religion (31) | 52% | high |
| Ideology (158) | 13% | low |
| Social class (82) | 6% | low |
| Gender (508) | 2% | low |

Share of tweets labeled `hate_incitement`, compared with the human labels:

| Group | Round 5 | Round 6 |
|-------|--------:|--------:|
| L-HSAB "hate" | 42% | 40% |
| OSACT2020 hate | 37% | 33% |
| OSACT2022 hate (all types) | 28% | 16% |
| L-HSAB "normal" | 5% | 4% |
| OSACT2022 not offensive | 2% | 1% |

`insult` did not change from round five. It is still almost never given to tweets humans labeled normal (0–1%).

## What we found
- **`hate_target` works.** Gender hate is almost never labeled `hate_incitement` now (2%), as decided. Race and religion hate are caught about half the time.
- **Hate precision went from about 20% to about 50%.** In 25 random hate tweets, about 12–13 were real attacks on a nationality, sect or religion. Examples:
  - "كلاب ال سعود…"
  - "انت سوري درزي او علوي اخرس"
  - "السوريين ليسو عرب"
- **The wrong hate labels** are mostly:
  - political criticism: "السعودية بالافعى الكبرى", "عصابة… اسمها حكومة"
  - complaints about discrimination: "ممنوع علينا نتوظف بسبب طائفتنا"
  - someone accusing another person of racism: "يا عنصريه يا مريضه"
- **The 5-word cap fixed the repeat loops:** 0 `NEEDS_REVIEW`.
- **The small classes did not change much.** They are still about 40–50% right (see round five).

## Where the data stands

| Class | Tweets | Quality |
|-------|-------:|---------|
| clean and insult | 22,320 | good |
| hate_incitement | 932 | about 50% right |
| obscenity, ritual_mockery, blasphemy, haram_promotion | 765 | about 40–50% right |

## Decisions
1. **Stop tuning the prompt.** Each round takes about 7 hours and now gains little. `insult` is solved, and `hate_target` was the last rule code can check.
2. **Review the remaining 1,700 tweets** (`hate_incitement` and the four small classes) instead of running more rounds. The answers go in the `reviewed_labels` column.

## Next
Choose how to review the 1,700 tweets: by hand with a review script