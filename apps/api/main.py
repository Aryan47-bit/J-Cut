"""Optional single-user loopback planner. Media never enters this service."""
import os
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, ConfigDict, Field
from starlette.middleware.trustedhost import TrustedHostMiddleware

app = FastAPI()
origins = ["http://localhost:5173", "http://127.0.0.1:5173"]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["POST", "GET"], allow_headers=["Content-Type"])
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])
used = 0


class Closed(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)


class Context(Closed):
    revision: int = Field(ge=0)
    prompt: str = Field(min_length=1, max_length=1500)
    start_seconds: float = Field(ge=0)
    end_seconds: float = Field(gt=0)
    playhead_seconds: float = Field(ge=0)
    consent: Literal[True]


class Step(Closed):
    action: Literal["split_at", "move_to", "rotate_to", "volume_db", "opacity_percent", "scale_to", "trim_start_by", "trim_end_by", "mute", "unmute"]
    value: float = Field(allow_inf_nan=False)


class Proposal(Closed):
    status: Literal["plan", "clarification", "unsupported"]
    summary: str = Field(min_length=1, max_length=600)
    steps: list[Step] = Field(max_length=20)


def configured():
    return bool(os.getenv("AI_PROVIDER") == "openai" and os.getenv("AI_API_KEY") and os.getenv("AI_MODEL"))


@app.get("/v1/health")
def health():
    return {"status": "ok"}


@app.get("/v1/capabilities")
def capabilities():
    return {"planner": configured(), "scope": "selected_clip", "provider": "OpenAI"}


@app.post("/v1/ai/plan")
async def propose(ctx: Context, request: Request):
    global used
    if request.headers.get("origin") not in origins:
        raise HTTPException(403, "Open the local editor to use the planner.")
    if not configured():
        raise HTTPException(503, "The optional provider is disabled.")
    if used >= int(os.getenv("AI_SESSION_REQUEST_LIMIT", "5")):
        raise HTTPException(429, "Session request budget reached.")
    used += 1
    try:
        async with AsyncOpenAI(api_key=os.environ["AI_API_KEY"], timeout=25, max_retries=0) as client:
            result = await client.responses.parse(
                model=os.environ["AI_MODEL"], store=False, max_output_tokens=1000,
                instructions=Path(__file__).with_name("planner-v1.txt").read_text(encoding="utf-8-sig"),
                input=ctx.model_dump_json(exclude={"consent"}), text_format=Proposal,
            )
        if result.output_parsed is None:
            raise HTTPException(422, "Provider declined or returned an incomplete plan.")
        return {"revision": ctx.revision, "proposal": result.output_parsed}
    except OpenAIError:
        raise HTTPException(502, "Provider request failed. Local commands remain available.") from None

