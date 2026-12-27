import pytest
from fastapi.testclient import TestClient

from main import app


class FakeRaqeebNet:
    def classify(self, text):
        return ["insult"] if "سيء" in text else []


class FakeHayaNet:
    def classify(self, picture):
        data = picture.read()
        if data == b"broken":
            raise OSError
        blocked = data == b"bad"
        return (0.9 if blocked else 0.1), blocked


@pytest.fixture
def client():
    # Without "with", TestClient does not load the real models.
    app.state.raqeebnet = FakeRaqeebNet()
    app.state.hayanet = FakeHayaNet()
    return TestClient(app)


def test_health(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_moderate_answers_each_text_in_order(client):
    response = client.post("/moderate", json={"texts": ["نص جيد", "نص سيء"]})

    assert response.status_code == 200
    assert response.json() == {
        "results": [
            {"clean": True, "labels": []},
            {"clean": False, "labels": ["insult"]},
        ]
    }


@pytest.mark.parametrize("body", [{}, {"texts": "نص"}, {"texts": [1]}, {"texts": None}])
def test_moderate_refuses_a_wrong_body(client, body):
    assert client.post("/moderate", json=body).status_code == 422


@pytest.mark.parametrize("body, clean", [(b"good", True), (b"bad", False)])
def test_moderate_image(client, body, clean):
    response = client.post("/moderate-image", content=body, headers={"Content-Type": "image/jpeg"})

    assert response.status_code == 200
    assert response.json() == {"clean": clean}


def test_moderate_image_refuses_a_broken_picture(client):
    assert client.post("/moderate-image", content=b"broken").status_code == 400
