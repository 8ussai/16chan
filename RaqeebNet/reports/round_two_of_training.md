# Round Two of Training — Results and Decisions

## What we did
1. **Trained for 3 epochs instead of 4**, because round one stopped improving after epoch 2.
2. **Tried only thresholds from 0.2 to 0.7** (instead of 0.05 to 0.95), so a rare class can't get a very high threshold from a few validation tweets.
3. **Kept everything else the same as round one:** same data, same split (`SEED = 42`), 6,000 clean tweets in the train set, the same loss weights, batch size 32, learning rate 2e-5, max length 128.

The test set is exactly the same as in round one, so the results can be compared directly.

The output is in `training/output/round_two/` (`RaqeebNet-MARBERTv2/`, `thresholds.json`, `test.csv`, `test_report.txt`).

## Results
Thresholds:

| Class | Round 1 | Round 2 |
|-------|--------:|--------:|
| insult | 0.65 | 0.65 |
| religious_offense | 0.85 | 0.55 |
| obscenity | 0.90 | 0.70 |
| hate_incitement | 0.75 | 0.55 |
| clean | 0.40 | 0.30 |

Test set:

| Class | Precision | Recall | F1 | Round 1 F1 | Tweets |
|-------|--------:|--------:|--------:|--------:|--------:|
| clean | 0.97 | 0.98 | 0.98 | 0.98 | 2,180 |
| insult | 0.76 | 0.89 | 0.82 | 0.83 | 142 |
| hate_incitement | 0.47 | 0.75 | **0.57** | 0.43 | 36 |
| religious_offense | 0.29 | 0.50 | 0.36 | 0.35 | 8 |
| obscenity | 0.33 | 0.33 | 0.33 | 0.41 | 21 |
| **macro average** | 0.56 | 0.69 | **0.61** | 0.60 | |

## What we found
- **The lower thresholds make the model flag more.** Average recall went up (0.59 → 0.69) and average precision went down (0.65 → 0.56).
- **`hate_incitement` improved the most.** It now catches 27 of the 36 hate tweets, up from 16.
- **`obscenity` got worse.** It catches 7 of 21, but with 14 false alarms instead of 2. Its threshold hit the new 0.7 limit, so the best value is probably between round one (0.9) and round two (0.7).
- **`insult` and `clean` did not change.**
- **The small classes are still noisy.** With 8–36 test tweets, the changes between the rounds are only a few tweets each.

## Decisions
1. **Use round two in 16chan.** It is the same as round one on `insult` and `clean` and much better on `hate_incitement`.
2. **Use the weak classes (`hate_incitement`, `obscenity`, `religious_offense`) only to flag posts for a human moderator**, not to remove posts automatically.
3. **Stop training rounds for now.** More rounds with the same data will not fix the small classes. They need more labeled data.

## Next
Use the model in 16chan. Later, improve it with more data for the small classes (see "Ideas for improving the model" in `README.md`).
