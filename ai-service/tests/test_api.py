import pytest
from fastapi.testclient import TestClient

from main import app


class FakeRaqeebNet:
    def classify(self, text):
        return ["insult"] if "سيء" in text else []


@pytest.fixture
def client():
    # Without "with", TestClient does not load the real model.
    app.state.raqeebnet = FakeRaqeebNet()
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
