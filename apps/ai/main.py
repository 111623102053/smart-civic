"""
SMART CIVIC AI service.

A self-contained FastAPI service that provides:
  • multilingual (English / Tamil) civic text classification
  • priority and resolution-time prediction
  • duplicate complaint detection
  • image classification (Pillow heuristics by default, optional HF/YOLO)
  • bilingual civic chatbot (rules by default, optional OpenAI-compatible LLM)
  • Whisper transcription hooks (optional faster-whisper)
  • geographic hotspot clustering (DBSCAN when scikit-learn is available)
  • narrative analytics generation

The lightweight default profile runs without GPU or model downloads.
Set AI_SERVICE_TOKEN to require the X-AI-Token header from the NestJS API.
"""

from __future__ import annotations

import logging
import os
from typing import Literal

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from services.chat import civic_chat
from services.image import classify_image_bytes
from services.text import (
    analyze_text,
    detect_duplicates,
    predict_priority,
    predict_resolution,
)
from services.transcribe import transcribe_audio
from services.hotspots import find_hotspots
from services.narrative import build_narrative

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("smartcivic.ai")

AI_TOKEN = os.getenv("AI_SERVICE_TOKEN", "smart-civic-ai-dev-token")

app = FastAPI(
    title="SMART CIVIC AI Service",
    version="1.0.0",
    description="Civic text/image classification, duplicate detection, chatbot, transcription and hotspot analytics.",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("CORS_ORIGINS", "*").split(","),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def require_token(x_ai_token: str | None = Header(default=None)):
    if AI_TOKEN and x_ai_token != AI_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid AI service token")


class AnalyzeRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=5, max_length=5000)
    language: Literal["en", "ta"] | str = "en"


class DuplicateCandidate(BaseModel):
    id: str
    text: str


class DuplicateRequest(BaseModel):
    text: str = Field(min_length=3)
    candidates: list[DuplicateCandidate] = Field(default_factory=list)


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=3000)
    language: str = "en"
    history: list[ChatMessage] = Field(default_factory=list)


class HotspotPoint(BaseModel):
    lat: float
    lng: float
    weight: float = 1.0


class HotspotRequest(BaseModel):
    points: list[HotspotPoint] = Field(default_factory=list)
    eps_km: float = 0.35
    min_samples: int = 2


class NarrativeRequest(BaseModel):
    stats: dict = Field(default_factory=dict)
    language: str = "en"


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "smart-civic-ai",
        "version": "1.0.0",
        "capabilities": [
            "text-classification",
            "priority-prediction",
            "resolution-prediction",
            "duplicate-detection",
            "image-classification",
            "chatbot",
            "hotspot-detection",
            "voice-transcription",
        ],
    }


@app.post("/analyze", dependencies=[Depends(require_token)])
def analyze(payload: AnalyzeRequest):
    result = analyze_text(payload.title, payload.description, payload.language)
    priority = predict_priority(payload.title, payload.description)
    resolution = predict_resolution(payload.title, payload.description, result["category"], priority)
    return {
        **result,
        "priority": priority["priority"],
        "priorityConfidence": priority["confidence"],
        "prioritySignals": priority["signals"],
        "resolutionHours": resolution["hours"],
        "resolutionConfidence": resolution["confidence"],
        "model": "smart-civic-tfidf-v1",
    }


@app.post("/classify-text", dependencies=[Depends(require_token)])
def classify_text(payload: AnalyzeRequest):
    return analyze_text(payload.title, payload.description, payload.language)


@app.post("/predict-priority", dependencies=[Depends(require_token)])
def priority(payload: AnalyzeRequest):
    return predict_priority(payload.title, payload.description)


@app.post("/predict-resolution", dependencies=[Depends(require_token)])
def resolution(payload: AnalyzeRequest):
    text_category = analyze_text(payload.title, payload.description, payload.language)
    pr = predict_priority(payload.title, payload.description)
    return predict_resolution(payload.title, payload.description, text_category["category"], pr)


@app.post("/detect-duplicate", dependencies=[Depends(require_token)])
def duplicates(payload: DuplicateRequest):
    matches = detect_duplicates(
        payload.text,
        [{"id": c.id, "text": c.text} for c in payload.candidates],
    )
    return {
        "duplicates": matches,
        "isDuplicate": any(m["score"] >= 0.72 for m in matches),
        "model": "smart-civic-tfidf-cosine",
    }


@app.post("/classify-image", dependencies=[Depends(require_token)])
async def classify_image(
    image: UploadFile = File(...),
    language: str = Form("en"),
):
    if not image.content_type or not image.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="A valid image file is required")
    data = await image.read()
    if len(data) > 12 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Image is larger than 12 MB")
    try:
        result = classify_image_bytes(data, image.filename or "upload.jpg", language)
    except Exception as exc:  # noqa: BLE001 - surfaced as a client error
        logger.exception("Image classification failed")
        raise HTTPException(status_code=422, detail=f"Could not analyse image: {exc}") from exc
    return result


@app.post("/chat", dependencies=[Depends(require_token)])
async def chat(payload: ChatRequest):
    history = [{"role": m.role, "content": m.content} for m in payload.history[-10:]]
    result = await civic_chat(payload.message, payload.language, history)
    return result


@app.post("/transcribe", dependencies=[Depends(require_token)])
async def transcribe(
    audio: UploadFile = File(...),
    language: str = Form("en"),
):
    data = await audio.read()
    if not data:
        raise HTTPException(status_code=400, detail="No audio data received")
    if len(data) > 30 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="Audio is larger than 30 MB")
    try:
        result = await transcribe_audio(
            data,
            language=language,
            filename=audio.filename or "voice.webm",
            content_type=audio.content_type or "audio/webm",
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    if not result.get("text"):
        raise HTTPException(status_code=422, detail="No speech could be recognised in the recording")
    return result


@app.post("/hotspots", dependencies=[Depends(require_token)])
def hotspots(payload: HotspotRequest):
    return {
        "hotspots": find_hotspots(
            [p.model_dump() for p in payload.points],
            eps_km=payload.eps_km,
            min_samples=payload.min_samples,
        )
    }


@app.post("/narrative", dependencies=[Depends(require_token)])
async def narrative(payload: NarrativeRequest):
    text = await build_narrative(payload.stats, payload.language)
    return {"narrative": text}


@app.get("/categories", dependencies=[Depends(require_token)])
def categories():
    """Category taxonomy used by the classifier; kept in sync with the database seed."""
    return {
        "categories": [
            {"code": "road-damage", "name": "Road damage & potholes", "nameTa": "சாலை சேதம் மற்றும் குழிகள்"},
            {"code": "water-leakage", "name": "Water leakage & supply", "nameTa": "நீர் கசிவு மற்றும் விநியோகம்"},
            {"code": "garbage", "name": "Garbage & waste", "nameTa": "குப்பை மற்றும் கழிவு"},
            {"code": "streetlight", "name": "Street lighting", "nameTa": "தெரு விளக்குகள்"},
            {"code": "drainage", "name": "Drainage & sewage", "nameTa": "வடிகால் மற்றும் சாக்கடை"},
            {"code": "park-maintenance", "name": "Parks & trees", "nameTa": "பூங்காக்கள் மற்றும் மரங்கள்"},
            {"code": "public-safety", "name": "Public safety hazard", "nameTa": "பொது பாதுகாப்பு ஆபத்து"},
            {"code": "other", "name": "Other civic issue", "nameTa": "மற்ற குடிமைப் பிரச்சினை"},
        ]
    }
