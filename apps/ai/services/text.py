"""English/Tamil civic text classification, priority and resolution prediction."""

from __future__ import annotations

import math
import re
from collections import Counter
from difflib import SequenceMatcher

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.linear_model import LogisticRegression
    from sklearn.metrics.pairwise import cosine_similarity

    SKLEARN_AVAILABLE = True
except Exception:  # pragma: no cover - fallback when sklearn is unavailable
    SKLEARN_AVAILABLE = False


TRAINING_DATA: dict[str, list[str]] = {
    "road-damage": [
        "large pothole on the road damaging vehicles",
        "road surface broken and uneven after rain",
        "pavement tiles broken causing people to trip",
        "speed breaker damaged and not visible",
        "road caved in near the drain",
        "சாலையில் பெரிய குழி வாகனங்களுக்கு சேதம்",
        "சாலை மேற்பரப்பு உடைந்து சமமற்றதாக உள்ளது",
        "நடைபாதை ஓடுகள் உடைந்து மக்கள் கீழே விழுகின்றனர்",
        "சாலை சேதமடைந்து விபத்து ஆபத்து உள்ளது",
    ],
    "water-leakage": [
        "drinking water pipeline leaking on the street",
        "no water supply in our area for three days",
        "public tap is running continuously wasting water",
        "low water pressure on upper floors",
        "water pipe burst and road is flooded",
        "குடிநீர் குழாய் கசிவு சாலையில் தண்ணீர் வெளியேறுகிறது",
        "மூன்று நாட்களாக எங்கள் பகுதியில் தண்ணீர் வரவில்லை",
        "பொது குழாய் தொடர்ந்து திறந்து தண்ணீர் வீணாகிறது",
        "மேல் மாடிகளுக்கு தண்ணீர் அழுத்தம் இல்லை",
    ],
    "garbage": [
        "garbage not collected for four days and bins overflowing",
        "illegal dumping of waste near the lake",
        "trash and plastic scattered on the street",
        "public dustbin overflowing at bus stop",
        "bad smell from uncollected waste near market",
        "நான்கு நாட்களாக குப்பை எடுக்கப்படவில்லை",
        "குப்பைத் தொட்டி நிரம்பி கழிவுகள் சாலையில் சிதறியுள்ளன",
        "ஏரிக்கு அருகில் சட்டவிரோதமாக குப்பை கொட்டப்படுகிறது",
        "சந்தை அருகே குப்பையிலிருந்து துர்நாற்றம் வீசுகிறது",
    ],
    "streetlight": [
        "streetlight not working and road is dark at night",
        "street light flickering outside our house",
        "streetlight pole leaning dangerously after accident",
        "no lighting in the park after sunset",
        "lamp post broken and wires exposed",
        "தெரு விளக்கு எரியவில்லை இரவில் இருட்டாக உள்ளது",
        "வீட்டு வெளியே தெரு விளக்கு சிமிட்டுகிறது",
        "விபத்துக்குப் பிறகு மின் கம்பம் ஆபத்தாக சாய்ந்துள்ளது",
        "சூரிய அஸ்தமனத்திற்குப் பிறகு பூங்காவில் விளக்கு இல்லை",
    ],
    "drainage": [
        "storm drain blocked and street is flooding",
        "sewage overflowing near the vegetable market",
        "drain cover missing near playground",
        "stagnant water breeding mosquitoes",
        "manhole open on busy road",
        "மழைநீர் வடிகால் அடைத்து தெரு வெள்ளத்தில் மூழ்கியது",
        "சந்தை அருகே சாக்கடை நிரம்பி வழிகிறது",
        "விளையாட்டு மைதானம் அருகே வடிகால் மூடி காணவில்லை",
        "தேங்கிய நீரில் கொசுக்கள் உற்பத்தியாகின்றன",
    ],
    "park-maintenance": [
        "broken park bench and overgrown shrubs",
        "dead tree branch hanging over footpath",
        "play equipment broken in children park",
        "park is not maintained and grass is overgrown",
        "tree fallen across the walking path",
        "பூங்கா பெஞ்ச் உடைந்து புதர்கள் அதிகமாக வளர்ந்துள்ளன",
        "உலர்ந்த மரக்கிளை நடைபாதையின் மேல் தொங்குகிறது",
        "குழந்தைகள் பூங்காவில் விளையாட்டு உபகரணங்கள் உடைந்துள்ளன",
        "பூங்கா பராமரிக்கப்படவில்லை புல் அதிகமாக வளர்ந்துள்ளது",
    ],
    "public-safety": [
        "exposed live wire near school children are at risk",
        "open manhole is a danger to pedestrians",
        "building wall collapsed on the street",
        "fire hazard from illegal burning of waste",
        "dangerous dog pack chasing children",
        "பள்ளி அருகே மின் கம்பி வெளியே தொங்குகிறது குழந்தைகள் ஆபத்தில்",
        "திறந்த மேன்ஹோல் நடந்து செல்பவர்களுக்கு ஆபத்து",
        "சுவர் இடிந்து விழுந்தது சாலையில்",
        "சட்டவிரோத குப்பை எரிப்பால் தீ ஆபத்து",
    ],
    "other": [
        "illegal construction debris on footpath",
        "stray dog menace in the neighbourhood",
        "public toilet is dirty and not maintained",
        "noise pollution from late night event",
        "requesting a new public bench",
        "நடைபாதையில் சட்டவிரோத கட்டுமான கழிவுகள்",
        "பகுதியில் தெரு நாய் தொல்லை",
        "பொது கழிப்பறை சுத்தமில்லாமல் உள்ளது",
        "இரவு நேர நிகழ்வால் ஒலி மாசு",
    ],
}

CATEGORY_META = {
    "road-damage": {"name": "Road damage & potholes", "nameTa": "சாலை சேதம் மற்றும் குழிகள்", "baseHours": 48},
    "water-leakage": {"name": "Water leakage & supply", "nameTa": "நீர் கசிவு மற்றும் விநியோகம்", "baseHours": 24},
    "garbage": {"name": "Garbage & waste", "nameTa": "குப்பை மற்றும் கழிவு", "baseHours": 24},
    "streetlight": {"name": "Street lighting", "nameTa": "தெரு விளக்குகள்", "baseHours": 12},
    "drainage": {"name": "Drainage & sewage", "nameTa": "வடிகால் மற்றும் சாகடை", "baseHours": 36},
    "park-maintenance": {"name": "Parks & trees", "nameTa": "பூங்காக்கள் மற்றும் மரங்கள்", "baseHours": 72},
    "public-safety": {"name": "Public safety hazard", "nameTa": "பொது பாதுகாப்பு ஆபத்து", "baseHours": 8},
    "other": {"name": "Other civic issue", "nameTa": "மற்ற குடிமைப் பிரச்சினை", "baseHours": 72},
}

KEYWORDS = {
    "road-damage": ["pothole", "road", "pavement", "asphalt", "street damage", "speed breaker", "குழி", "சாலை", "நடைபாதை"],
    "water-leakage": ["water", "leak", "pipe", "tap", "supply", "pressure", "தண்ணீர்", "குழாய்", "கசிவு", "நீர்"],
    "garbage": ["garbage", "trash", "waste", "litter", "bin", "dump", "smell", "குப்பை", "கழிவு", "தொட்டி"],
    "streetlight": ["streetlight", "street light", "lamp", "light", "dark", "electric", "மின்", "விளக்கு", "இருள்"],
    "drainage": ["drain", "sewage", "blocked", "overflow", "stagnant", "manhole", "flood", "வடிகால்", "சாக்கடை", "தேங்கிய", "வெள்ளம்"],
    "park-maintenance": ["park", "tree", "garden", "playground", "bench", "grass", "பூங்கா", "மரம்", "பெஞ்ச்"],
    "public-safety": ["accident", "injury", "unsafe", "collapse", "fire", "live wire", "danger", "open manhole", "விபத்து", "ஆபத்து", "தீ", "பாதுகாப்பு"],
    "other": ["construction", "noise", "toilet", "dog", "stray", "bench", "சத்தம்", "கழிப்பறை", "நாய்"],
}

URGENT_CRITICAL = [
    "live wire", "fire", "collapse", "collapsed", "injury", "injured", "accident", "flood",
    "danger", "dangerous", "child", "children", "school", "open manhole", "explosion",
    "ஆபத்து", "விபத்து", "தீ", "குழந்தை", "பள்ளி", "இடிந்து", "வெள்ளம்", "மின் கம்பி",
]
URGENT_HIGH = [
    "overflow", "overflowing", "blocked", "leak", "leaking", "unsafe", "dark", "broken",
    "sewage", "no water", "days", "urgent", "immediately", "deep", "major",
    "தேங்கிய", "உடைந்த", "நிரம்பி", "கசிவு", "இருட்ட", "உடனடி", "நாட்கள்",
]
LOW_SIGNALS = ["small", "minor", "cosmetic", "suggestion", "request", "faded", "சிறிய", "கோரிக்கை"]


def _normalise(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip().lower()


if SKLEARN_AVAILABLE:
    _texts: list[str] = []
    _labels: list[str] = []
    for label, examples in TRAINING_DATA.items():
        for example in examples:
            _texts.append(example)
            _labels.append(label)
    # Character n-grams work well for Tamil and for short English complaint titles.
    _vectorizer = TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4), min_df=1, sublinear_tf=True)
    _matrix = _vectorizer.fit_transform(_texts)
    _classifier = LogisticRegression(max_iter=1500, class_weight="balanced")
    _classifier.fit(_matrix, _labels)
else:  # pragma: no cover
    _vectorizer = None
    _classifier = None


def _keyword_scores(text: str) -> dict[str, int]:
    return {
        category: sum(1 for word in words if word in text)
        for category, words in KEYWORDS.items()
    }


def _rule_category(text: str) -> tuple[str, float]:
    scores = _keyword_scores(text)
    best = max(scores, key=scores.get)
    if scores[best] == 0:
        return "other", 0.32
    confidence = min(0.94, 0.55 + scores[best] * 0.09)
    return best, round(confidence, 3)


def analyze_text(title: str, description: str, language: str = "en") -> dict:
    text = _normalise(f"{title} {description}")
    keyword_scores = _keyword_scores(text)
    keyword_category, keyword_confidence = _rule_category(text)

    if SKLEARN_AVAILABLE and _classifier is not None and text:
        try:
            vector = _vectorizer.transform([text])
            probabilities = _classifier.predict_proba(vector)[0]
            ranked = sorted(
                zip(_classifier.classes_, probabilities),
                key=lambda pair: pair[1],
                reverse=True,
            )
            ml_category, ml_confidence = ranked[0][0], float(ranked[0][1])
            # Blend ML with exact keyword evidence; keywords win when very strong.
            best_keyword_score = max(keyword_scores.values())
            if best_keyword_score >= 2:
                category = keyword_category
                confidence = max(keyword_confidence, min(0.97, ml_confidence + 0.08))
            else:
                category = ml_category
                confidence = max(ml_confidence, 0.4)
            alternatives = [
                {"category": cat, "confidence": round(float(conf), 3)}
                for cat, conf in ranked[1:4]
            ]
        except Exception:  # pragma: no cover
            category, confidence = keyword_category, keyword_confidence
            alternatives = []
    else:
        category, confidence = keyword_category, keyword_confidence
        alternatives = []

    meta = CATEGORY_META[category]
    detected_keywords = [
        word
        for cat, words in KEYWORDS.items()
        if cat == category
        for word in words
        if word in text
    ][:8]

    return {
        "category": category,
        "label": meta["nameTa"] if language == "ta" else meta["name"],
        "confidence": round(float(confidence), 3),
        "alternatives": alternatives,
        "keywords": detected_keywords,
        "language": language,
    }


def predict_priority(title: str, description: str) -> dict:
    text = _normalise(f"{title} {description}")
    critical_hits = [w for w in URGENT_CRITICAL if w in text]
    high_hits = [w for w in URGENT_HIGH if w in text]
    low_hits = [w for w in LOW_SIGNALS if w in text]

    if critical_hits:
        priority, confidence = "CRITICAL", min(0.97, 0.82 + 0.03 * len(critical_hits))
    elif len(high_hits) >= 2:
        priority, confidence = "HIGH", min(0.93, 0.66 + 0.05 * len(high_hits))
    elif high_hits:
        priority, confidence = "HIGH", 0.68
    elif low_hits and not high_hits:
        priority, confidence = "LOW", 0.62
    else:
        priority, confidence = "MEDIUM", 0.58

    return {
        "priority": priority,
        "confidence": round(float(confidence), 3),
        "signals": (critical_hits + high_hits + low_hits)[:6],
    }


def predict_resolution(title: str, description: str, category: str, priority: dict | str) -> dict:
    meta = CATEGORY_META.get(category, CATEGORY_META["other"])
    priority_value = priority if isinstance(priority, str) else priority.get("priority", "MEDIUM")
    multiplier = {"CRITICAL": 0.45, "HIGH": 0.72, "MEDIUM": 1.0, "LOW": 1.25}.get(priority_value, 1.0)
    words = len((title + " " + description).split())
    complexity = 1.0 + min(0.35, max(0, words - 20) / 200)
    hours = max(2.0, meta["baseHours"] * multiplier * complexity)
    confidence = 0.71 if words <= 40 else 0.64
    return {
        "hours": round(hours, 1),
        "confidence": confidence,
        "basis": {
            "categorySlaHours": meta["baseHours"],
            "priorityMultiplier": multiplier,
            "complexityFactor": round(complexity, 2),
        },
    }


def _fallback_tokens(text: str) -> Counter:
    cleaned = re.sub(r"[^\w\u0B80-\u0BFF\s]", " ", text.lower())
    return Counter(token for token in cleaned.split() if len(token) > 2)


def _jaccard(a: str, b: str) -> float:
    ta, tb = set(_fallback_tokens(a)), set(_fallback_tokens(b))
    if not ta or not tb:
        return SequenceMatcher(None, a, b).ratio()
    return len(ta & tb) / len(ta | tb)


def detect_duplicates(text: str, candidates: list[dict]) -> list[dict]:
    if not candidates:
        return []
    matches: list[dict] = []
    if SKLEARN_AVAILABLE and text.strip():
        corpus = [text] + [c["text"] for c in candidates]
        try:
            vectorizer = TfidfVectorizer(
                analyzer="char_wb", ngram_range=(2, 5), min_df=1, sublinear_tf=True
            )
            matrix = vectorizer.fit_transform(corpus)
            similarities = cosine_similarity(matrix[0:1], matrix[1:]).flatten()
            for candidate, score in zip(candidates, similarities):
                semantic = float(score)
                lexical = _jaccard(text, candidate["text"])
                blended = 0.72 * semantic + 0.28 * lexical
                if blended >= 0.18:
                    matches.append({
                        "id": candidate["id"],
                        "score": round(blended, 3),
                        "semantic": round(semantic, 3),
                        "lexical": round(lexical, 3),
                    })
        except Exception:
            matches = []
    if not matches:
        for candidate in candidates:
            score = _jaccard(text, candidate["text"])
            if score >= 0.18:
                matches.append({
                    "id": candidate["id"],
                    "score": round(score, 3),
                    "semantic": round(score, 3),
                    "lexical": round(score, 3),
                })
    return sorted(matches, key=lambda item: item["score"], reverse=True)[:5]
