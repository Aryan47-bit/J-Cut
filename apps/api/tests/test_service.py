from fastapi.testclient import TestClient

from main import app

client = TestClient(app)
ctx = {"revision": 1, "prompt": "mute", "start_seconds": 0, "end_seconds": 1, "playhead_seconds": 0, "consent": True}
origin = {"origin": "http://localhost:5173"}


def test_offline(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "disabled")
    assert client.get("/v1/health").status_code == 200
    assert client.get("/v1/capabilities").json()["planner"] is False
    assert client.post("/v1/ai/plan", json=ctx, headers=origin).status_code == 503


def test_scope_and_consent():
    assert client.post("/v1/ai/plan", json=ctx).status_code == 403
    assert client.post("/v1/ai/plan", json={**ctx, "consent": False}, headers=origin).status_code == 422
    assert client.post("/v1/ai/plan", json={**ctx, "file": "asset"}, headers=origin).status_code == 422

