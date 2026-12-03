"""Image classification for civic complaint photographs.

Uses a lightweight colour/luminance heuristic by default so that the service
runs with zero model downloads. When Pillow is available we compute regional
colour statistics; otherwise we fall back to a deterministic byte-hash guess.

Optional upgrade: set IMAGE_MODEL_PATH to a trained Keras/PyTorch model and the
service will use it transparently (see ``_load_model``).
"""

from __future__ import annotations

import hashlib
import io
import os
from typing import Any

try:
    from PIL import Image, ImageStat

    PIL_AVAILABLE = True
except Exception:  # pragma: no cover - Pillow is a declared dependency
    PIL_AVAILABLE = False

CATEGORY_LABELS = {
    "road-damage": {"en": "Road damage & potholes", "ta": "சாலை சேதம் மற்றும் குழிகள்"},
    "water-leakage": {"en": "Water leakage & supply", "ta": "நீர் கசிவு மற்றும் விநியோகம்"},
    "garbage": {"en": "Garbage & waste", "ta": "குப்பை மற்றும் கழிவு"},
    "streetlight": {"en": "Street lighting", "ta": "தெரு விளக்குகள்"},
    "drainage": {"en": "Drainage & sewage", "ta": "வடிகால் மற்றும் சாக்கடை"},
    "park-maintenance": {"en": "Parks & trees", "ta": "பூங்காக்கள் மற்றும் மரங்கள்"},
    "public-safety": {"en": "Public safety hazard", "ta": "பொது பாதுகாப்பு ஆபத்து"},
    "other": {"en": "Other civic issue", "ta": "மற்ற குடிமைப் பிரச்சினை"},
}

_MODEL: Any = None


def _load_model() -> Any:
    """Load an optional image model once. Returns None in the default profile."""
    global _MODEL
    path = os.getenv("IMAGE_MODEL_PATH")
    if not path or _MODEL is not None:
        return _MODEL
    try:  # pragma: no cover - optional heavy dependency
        import tensorflow as tf  # type: ignore

        _MODEL = tf.keras.models.load_model(path)
        return _MODEL
    except Exception:
        try:  # pragma: no cover - optional heavy dependency
            import torch  # type: ignore

            _MODEL = torch.jit.load(path)
            _MODEL.eval()
            return _MODEL
        except Exception:
            return None


def _dominant_bucket(r: float, g: float, b: float) -> str:
    brightness = (r + g + b) / 3
    if brightness < 45:
        return "dark"
    if b > r + 18 and b > g + 6:
        return "blue"
    if g > r + 12 and g > b + 12:
        return "green"
    if r > g + 28 and r > b + 28:
        return "red"
    if r > 140 and g > 120 and b < 110:
        return "yellow"
    if abs(r - g) < 18 and abs(g - b) < 18:
        return "grey"
    return "earth"


def _heuristic(data: bytes) -> dict:
    digest = hashlib.sha256(data).digest()
    if not PIL_AVAILABLE:
        categories = list(CATEGORY_LABELS)
        category = categories[digest[0] % len(categories)]
        return {
            "category": category,
            "confidence": round(0.42 + (digest[1] % 20) / 100, 3),
            "dominant": "unknown",
            "brightness": None,
        }

    try:
        image = Image.open(io.BytesIO(data)).convert("RGB")
    except Exception:
        return {
            "category": "other",
            "confidence": 0.35,
            "dominant": "unknown",
            "brightness": None,
        }

    image.thumbnail((320, 320))
    stat = ImageStat.Stat(image)
    r, g, b = stat.mean[:3]
    brightness = (r + g + b) / 3
    dominant = _dominant_bucket(r, g, b)

    # Region sampling: top band often sky/lights, bottom band ground/road.
    width, height = image.size
    if height >= 60:
        top = image.crop((0, 0, width, height // 3))
        bottom = image.crop((0, (2 * height) // 3, width, height))
        top_mean = ImageStat.Stat(top).mean
        bottom_mean = ImageStat.Stat(bottom).mean
    else:
        top_mean = bottom_mean = (r, g, b)

    top_dark = sum(top_mean) / 3 < 70
    bottom_dark = sum(bottom_mean) / 3 < 70
    greens = g > r + 8 and g > b + 8
    blues = b > r + 15

    scores = {key: 0.2 for key in CATEGORY_LABELS}

    if dominant in ("grey", "earth"):
        scores["road-damage"] += 0.42
        scores["drainage"] += 0.12
    if dominant == "dark":
        scores["streetlight"] += 0.36
        scores["public-safety"] += 0.16
    if dominant == "green":
        scores["park-maintenance"] += 0.48
        scores["garbage"] += 0.12
    if dominant == "blue":
        scores["water-leakage"] += 0.46
        scores["drainage"] += 0.18
    if dominant == "yellow":
        scores["garbage"] += 0.22
        scores["road-damage"] += 0.12
    if dominant == "red":
        scores["public-safety"] += 0.34
        scores["garbage"] += 0.1
    if top_dark and not bottom_dark:
        scores["streetlight"] += 0.22
    if greens:
        scores["park-maintenance"] += 0.2
    if blues and brightness > 110:
        scores["water-leakage"] += 0.18
    if brightness < 50:
        scores["streetlight"] += 0.1
        scores["public-safety"] += 0.08

    category = max(scores, key=scores.get)
    total = sum(scores.values())
    confidence = min(0.88, 0.3 + (scores[category] / total) * 0.9)
    return {
        "category": category,
        "confidence": round(confidence, 3),
        "dominant": dominant,
        "brightness": round(float(brightness), 1),
    }


def classify_image_bytes(data: bytes, filename: str, language: str = "en") -> dict:
    model = _load_model()
    if model is not None:  # pragma: no cover - exercised only with a real model
        try:
            import numpy as np  # type: ignore
            from PIL import Image as PILImage  # type: ignore

            image = PILImage.open(io.BytesIO(data)).convert("RGB").resize((224, 224))
            batch = np.expand_dims(np.asarray(image, dtype="float32") / 255.0, axis=0)
            probabilities = model.predict(batch, verbose=0)[0]
            index = int(probabilities.argmax())
            category = list(CATEGORY_LABELS)[index % len(CATEGORY_LABELS)]
            return {
                "category": category,
                "label": CATEGORY_LABELS[category][language if language in ("en", "ta") else "en"],
                "confidence": round(float(probabilities[index]), 3),
                "model": "custom-cnn",
                "dominant": "model",
                "brightness": None,
            }
        except Exception:
            pass

    heuristic = _heuristic(data)
    category = heuristic["category"]
    label = CATEGORY_LABELS[category][language if language in ("en", "ta") else "en"]
    return {
        "category": category,
        "label": label,
        "confidence": heuristic["confidence"],
        "model": "colour-heuristic-v1",
        "dominant": heuristic["dominant"],
        "brightness": heuristic["brightness"],
        "filename": filename,
        "alternatives": [
            {
                "category": other,
                "label": CATEGORY_LABELS[other][language if language in ("en", "ta") else "en"],
            }
            for other in list(CATEGORY_LABELS)
            if other != category
        ][:3],
    }
