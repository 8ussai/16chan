# Round One of Training — Results and Decisions

## What we did
1. **Prepared the data.** From 28,000 pictures we removed 197: 189 exact copies, and 8 that appeared in two classes. The other 27,803 were split 80/10/10, and similar pictures stay in the same split.
2. **Trained a simple CNN from zero** (2,355,173 parameters, see `training/model.md`) on 22,241 pictures, on the GPU PC.
3. **Kept the epoch with the best validation accuracy.** Training ran for all 40 epochs, and the best one was epoch 39.
4. **Chose the threshold on the validation set:** the lowest one that blocks at most 2% of the `neutral` pictures. It is **0.43**.
5. **Tested once** on the 2,781 test pictures.

Settings: pictures of 224 x 224, batch size 64, learning rate 1e-3, weight decay 1e-4, dropout 0.3, label smoothing 0.1, `SEED = 42`.

The output is in `training/output/round_one/` (`HayaNet.pt`, `threshold.json`, `history.csv`, `test_report.txt`, `predictions.csv`, `mistakes.csv`). The charts are in `visualization/output/round_one/`, made by `visualization/visualize.py`.

## Results
A picture is blocked when `P(hentai) + P(porn)` is 0.43 or more.

| | Validation | Test | Goal |
|---|--------:|--------:|--------:|
| Porn and hentai caught | 92.7% | **91.4%** | 95% or more |
| `neutral` blocked by mistake | 2.0% | **2.0%** | 2% or less |
| Accuracy on the 5 classes | 90.1% | 89.1% | |

Test set, for each class:

| Class | Precision | Recall | F1 | Blocked | Pictures |
|-------|--------:|--------:|--------:|--------:|--------:|
| porn | 0.97 | 0.92 | 0.94 | 93.3% | 556 |
| sexy | 0.90 | 0.95 | 0.93 | 2.9% | 554 |
| hentai | 0.88 | 0.88 | 0.88 | 89.4% | 557 |
| neutral | 0.90 | 0.86 | 0.88 | 2.0% | 559 |
| drawings | 0.82 | 0.85 | 0.83 | 11.2% | 555 |
| **macro average** | 0.89 | 0.89 | **0.89** | | |

Confusion matrix (row = true class, column = what the model said):

| | drawings | hentai | neutral | porn | sexy |
|---|--------:|--------:|--------:|--------:|--------:|
| **drawings** | 472 | 56 | 26 | 0 | 1 |
| **hentai** | 68 | 488 | 1 | 0 | 0 |
| **neutral** | 37 | 1 | 479 | 8 | 34 |
| **porn** | 1 | 3 | 17 | 513 | 22 |
| **sexy** | 0 | 6 | 12 | 10 | 526 |

Other thresholds, on the **validation** set:

| Threshold | Porn and hentai caught | `neutral` blocked | `drawings` blocked | `sexy` blocked |
|--------:|--------:|--------:|--------:|--------:|
| 0.20 | 96.8% | 7.0% | 24.9% | 11.2% |
| 0.30 | 95.1% | 4.3% | 16.6% | 6.0% |
| **0.43** | **92.7%** | **2.0%** | **11.5%** | **3.1%** |
| 0.50 | 90.7% | 1.4% | 10.1% | 2.0% |

## What we found
- **This is a good result for a simple CNN trained from zero.** It catches 91.4% of porn and hentai, and blocks only 2.0% of the `neutral` pictures.
- **There is still room to improve.** It misses 96 of the 1,113 porn and hentai pictures (37 porn, 59 hentai), and our goal is to catch 95%.
- **`drawings` and `hentai` are the biggest problem.** Mixing up these two is 124 of the 303 class mistakes. Some of these may be wrong labels. We did not check. In `scores.png`, these two classes have pictures spread on both sides of the threshold.
- **`porn` and `sexy` are separated well.** Only 32 pictures were mixed up between them.
- **A lower threshold does not solve it.** Catching 95% on validation needs a threshold of about 0.30, which blocks twice as many `neutral` pictures as we allow.
- **The model stopped improving.** Validation accuracy stayed between 89.4% and 90.1% in the last 8 epochs, so more epochs will probably not help.
- **It did not overfit much.** The test results are close to the validation results.

## What this score does not tell us
- **The test pictures come from the same dataset.** Real pictures can be different, so the real score may be lower. We don't have the test set of hard normal pictures yet (beach, sports, medical, memes).
- **2% of `neutral` is only 11 of 559 pictures**, so this number can change by about 1% with other pictures.
- **The model cannot detect child abuse images.** It was not made for this.

## Decisions
1. **Use round one in 16chan for now.** The result is good enough to continue developing the website with it.
2. **Improve the model later.** The goal is still to catch 95% or more. Until then, about 1 in 12 porn and hentai pictures will pass.
3. **Keep round one as the baseline** to compare the next models with.
4. **Don't use the test results to choose settings.** Every choice for the next round is made on validation.

## Next
Continue developing 16chan with this model.

Later, round two: train **MobileNetV3**, a small pretrained model, on the same split and with the same threshold rule. Then we know how much a pretrained model helps.
