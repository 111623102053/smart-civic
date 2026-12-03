"""Voice transcription hooks.

Default profile: browser SpeechRecognition already produces a transcript on the
client, which is stored directly. For server-side audio transcription this
module supports:

  • faster-whisper (local, CPU/GPU) when installed
  • an OpenAI-compatible /audio/transcriptions endpoint when OPENAI_API_KEY is set

If neither is available, a clear 503 is raised so the client can fall back to
typing or the browser speech API.
"""

from __future__ import annotations

import io
import os
from typing import Any

import httpx

_WHISPER_MODEL: Any = None


def _load_faster_whisper() -> Any:
    global _WHISPER_MODEL
    if _WHISPER_MODEL is not None:
        return _WHISPER_MODEL
    try:  # pragma: no cover - optional heavy dependency
        from faster_whisper import WhisperModel  # type: ignore

        model_size = os.getenv("WHISPER_MODEL", "base")
        device = os.getenv("WHISPER_DEVICE", "cpu")
        compute = os.getenv("WHISPER_COMPUTE_TYPE", "int8")
        _WHISPER_MODEL = WhisperModel(model_size, device=device, compute_type=compute)
        return _WHISPER_MODEL
    except Exception:
        return None


async def transcribe_audio(
    data: bytes,
    language: str = "en",
    filename: str = "voice.webm",
    content_type: str = "audio/webm",
) -> dict[str, Any]:
    lang = language if language in ("en", "ta") else "en"

    model = _load_faster_whisper()
    if model is not None:  # pragma: no cover - optional heavy dependency
        try:
            segments, info = model.transcribe(io.BytesIO(data), language=lang, vad_filter=True)
            text = " ".join(segment.text.strip() for segment in segments).strip()
            return {
                "text": text,
                "language": getattr(info, "language", lang),
                "confidence": round(float(getattr(info, "language_probability", 0.8)), 3),
                "durationSec": round(float(getattr(info, "duration", 0.0)), 2),
                "provider": "faster-whisper",
            }
        except Exception:
            pass

    api_key = os.getenv("OPENAI_API_KEY")
    if api_key:
        base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        model_name = os.getenv("OPENAI_TRANSCRIBE_MODEL", "whisper-1")
        try:
            async with httpx.AsyncClient(timeout=60) as client:
                response = await client.post(
                    f"{base_url}/audio/transcriptions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    files={"file": (filename, data, content_type)},
                    data={"model": model_name, "language": lang},
                )
                response.raise_for_status()
                payload = response.json()
                return {
                    "text": (payload.get("text") or "").strip(),
                    "language": lang,
                    "confidence": 0.9,
                    "durationSec": None,
                    "provider": "openai-whisper",
                }
        except Exception as exc:
            raise RuntimeError(f"Transcription provider failed: {exc}") from exc

    raise RuntimeError(
        "Server-side transcription is not configured. Install faster-whisper "
        "(pip install faster-whisper) or set OPENAI_API_KEY. The web app can also "
        "use the browser Speech Recognition API and submit the transcript directly."
    )
