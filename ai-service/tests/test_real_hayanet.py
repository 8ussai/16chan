import io

import pytest
from fastapi.testclient import TestClient
from PIL import Image

from main import app
from models.hayanet import DEFAULT_DIR, load_hayanet

pytestmark = pytest.mark.skipif(
    not (DEFAULT_DIR / "HayaNet.pt").exists(),
    reason="the trained model is not on this machine",
)


@pytest.fixture(scope="module")
def hayanet():
    return load_hayanet()


@pytest.fixture
def client(hayanet):
    app.state.hayanet = hayanet
    return TestClient(app)


@pytest.fixture
def jpeg():
    file = io.BytesIO()
    Image.new("RGB", (1200, 800), "skyblue").save(file, "JPEG")
    return file.getvalue()


def test_clean_picture_passes(client, jpeg):
    response = client.post("/moderate-image", content=jpeg)

    assert response.status_code == 200
    assert response.json() == {"clean": True}


def test_picture_over_the_threshold_is_blocked(client, hayanet, jpeg, monkeypatch):
    # A lower threshold, so the tests don't need a bad picture.
    monkeypatch.setattr(hayanet, "threshold", 0)

    assert client.post("/moderate-image", content=jpeg).json() == {"clean": False}


def test_broken_pictures_are_refused(client, jpeg):
    for body in [b"", b"not a picture", jpeg[: len(jpeg) // 2]]:
        assert client.post("/moderate-image", content=body).status_code == 400
