"""Bilingual civic assistant.

Rule-based by default (fully offline, deterministic). If OPENAI_API_KEY and
OPENAI_BASE_URL are configured, the service augments answers with an
OpenAI-compatible chat completion, falling back to rules on any error.
"""

from __future__ import annotations

import os
from typing import Any

import httpx

GREETING_EN = (
    "Hello! I am the SMART CIVIC assistant. I can help you report a civic issue, "
    "explain complaint statuses, or tell you how to track a complaint."
)
GREETING_TA = (
    "வணக்கம்! நான் SMART CIVIC உதவியாளர். குடிமைப் பிரச்சினையைப் பதிவு செய்ய, "
    "புகார் நிலைகளைப் புரிந்துகொள்ள அல்லது புகாரைக் கண்காணிக்க நான் உதவுவேன்."
)

STATUS_HELP = {
    "en": {
        "submitted": "SUBMITTED means your complaint has been received and is queued for verification.",
        "verified": "VERIFIED means an administrator checked the details and confirmed the issue is valid.",
        "assigned": "ASSIGNED_TO_DEPARTMENT / ASSIGNED_TO_WORKER means the complaint is with the responsible team.",
        "in progress": "IN_PROGRESS means field work has started. You will see progress updates and photos.",
        "resolved": "RESOLVED means an officer approved the completion evidence. You can then rate the service.",
        "rejected": "REJECTED means the complaint could not be accepted. The reason is shown on the complaint.",
        "duplicate": "DUPLICATE means a matching complaint already exists and is being handled.",
        "reopened": "REOPENED means you reported that the issue is not fixed, so it goes back for review.",
        "escalated": "ESCALATED means the complaint was raised to senior officials for urgent attention.",
        "on hold": "ON_HOLD means work is temporarily paused; the reason is recorded on the timeline.",
    },
    "ta": {
        "submitted": "SUBMITTED என்பது உங்கள் புகார் பெறப்பட்டு சரிபார்ப்புக்காக காத்திருப்பதைக் குறிக்கிறது.",
        "verified": "VERIFIED என்பது நிர்வாகி விவரங்களைச் சரிபார்த்து பிரச்சினை உண்மையானது என உறுதிப்படுத்தியதைக் குறிக்கிறது.",
        "assigned": "ASSIGNED_TO_DEPARTMENT / ASSIGNED_TO_WORKER என்பது பொறுப்பான குழுவிடம் புகார் ஒப்படைக்கப்பட்டதைக் குறிக்கிறது.",
        "in progress": "IN_PROGRESS என்பது களப்பணி தொடங்கியுள்ளது என்பதைக் குறிக்கிறது.",
        "resolved": "RESOLVED என்பது அதிகாரி நிறைவு ஆதாரத்தை அங்கீகரித்ததைக் குறிக்கிறது. பின்னர் மதிப்பீடு செய்யலாம்.",
        "rejected": "REJECTED என்பது புகாரை ஏற்க முடியவில்லை என்பதைக் குறிக்கிறது. காரணம் புகாரில் காட்டப்படும்.",
        "duplicate": "DUPLICATE என்பது ஏற்கனவே இதே புகார் உள்ளது என்பதைக் குறிக்கிறது.",
        "reopened": "REOPENED என்பது பிரச்சினை தீர்க்கப்படவில்லை என நீங்கள் தெரிவித்ததைக் குறிக்கிறது.",
        "escalated": "ESCALATED என்பது அவசர கவனத்திற்காக மூத்த அதிகாரிகளுக்கு உயர்த்தப்பட்டதைக் குறிக்கிறது.",
        "on hold": "ON_HOLD என்பது பணி தற்காலிகமாக நிறுத்தப்பட்டுள்ளது என்பதைக் குறிக்கிறது.",
    },
}

TOPICS_EN = [
    (
        ("track", "status", "where is my", "check my complaint"),
        "Open **My Complaints** from your dashboard to see live status and the full timeline, "
        "or use **Track Complaint** on the home page with your tracking ID (format SC-YY-NNNN). "
        "You can also call your ward office and quote the same ID.",
    ),
    (
        ("report", "register", "submit", "new complaint", "file"),
        "To report an issue: sign in as a citizen, tap **New Complaint**, add a clear title and "
        "description, attach a photo, and share your location. Our AI suggests the category and "
        "priority, then you receive a tracking ID instantly.",
    ),
    (
        ("photo", "image", "picture", "camera"),
        "A photo helps departments act faster. Use the camera button in the complaint form; if the "
        "camera is unavailable you can upload an image from your device. Avoid number plates and faces.",
    ),
    (
        ("duplicate", "already"),
        "Before submitting, check the nearby complaints map. If a similar issue is already open, you "
        "can still report it — our AI flags likely duplicates and an administrator reviews them.",
    ),
    (
        ("tamil", "language", "translate"),
        "Use the language switch in the header to change the whole interface between English and Tamil. "
        "Tamil uses the Noto Sans Tamil font for clear rendering on all screens.",
    ),
    (
        ("worker", "assign", "who is"),
        "After verification, the complaint is assigned to a department and then to a field worker. "
        "You can see the assigned team and worker on the complaint detail page.",
    ),
    (
        ("time", "how long", "sla", "resolve"),
        "Resolution targets depend on category: safety hazards 8 hours, street lighting 12 hours, "
        "water and garbage 24 hours, drainage 36 hours, roads 48 hours and parks 72 hours.",
    ),
    (
        ("feedback", "rating", "rate"),
        "Once a complaint is RESOLVED you can give a 1–5 star rating and a comment from the complaint "
        "page. Feedback feeds the public service-quality dashboard.",
    ),
    (
        ("emergency", "fire", "danger", "accident"),
        "If there is immediate danger to life, call the emergency services first (112 in India). "
        "Then report the civic hazard here so the responsible department is notified.",
    ),
]

TOPICS_TA = [
    (
        ("கண்காண", "நிலை", "எங்கே", "புகார்"),
        "உங்கள் டாஷ்போர்டில் **எனது புகார்கள்** திறந்து நேரடி நிலையையும் முழு வரலாற்றையும் பார்க்கலாம். "
        "அல்லது முகப்புப் பக்கத்தில் **புகாரைக் கண்காணி** என்பதில் SC-YY-NNNN வடிவில் உள்ள ID-ஐ உள்ளிடவும்.",
    ),
    (
        ("பதிவு", "புதிய", "சமர்ப்பி", "புகார் செய்"),
        "புகார் செய்ய: குடிமகனாக உள்நுழைந்து **புதிய புகார்** என்பதைத் தட்டவும். தெளிவான தலைப்பு, "
        "விவரம், புகைப்படம் மற்றும் இருப்பிடம் சேர்க்கவும். AI வகை மற்றும் முன்னுரிமையை பரிந்துரைக்கும்.",
    ),
    (
        ("புகைப்படம்", "படம்", "கேமரா"),
        "புகைப்படம் இணைப்பது துறைகள் விரைவாக செயல்பட உதவும். படிவத்தில் உள்ள கேமரா பொத்தானைப் பயன்படுத்தவும். "
        "கேமரா இல்லாவிட்டால் சாதனத்திலிருந்து படத்தைப் பதிவேற்றலாம்.",
    ),
    (
        ("மொழி", "தமிழ்"),
        "தலைப்பில் உள்ள மொழி மாற்றியைப் பயன்படுத்தி முழு இடைமுகத்தையும் ஆங்கிலம்/தமிழ் என மாற்றலாம்.",
    ),
    (
        ("நேரம்", "எவ்வளவு", "தீர்வு"),
        "தீர்வு இலக்குகள்: பாதுகாப்பு ஆபத்து 8 மணி, தெரு விளக்கு 12 மணி, தண்ணீர்/குப்பை 24 மணி, "
        "வடிகால் 36 மணி, சாலை 48 மணி, பூங்கா 72 மணி.",
    ),
    (
        ("மதிப்பீடு", "பின்னூட்டம்"),
        "புகார் RESOLVED ஆனபிறகு புகார் பக்கத்தில் 1–5 நட்சத்திர மதிப்பீடும் கருத்தும் வழங்கலாம்.",
    ),
    (
        ("அவசரம்", "தீ", "ஆபத்து", "விபத்து"),
        "உடனடி உயிராபத்து இருந்தால் முதலில் அவசர சேவையை (இந்தியாவில் 112) அழைக்கவும். "
        "பின்னர் இங்கே குடிமை ஆபத்தைப் பதிவு செய்யவும்.",
    ),
]


def _detect_language(message: str, fallback: str = "en") -> str:
    """Pick the reply language from the message itself when possible.

    Citizens often keep the interface in English and type Tamil (or the other
    way around), so the script used in the message wins over the UI language.
    """
    if any("\u0b80" <= char <= "\u0bff" for char in message):
        return "ta"
    if any("a" <= char.lower() <= "z" for char in message):
        return "en"
    return fallback if fallback in ("en", "ta") else "en"


def _rule_answer(message: str, language: str) -> str:
    text = message.lower().strip()
    lang = _detect_language(message, language)

    if not text:
        return GREETING_TA if lang == "ta" else GREETING_EN

    if any(word in text for word in ("hello", "hi", "vanakkam", "வணக்கம்", "help")):
        return GREETING_TA if lang == "ta" else GREETING_EN

    status_help = STATUS_HELP[lang]
    for key, explanation in status_help.items():
        if key.replace(" ", "_") in text or key in text:
            intro = "இந்த நிலையின் பொருள்:" if lang == "ta" else "Here is what that status means:"
            return f"{intro}\n\n{explanation}"

    topics = TOPICS_TA if lang == "ta" else TOPICS_EN
    best: tuple[int, str] | None = None
    for keywords, answer in topics:
        hits = sum(1 for keyword in keywords if keyword in text)
        if hits and (best is None or hits > best[0]):
            best = (hits, answer)
    if best:
        return best[1]

    fallback_en = (
        "I can help with reporting complaints, tracking a complaint, understanding statuses, "
        "resolution timelines, photos and feedback. Could you rephrase your question?"
    )
    fallback_ta = (
        "புகார் பதிவு, கண்காணிப்பு, நிலைகள், தீர்வு நேரம், புகைப்படம் மற்றும் மதிப்பீடு பற்றி நான் உதவுவேன். "
        "உங்கள் கேள்வியை சற்று விரிவாகக் கூறுங்கள்."
    )
    return fallback_ta if lang == "ta" else fallback_en


async def _llm_answer(message: str, language: str, history: list[dict]) -> str | None:
    api_key = os.getenv("OPENAI_API_KEY")
    if not api_key:
        return None
    base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
    system = (
        "You are the SMART CIVIC municipal assistant for a city in Tamil Nadu, India. "
        "Answer briefly and helpfully about reporting civic complaints, tracking IDs, "
        "statuses (SUBMITTED, VERIFIED, IN_PROGRESS, RESOLVED...), departments and timelines. "
        f"Reply in {'Tamil' if language == 'ta' else 'English'}. "
        "Never invent a complaint's personal data. For emergencies tell the user to call 112."
    )
    messages = [{"role": "system", "content": system}]
    messages.extend({"role": m["role"], "content": m["content"]} for m in history[-8:])
    messages.append({"role": "user", "content": message})
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            response = await client.post(
                f"{base_url}/chat/completions",
                headers={"Authorization": f"Bearer {api_key}"},
                json={"model": model, "messages": messages, "temperature": 0.3, "max_tokens": 400},
            )
            response.raise_for_status()
            data = response.json()
            return data["choices"][0]["message"]["content"].strip()
    except Exception:
        return None


async def civic_chat(message: str, language: str = "en", history: list[dict] | None = None) -> dict[str, Any]:
    lang = _detect_language(message, language)
    history = history or []
    answer = await _llm_answer(message, lang, history)
    source = "llm"
    if not answer:
        answer = _rule_answer(message, lang)
        source = "rules"
    suggestions = (
        ["How do I track my complaint?", "What does IN_PROGRESS mean?", "How do I report a pothole?"]
        if lang == "en"
        else ["என் புகாரை எப்படி கண்காணிப்பது?", "IN_PROGRESS என்றால் என்ன?", "குழியை எப்படி பதிவு செய்வது?"]
    )
    return {
        "reply": answer,
        "language": lang,
        "source": source,
        "suggestions": suggestions,
    }
