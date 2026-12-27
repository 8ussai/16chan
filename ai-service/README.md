# ai-service

Serves the AI models to the Go backend. Each model has its own file in `models/` and its own URL.

| URL | Model | Answer |
|-----|-------|--------|
| `GET /health` | | `{"status": "ok"}` |
| `POST /moderate` | RaqeebNet | `{"results": [{"clean": false, "labels": ["insult"]}]}` |
| `POST /moderate-image` | HayaNet | `{"clean": true}`, or 400 for a broken picture. The body is the JPEG itself |

Run these from `ai-service/`:

```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt

uvicorn main:app --port 8000
pytest
```

RaqeebNet is read from `RaqeebNet/training/output/round_two/`, and HayaNet from `HayaNet/training/output/round_one/`. To use another round, set `RAQEEBNET_DIR` or `HAYANET_DIR` to its folder.
