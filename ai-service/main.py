import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from pydantic import BaseModel

from models import hayanet, raqeebnet


@asynccontextmanager
async def lifespan(app):
    app.state.raqeebnet = raqeebnet.load_raqeebnet(os.getenv("RAQEEBNET_DIR", raqeebnet.DEFAULT_DIR))
    app.state.hayanet = hayanet.load_hayanet(os.getenv("HAYANET_DIR", hayanet.DEFAULT_DIR))
    yield


app = FastAPI(lifespan=lifespan)


class ModerateRequest(BaseModel):
    texts: list[str]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/moderate")
def moderate(request: ModerateRequest):
    results = []
    for text in request.texts:
        labels = app.state.raqeebnet.classify(text)
        results.append({"clean": not labels, "labels": labels})
    return {"results": results}
