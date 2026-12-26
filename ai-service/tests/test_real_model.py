import pytest

from models.raqeebnet import DEFAULT_DIR, load_raqeebnet

pytestmark = pytest.mark.skipif(
    not (DEFAULT_DIR / "RaqeebNet-MARBERTv2" / "model.safetensors").exists(),
    reason="the trained model is not on this machine",
)

CLEAN = "اليوم الطقس جميل والمباراة كانت ممتعة جدا مع الاصدقاء. "
INSULT = "يا ابن الكلب يا شرموط"


@pytest.fixture(scope="module")
def raqeebnet():
    return load_raqeebnet()


def test_clean_text_passes(raqeebnet):
    assert raqeebnet.classify(CLEAN) == []


def test_insult_is_rejected(raqeebnet):
    assert "insult" in raqeebnet.classify(INSULT)


def test_long_clean_text_passes(raqeebnet):
    assert raqeebnet.classify(CLEAN * 35) == []


def test_insult_at_the_end_of_a_long_text_is_rejected(raqeebnet):
    text = CLEAN * 35 + INSULT
    assert len(raqeebnet.split(text)["input_ids"]) > 1
    assert "insult" in raqeebnet.classify(text)
