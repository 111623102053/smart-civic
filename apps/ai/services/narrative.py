"""Dashboard narrative generation (English / Tamil)."""

from __future__ import annotations

import os

import httpx


def _rule_narrative(stats: dict, language: str) -> str:
    total = int(stats.get("total", 0) or 0)
    resolved = int(stats.get("resolved", 0) or 0)
    pending = int(stats.get("pending", 0) or 0)
    overdue = int(stats.get("overdue", 0) or 0)
    avg = float(stats.get("avgResolutionHours", 0) or 0)
    rate = round((resolved / total) * 100, 1) if total else 0.0

    if language == "ta":
        parts = [
            f"இந்தக் காலகட்டத்தில் மொத்தம் {total} புகார்கள் பதிவு செய்யப்பட்டுள்ளன.",
            f"அவற்றில் {resolved} தீர்க்கப்பட்டுள்ளன ({rate}% தீர்வு விகிதம்).",
        ]
        if pending:
            parts.append(f"{pending} புகார்கள் இன்னும் செயலில் உள்ளன.")
        if overdue:
            parts.append(
                f"கவனிக்க வேண்டியது: {overdue} புகார்கள் நிர்ணயிக்கப்பட்ட காலக்கெடுவைத் தாண்டியுள்ளன."
            )
        if avg:
            parts.append(f"சராசரி தீர்வு நேரம் சுமார் {avg} மணிநேரம்.")
        if rate >= 70:
            parts.append("ஒட்டுமொத்த செயல்திறன் நல்ல மட்டத்தில் உள்ளது; தொடர்ந்து கண்காணிக்கவும்.")
        else:
            parts.append("தீர்வு விகிதத்தை உயர்த்த, நிலுவைப் புகார்களுக்கு முன்னுரிமை அளிக்கவும்.")
        return " ".join(parts)

    parts = [
        f"{total} civic complaints were recorded in this period.",
        f"{resolved} have been resolved, a {rate}% resolution rate.",
    ]
    if pending:
        parts.append(f"{pending} complaints are still active across departments.")
    if overdue:
        parts.append(f"Attention needed: {overdue} complaints have passed their SLA target.")
    if avg:
        parts.append(f"Average resolution time is about {avg} hours.")
    if rate >= 70:
        parts.append("Overall service performance is healthy; keep monitoring the remaining backlog.")
    elif total:
        parts.append("Prioritise the oldest pending complaints to improve the resolution rate.")
    else:
        parts.append("No complaints have been recorded yet, so there is no trend to analyse.")
    return " ".join(parts)


async def build_narrative(stats: dict, language: str = "en") -> str:
    lang = language if language in ("en", "ta") else "en"
    api_key = os.getenv("OPENAI_API_KEY")
    if api_key:
        base_url = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                response = await client.post(
                    f"{base_url}/chat/completions",
                    headers={"Authorization": f"Bearer {api_key}"},
                    json={
                        "model": model,
                        "messages": [
                            {
                                "role": "system",
                                "content": (
                                    "You are a municipal data analyst. Write a concise 3-4 sentence "
                                    "executive summary of the civic complaint statistics. "
                                    f"Reply in {'Tamil' if lang == 'ta' else 'English'}. "
                                    "Be factual, mention risks and one clear recommendation."
                                ),
                            },
                            {"role": "user", "content": str(stats)},
                        ],
                        "temperature": 0.4,
                        "max_tokens": 300,
                    },
                )
                response.raise_for_status()
                return response.json()["choices"][0]["message"]["content"].strip()
        except Exception:
            pass
    return _rule_narrative(stats, lang)
