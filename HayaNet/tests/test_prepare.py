"""The pictures here are random colors made by the tests, not pictures from the dataset."""

import numpy as np
import pytest
from PIL import Image

from config import CLASSES
from prepare import make_groups, open_picture, prepare, read_picture


def picture(seed, size=(400, 300)):
    """A soft picture with random colors. The same seed gives the same picture."""
    colors = np.random.default_rng(seed).integers(0, 256, (12, 12, 3), dtype=np.uint8)
    return Image.fromarray(colors).resize(size, Image.Resampling.BICUBIC)


@pytest.fixture
def data(tmp_path):
    """20 different pictures in each class."""
    for c, name in enumerate(CLASSES):
        (tmp_path / "data" / name).mkdir(parents=True)
        for n in range(20):
            picture(c * 100 + n).save(tmp_path / "data" / name / f"{name}_{n}.jpg")
    return tmp_path


def run(data):
    df, removed = prepare(str(data / "data"), str(data / "small"))
    return df, dict(zip(removed["file"], removed["reason"]))


def test_splits_each_class_80_10_10(data):
    df, removed = run(data)

    assert removed == {}
    assert df["file"].is_unique
    for name in CLASSES:
        assert df[df["class"] == name]["split"].value_counts().to_dict() == {"train": 16, "val": 2, "test": 2}


def test_gives_the_same_split_every_time(data):
    assert run(data)[0].equals(run(data)[0])


def test_small_copies_keep_the_shape(data):
    df, _ = run(data)
    for file in df["file"]:
        with Image.open(data / "small" / file) as image:
            assert image.size == (256, 192)


def test_removes_bad_pictures(data):
    folder = data / "data"
    whole = (folder / "porn" / "porn_1.jpg").read_bytes()
    (folder / "porn" / "text.jpg").write_text("this is not a picture")
    (folder / "porn" / "cut.jpg").write_bytes(whole[: len(whole) // 2])
    (folder / "porn" / "z_copy.jpg").write_bytes(whole)
    (folder / "drawings" / "both.jpg").write_bytes((folder / "hentai" / "hentai_3.jpg").read_bytes())
    picture(205).resize((200, 150)).save(folder / "sexy" / "smaller.jpg", quality=60)  # neutral_5

    df, removed = run(data)

    assert removed == {
        "porn/text.jpg": "broken: UnidentifiedImageError",
        "porn/cut.jpg": "broken: OSError",
        "porn/z_copy.jpg": "exact copy",
        "drawings/both.jpg": "same picture in two classes",
        "hentai/hentai_3.jpg": "same picture in two classes",
        "sexy/smaller.jpg": "similar picture in two classes",
        "neutral/neutral_5.jpg": "similar picture in two classes",
    }
    assert not set(df["file"]) & set(removed)
    saved = {path.relative_to(data / "small").as_posix() for path in (data / "small").rglob("*.jpg")}
    assert saved == set(df["file"])


def test_stops_when_it_cannot_save(data):
    source = data / "data" / "porn" / "porn_1.jpg"
    with pytest.raises(OSError):
        read_picture((str(source), str(data / "no_such_folder" / "porn_1.jpg")))


def test_similar_pictures_stay_in_the_same_split(data):
    for n in range(20):
        for copy in range(2):
            size = (300 - copy * 100, 225 - copy * 75)
            picture(200 + n).resize(size).save(data / "data" / "neutral" / f"copy_{n}_{copy}.jpg", quality=70)

    df, removed = run(data)
    neutral = df[df["class"] == "neutral"]

    assert removed == {}
    assert neutral["group"].value_counts().tolist() == [3] * 20
    assert (neutral.groupby("group")["split"].nunique() == 1).all()
    assert neutral["split"].value_counts().to_dict() == {"train": 48, "val": 6, "test": 6}


def test_groups_connect_through_other_pictures():
    groups = make_groups(5, [(0, 1), (3, 1)])
    assert groups[0] == groups[1] == groups[3]
    assert len(set(groups)) == 3


def test_transparent_parts_become_white(tmp_path):
    Image.new("RGBA", (10, 10), (255, 0, 0, 0)).save(tmp_path / "clear.png")
    assert open_picture(tmp_path / "clear.png").getpixel((5, 5)) == (255, 255, 255)
