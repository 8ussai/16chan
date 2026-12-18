# The Model — MARBERTv2

RaqeebNet fine-tunes **MARBERTv2** (`UBC-NLP/MARBERTv2`), a BERT model for Arabic made by the University of British Columbia (UBC NLP).

## Why MARBERTv2
- **It was pre-trained on Arabic tweets.** MARBERT learned from about 1 billion Arabic tweets, so it knows how people write on Twitter: short posts, slang, spelling mistakes, hashtags and emojis. MARBERTv2 is the same model trained further on more data, with longer inputs.
- **It knows the dialects.** Our data has Levantine (L-HSAB), Gulf and Egyptian (OSACT) tweets. Many Arabic models were trained mostly on Modern Standard Arabic (news, Wikipedia) and do worse on dialects.
- **It does well on offensive and hate speech.** In the MARBERT paper, MARBERT models gave some of the best results on Arabic social media tasks, including offensive and hate speech detection.
- **It fits our GPU.** It is a BERT-base model (about 160M parameters), so it fine-tunes on the RTX 3080 (12 GB) in a short time.
- **It is free and easy to use.** It is on Hugging Face and loads with `transformers` in one line.

## How we use it
MARBERTv2 reads the tweet, and a new classification layer on top gives one yes/no output for each of the 5 training classes (multi-label). The whole model is fine-tuned on our labeled tweets. See `train.py` and `test.py`.

The trained model is called **RaqeebNet-MARBERTv2** and is saved in `training/output/<TRAINING_ROUND>/RaqeebNet-MARBERTv2/`.
