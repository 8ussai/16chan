# The Model — a simple CNN

HayaNet is a small convolutional neural network (CNN), trained from zero on our pictures. It does not start from a pretrained model.

## Why a simple CNN
- **It is easy to understand.** It is the same block five times, and every line of it is in `model.py`.
- **It is small.** It has 2,355,173 parameters, and the file is about 9 MB.
- **It is a baseline.** We need its score to know how much a pretrained model really helps.

The weak side: a pretrained model has already learned from millions of pictures, and ours sees only 22,241. We expect it to be less accurate.

## How it works

```
picture 3 x 224 x 224
  block 1:   32 filters   -> 112 x 112
  block 2:   64 filters   ->  56 x 56
  block 3:  128 filters   ->  28 x 28
  block 4:  256 filters   ->  14 x 14
  block 5:  256 filters   ->   7 x 7
  average of each filter  -> 256 numbers
  dropout 0.3
  linear                  -> 5 classes
```

Each block does this twice: convolution (looks for patterns), batch norm (keeps the numbers stable), ReLU. Then max pooling makes the picture half the size. The first blocks find edges and colors, and the last ones find bigger shapes.

## Why 5 classes, when we want a yes or no
The decision is `score = P(porn) + P(hentai)`, and a picture is blocked when the score reaches the threshold. With 5 classes we can see which class causes the mistakes. We can also block `sexy` later by changing `BLOCKED_CLASSES` in `config.py`. That needs a new threshold, but not a new model.

## How we train it
- **The whole picture is used**, with black sides if it is not square. Cutting it could remove the important part.
- **Every picture changes a little each time**: flip, small crop, brightness and colors. The model can't memorize the pictures, and can't use skin color alone.
- **Label smoothing 0.1**, because some labels in the dataset are wrong.
- **We keep the epoch with the best validation accuracy**, and stop after 7 epochs with no improvement. Accuracy is fair here because the classes are the same size.

## How we choose the threshold
On the validation set, we take the lowest threshold that blocks at most 2% of the `neutral` pictures. The test set is never used to choose anything.
