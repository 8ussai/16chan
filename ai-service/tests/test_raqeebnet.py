from types import SimpleNamespace

import pytest
import torch
from transformers import BertTokenizer

from models.raqeebnet import MAX_TOKENS, RaqeebNet, clean_text

LABELS = {0: "insult", 1: "obscenity", 2: "clean"}
THRESHOLDS = {"insult": 0.6, "obscenity": 0.7, "clean": 0.3}

# Without w111, w222...: clean_text removes letters repeated 3 times.
MANY_WORDS = [f"w{i}" for i in range(500) if i % 111 != 0]
WORDS = ["[PAD]", "[UNK]", "[CLS]", "[SEP]", "[MASK]", "جيد", "سيء"] + MANY_WORDS
BAD = WORDS.index("سيء")


class FakeModel:
    """Gives the insult class a high score only for chunks with the bad word."""

    config = SimpleNamespace(id2label=LABELS)

    def __call__(self, input_ids, **kwargs):
        is_bad = (input_ids == BAD).any(dim=1).float()
        insult = is_bad * 10 - 5
        obscenity = torch.full_like(insult, -5)
        clean = torch.full_like(insult, 5)
        return SimpleNamespace(logits=torch.stack([insult, obscenity, clean], dim=1))


class FixedModel:
    """Always answers with the same probabilities."""

    config = SimpleNamespace(id2label=LABELS)

    def __init__(self, probs):
        self.logits = torch.logit(torch.tensor([probs]))

    def __call__(self, **kwargs):
        return SimpleNamespace(logits=self.logits)


@pytest.fixture
def tokenizer():
    return BertTokenizer(vocab={word: i for i, word in enumerate(WORDS)})


@pytest.mark.parametrize(
    "probs, expected",
    [
        ([0.59, 0.69, 0.9], []),
        ([0.61, 0.10, 0.9], ["insult"]),
        ([0.10, 0.71, 0.1], ["obscenity"]),
        ([0.90, 0.90, 0.1], ["insult", "obscenity"]),
        ([0.10, 0.10, 0.1], []),
    ],
)
def test_thresholds(tokenizer, probs, expected):
    raqeebnet = RaqeebNet(tokenizer, FixedModel(probs), THRESHOLDS)
    assert raqeebnet.classify("جيد") == expected


def test_chunks_cover_the_whole_text(tokenizer):
    raqeebnet = RaqeebNet(tokenizer, FakeModel(), THRESHOLDS)

    ids = raqeebnet.split(" ".join(MANY_WORDS))["input_ids"]

    assert len(ids) > 1
    assert ids.shape[1] <= MAX_TOKENS
    found = set(tokenizer.convert_ids_to_tokens(ids.flatten().tolist()))
    assert found.issuperset(MANY_WORDS)


@pytest.mark.parametrize("position", [0, 125, 126, 127, 250, 399])
def test_one_bad_word_rejects_a_long_text(tokenizer, position):
    raqeebnet = RaqeebNet(tokenizer, FakeModel(), THRESHOLDS)
    words = ["جيد"] * 400
    assert raqeebnet.classify(" ".join(words)) == []

    words[position] = "سيء"
    assert raqeebnet.classify(" ".join(words)) == ["insult"]


@pytest.mark.parametrize(
    "text, expected",
    [
        ("أهلًا وسهلًا", "اهلا وسهلا"),
        ("مدرسة على إسلام", "مدرسه علي اسلام"),
        ("رااااائع", "رائع"),
        ("جمـــيل", "جميل"),
        ("انظر https://example.com الآن", "انظر URL الان"),
        ("شكرا @ahmad", "شكرا USER"),
        ("  سطر\n\nآخر  ", "سطر اخر"),
    ],
)
def test_clean_text_did_not_change(text, expected):
    assert clean_text(text) == expected
