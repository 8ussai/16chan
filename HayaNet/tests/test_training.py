"""The pictures here are plain colors made by the tests, not pictures from the dataset."""

import json

import numpy as np
import pandas as pd
import pytest
import torch
from PIL import Image

import model as model_file
import test as test_file
import train as train_file
import visualize as visualize_file
from config import CLASSES
from model import HayaNet, blocked_score, make_square, make_transform
from train import choose_threshold

COLORS = ["red", "green", "blue", "white", "black"]


def test_model_gives_one_number_for_each_class():
    model = HayaNet().eval()
    assert model(torch.zeros(2, 3, 224, 224)).shape == (2, 5)
    assert sum(p.numel() for p in model.parameters()) == 2_355_173


def test_model_can_memorize_a_few_pictures():
    torch.manual_seed(0)
    pictures, labels = torch.randn(20, 3, 32, 32), torch.arange(20) % 5
    model = HayaNet()
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3)
    for _ in range(40):
        optimizer.zero_grad()
        torch.nn.functional.cross_entropy(model(pictures), labels).backward()
        optimizer.step()
    assert (model.eval()(pictures).argmax(dim=1) == labels).all()


def test_square_picture_is_not_cut():
    square = make_square(Image.new("RGB", (256, 128), "white"))
    assert square.size == (224, 224)
    assert square.getpixel((112, 5)) == (0, 0, 0)
    assert square.getpixel((2, 112)) == square.getpixel((221, 112)) == (255, 255, 255)


def test_only_training_pictures_change():
    noise = np.random.default_rng(0).integers(0, 256, (200, 200, 3), dtype=np.uint8)
    picture = Image.fromarray(noise)
    same, change = make_transform(training=False), make_transform(training=True)
    assert torch.equal(same(picture), same(picture))
    assert not torch.equal(change(picture), change(picture))
    assert same(picture).shape == change(picture).shape == (3, 224, 224)


def test_score_is_hentai_plus_porn():
    probs = np.array([[0.1, 0.2, 0.3, 0.35, 0.05]])
    assert blocked_score(probs)[0] == pytest.approx(0.55)


def test_threshold_blocks_at_most_2_percent_of_neutral():
    neutral, porn = CLASSES.index("neutral"), CLASSES.index("porn")
    scores = np.array([0.1] * 97 + [0.305, 0.605, 0.805] + [0.9] * 100)
    labels = np.array([neutral] * 100 + [porn] * 100)
    assert choose_threshold(scores, labels) == 0.31  # blocks only 0.605 and 0.805

    with pytest.raises(ValueError):
        choose_threshold(np.ones(10), np.array([neutral] * 10))


def test_report_and_mistakes():
    results = pd.DataFrame(
        [("a", "porn", "porn", 0.9), ("b", "porn", "sexy", 0.4), ("c", "neutral", "neutral", 0.1),
         ("d", "neutral", "porn", 0.8), ("e", "sexy", "sexy", 0.2), ("f", "drawings", "drawings", 0.0),
         ("g", "hentai", "drawings", 0.05), ("h", "hentai", "hentai", 1.0)],
        columns=["file", "class", "predicted", "score"])
    results["blocked"] = results["score"] >= 0.5

    report = test_file.make_report(results, 0.5)
    assert "Porn and hentai caught: 50.0%" in report
    assert "neutral     50.0%" in report
    assert test_file.find_mistakes(results)["file"].tolist() == ["g", "d", "b"]


def test_train_test_and_charts(tmp_path, monkeypatch):
    """The whole thing, with small pictures: each class has its own color."""
    rows = []
    for name, color in zip(CLASSES, COLORS):
        (tmp_path / name).mkdir()
        for n in range(20):
            Image.new("RGB", (40, 30), color).save(tmp_path / name / f"{n}.jpg")
            split = "train" if n < 12 else "val" if n < 16 else "test"
            rows.append({"file": f"{name}/{n}.jpg", "class": name, "split": split})
    pd.DataFrame(rows).to_csv(tmp_path / "split.csv", index=False)

    out = tmp_path / "out"
    settings = {
        "IMAGES_DIR": str(tmp_path), "SPLIT_FILE": str(tmp_path / "split.csv"), "TRAINING_OUTPUT_DIR": str(out),
        "MODEL_FILE": str(out / "m.pt"), "THRESHOLD_FILE": str(out / "t.json"), "HISTORY_FILE": str(out / "h.csv"),
        "TEST_REPORT_FILE": str(out / "r.txt"), "MISTAKES_FILE": str(out / "mistakes.csv"),
        "PREDICTIONS_FILE": str(out / "predictions.csv"), "CHARTS_DIR": str(out / "charts"),
        "IMAGE_SIZE": 32, "BATCH_SIZE": 10, "LOADER_WORKERS": 0, "EPOCHS": 15, "PATIENCE": 15,
    }
    for file in (model_file, train_file, test_file, visualize_file):
        for name, value in settings.items():
            if hasattr(file, name):
                monkeypatch.setattr(file, name, value)

    train_file.main()
    test_file.main()
    visualize_file.main()

    assert 0 < json.loads((out / "t.json").read_text())["threshold"] < 1
    assert pd.read_csv(out / "h.csv")["val_accuracy"].max() == 1
    assert "Porn and hentai caught: 100.0%" in (out / "r.txt").read_text()
    assert len(pd.read_csv(out / "mistakes.csv")) == 0
    assert len(pd.read_csv(out / "predictions.csv")) == 20
    assert {path.name for path in (out / "charts").iterdir()} == {
        "split_counts.png", "history.png", "confusion_matrix.png", "blocked_by_class.png", "scores.png"}
