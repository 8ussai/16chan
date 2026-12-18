# Final Round of Annotation — Results and Decisions

## What we did
1. **Stopped re-running the LLM.** The final round starts from the round six labels.
2. **Picked the tweets to review:** every tweet with `hate_incitement`, `obscenity`, `ritual_mockery`, `blasphemy` or `haram_promotion`. That is 1,614 tweets.
3. **Wrote a review program** (`annotation/review.cpp`). It shows each tweet with the LLM labels, reason, hate target and curse words, and saves the answer in `reviewed_labels`. Windows terminals can't show Arabic right to left, so it also writes the tweet to an HTML page that refreshes every second.
4. **Reviewed the 1,614 tweets** against the rules in `CLASSES.md`. The answers are in `reviewed_labels`.
5. Set `ROUND = "final"` in `config.py`.

The output is in `annotation/output/final/annotations.csv`. Every other column is the same as in round six.

## Results
The 1,614 reviewed tweets:

| Class | Round 6 LLM | Reviewed |
|-------|--------:|--------:|
| clean | 0 | 834 |
| hate_incitement | 932 | 362 |
| insult | 216 | 311 |
| obscenity | 493 | 212 |
| ritual_mockery | 117 | 56 |
| haram_promotion | 95 | 16 |
| blasphemy | 60 | 4 |

The whole dataset (`reviewed_labels` when filled, otherwise `llm_labels`):

| Class | Round 6 | Final |
|-------|--------:|--------:|
| clean | 20,991 | 21,825 |
| insult | 1,329 | 1,424 |
| hate_incitement | 932 | 362 |
| obscenity | 493 | 212 |
| ritual_mockery | 117 | 56 |
| haram_promotion | 95 | 16 |
| blasphemy | 60 | 4 |

### After preprocessing
Ran `preprocessing/preprocess.py` and `visualization/visualize.py` on the final labels. Preprocessing removed 28 tweets that were duplicates after cleaning, which leaves 23,690 tweets in `preprocessing/output/final/ready_data.csv`. All 1,614 reviewed labels are kept.

| Class | Tweets |
|-------|--------:|
| clean | 21,799 |
| insult | 1,422 |
| hate_incitement | 362 |
| obscenity | 212 |
| ritual_mockery | 56 |
| haram_promotion | 16 |
| blasphemy | 4 |

From the charts in `visualization/output/final/`:
- 23,510 tweets have 1 label, 179 have 2 and 1 has 3.
- `clean` never appears with another class.
- The most common pairs are `insult` with `hate_incitement` (102) and `insult` with `obscenity` (71).
- Most tweets are 5–25 words long.

## What we found
- **About half of the reviewed tweets were false alarms** (834 of 1,614 are clean). This matches the 40–50% precision seen in round six.
- **`hate_incitement` dropped from 932 to 362.** Most of the removed ones were political criticism or complaints, not attacks on a religion, race or nationality.
- **`insult` went up by 95.** The review added it where a tweet had a curse word next to the other label.
- **`blasphemy` (4) and `haram_promotion` (16) are now very small.** There are too few to train a model to find them well.
- **Some calls were hard:**
  - "اقتلـو جميع البنات" was marked clean, because hate only covers religion, race and nationality.
  - تف / تفو was not counted as a curse word.
  - Group slurs like "جربان" and "مرتد" were counted as hate.

## Decisions
1. **Use `annotation/output/final/annotations.csv` as the final labels.** `reviewed_labels` wins over `llm_labels` when it is filled.
2. **Train on `preprocessing/output/final/ready_data.csv`** (23,690 tweets).
3. **Read a random sample of the reviewed tweets** before training, to check the answers.

## Next
Build the model. Plan for the very small classes (`blasphemy`, `haram_promotion`) and for `clean` being 92% of the data, for example by merging classes or using class weights.
