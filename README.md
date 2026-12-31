<p align="center">
  <img src="frontend/public/favicon.svg" width="160" alt="The 16chan logo, a four-leaf clover">
</p>

<h1 align="center">16chan (16تشان)</h1>

An anonymous discussion board in Arabic. There are no accounts and no names, and every post is checked by AI before it is published.

16chan is inspired by 2channel, 4chan and 8chan.

![The home page, with the seven topics](docs/screenshots/home-desktop.png)

## Screenshots

The posts and pictures here are examples.

**A topic.** Every thread shows how long it has left.

![The anime topic, with a list of threads and their countdowns](docs/screenshots/topic-desktop.png)

**A thread.** The pictures are on the left of the text, as its writer chose.

![A thread with four pictures, a reply button and a countdown](docs/screenshots/thread-desktop.png)

**On a phone.**

<p>
  <img src="docs/screenshots/home-phone.png" width="32%" alt="The home page on a phone">
  <img src="docs/screenshots/topic-phone.png" width="32%" alt="The anime topic on a phone">
  <img src="docs/screenshots/thread-phone.png" width="32%" alt="A thread on a phone">
</p>

## How it works

- **Topics.** There are seven: politics, sports, religion, series, movies, anime and relationships.
- **Anonymous.** Nobody signs up. The author of every post is shown as "مجهول" (anonymous).
- **Arabic only.** Letters from other alphabets are not accepted. Numbers, symbols and emoji are fine.
- **Threads disappear.** A thread is gone from the site 48 hours after its last reply.
- **Pictures.** A thread can have up to 7 pictures, and a reply can have one. The writer chooses their order and their place: above, below, right or left of the text. Extra data in the file, such as the location of a photo, is removed.
- **Computer, tablet and phone.** The site is made for all three, from right to left.

## Moderation

Two models, both trained for this project, check the posts:

| Model | Checks | How it was made |
|---|---|---|
| [RaqeebNet](RaqeebNet/README.md) | Text: insults, religious offense, obscenity and hate | MARBERTv2, fine-tuned on 23,690 Arabic tweets |
| [HayaNet](HayaNet/README.md) | Pictures: pornographic photos and drawings | A small CNN, trained from zero on 22,241 pictures |

If a model finds a problem, the post or picture is refused. If the models are not running, nothing can be published.

**The models make mistakes.** On its test set, HayaNet caught 91.4% of the pornographic pictures, and blocked 2% of the normal photos and 11% of the normal drawings. RaqeebNet is good at finding insults, but weak on the other three classes. Neither model can detect child abuse images. There is no human moderation yet, so the site is not ready for the public.

## How it is built

```
browser ──> frontend ──> backend ──> PostgreSQL
                            └──────> ai-service (RaqeebNet and HayaNet)
```

| Folder | What it is |
|---|---|
| `frontend/` | The website: React, TypeScript and Vite |
| `backend/` | The API: Go and PostgreSQL |
| `ai-service/` | Runs the two models: Python and FastAPI |
| `RaqeebNet/` | The data steps, training and reports of the text model |
| `HayaNet/` | The data steps, training and reports of the picture model |

To run or change the project, read [DEVELOPMENT.md](DEVELOPMENT.md).
