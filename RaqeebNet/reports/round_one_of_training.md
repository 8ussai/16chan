# Round One of Training — Results and Decisions

## What we did
1. **Fine-tuned MARBERTv2** (`UBC-NLP/MARBERTv2`) on `merged_data.csv` with the 5 training classes: insult, religious_offense, obscenity, hate_incitement, clean.
2. **Split the data 80/10/10** with a stratified multi-label split: 18,950 train, 2,368 validation and 2,372 test.
3. **Kept 6,000 clean tweets in the train set**, which leaves 7,511 train tweets. Validation and test keep all their tweets.
4. **Weighted the loss** with `pos_weight = sqrt(negatives / positives)` for each class.
5. **Trained for 4 epochs** on the RTX 3080: batch size 32, learning rate 2e-5, max length 128, fp16, 10% warmup. The epoch with the best validation macro F1 was kept.
6. **Tuned a threshold for each class** on validation, trying values from 0.05 to 0.95, then tested once on the test set.

The output is in `training/output/round_one/` (`RaqeebNet-MARBERTv2/`, `thresholds.json`, `test.csv`, `test_report.txt`).

## Results
Training:

| Epoch | Train loss | Validation macro F1 |
|------:|--------:|--------:|
| 1 | 0.449 | 0.542 |
| 2 | 0.220 | **0.584** (kept) |
| 3 | 0.140 | 0.554 |
| 4 | 0.100 | 0.584 |

Thresholds: insult 0.65, religious_offense 0.85, obscenity 0.9, hate_incitement 0.75, clean 0.4.

Test set:

| Class | Precision | Recall | F1 | Tweets |
|-------|--------:|--------:|--------:|--------:|
| clean | 0.97 | 0.98 | 0.98 | 2,180 |
| insult | 0.78 | 0.87 | 0.83 | 142 |
| hate_incitement | 0.42 | 0.44 | 0.43 | 36 |
| obscenity | 0.75 | 0.29 | 0.41 | 21 |
| religious_offense | 0.33 | 0.38 | 0.35 | 8 |
| **macro average** | 0.65 | 0.59 | **0.60** | |

## What we found
- **`insult` works.** It finds 87% of the insults, and 78% of the tweets it flags are real insults.
- **`clean` is very good** (F1 0.98), so the model rarely flags normal tweets.
- **The model overfits after epoch 2.** The train loss keeps falling (0.45 → 0.10), but validation F1 stops going up.
- **The obscenity threshold is too high.** 0.9 was picked on only about 21 validation tweets, so the model flags just 29% of the obscene tweets.
- **The small classes are weak and noisy.** With 8, 21 and 36 test tweets, one or two tweets more or less right changes F1 by 0.1 or more.

## Decisions
1. **Train for 3 epochs instead of 4.**
2. **Only try thresholds from 0.2 to 0.7**, so a rare class can't get a very high threshold from a few validation tweets.
3. **Save each training round in its own folder**: `training/output/<TRAINING_ROUND>/` (set in `config.py`).

## Next
Run round two of training with the new settings and compare it with round one.
