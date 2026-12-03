"""Pytest suite for the SMART CIVIC AI service."""

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)
HEADERS = {"X-AI-Token": "smart-civic-ai-dev-token"}


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_analyze_road_damage():
    response = client.post(
        "/analyze",
        headers=HEADERS,
        json={
            "title": "Large pothole on Anna Nagar road",
            "description": "A deep pothole is damaging two-wheelers near the bus stop.",
            "language": "en",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["category"] == "road-damage"
    assert body["priority"] in {"HIGH", "CRITICAL", "MEDIUM"}
    assert body["resolutionHours"] > 0
    assert 0 <= body["confidence"] <= 1


def test_analyze_tamil_water_leakage():
    response = client.post(
        "/analyze",
        headers=HEADERS,
        json={
            "title": "குடிநீர் குழாய் கசிவு",
            "description": "தெருவில் தண்ணீர் வெளியேறி வீணாகிறது, சாலை சேதமடைகிறது.",
            "language": "ta",
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["category"] in {"water-leakage", "road-damage"}
    assert body["language"] == "ta"


def test_priority_critical_signal():
    response = client.post(
        "/predict-priority",
        headers=HEADERS,
        json={
            "title": "Exposed live wire near school",
            "description": "Children are at risk of injury near the school gate.",
            "language": "en",
        },
    )
    assert response.status_code == 200
    assert response.json()["priority"] == "CRITICAL"


def test_duplicate_detection():
    response = client.post(
        "/detect-duplicate",
        headers=HEADERS,
        json={
            "text": "Garbage not collected for four days, bins overflowing near market",
            "candidates": [
                {
                    "id": "a",
                    "text": "Bins overflowing near the vegetable market, garbage not collected for 4 days",
                },
                {"id": "b", "text": "Garbage waste bins near the market are full"},
                {"id": "c", "text": "Streetlight is not working at night"},
            ],
        },
    )
    assert response.status_code == 200
    body = response.json()
    matches = body["duplicates"]
    assert matches
    assert matches[0]["id"] == "a"
    assert body["isDuplicate"] is True
    scores = [match["score"] for match in matches]
    assert scores == sorted(scores, reverse=True)


def test_chat_english_and_tamil():
    english = client.post(
        "/chat",
        headers=HEADERS,
        json={"message": "How do I track my complaint?", "language": "en"},
    )
    assert english.status_code == 200
    assert "track" in english.json()["reply"].lower() or "complaint" in english.json()["reply"].lower()

    tamil = client.post(
        "/chat",
        headers=HEADERS,
        json={"message": "என் புகாரை எப்படி கண்காணிப்பது?", "language": "ta"},
    )
    assert tamil.status_code == 200
    assert tamil.json()["language"] == "ta"
    assert tamil.json()["reply"]


def test_hotspots_cluster():
    points = [
        {"lat": 13.0827, "lng": 80.2707, "weight": 2},
        {"lat": 13.0829, "lng": 80.2709, "weight": 1},
        {"lat": 13.0831, "lng": 80.2711, "weight": 2},
        {"lat": 13.0012, "lng": 80.2668, "weight": 1},
        {"lat": 13.0014, "lng": 80.2669, "weight": 1},
    ]
    response = client.post(
        "/hotspots",
        headers=HEADERS,
        json={"points": points, "eps_km": 0.5, "min_samples": 2},
    )
    assert response.status_code == 200
    hotspots = response.json()["hotspots"]
    assert hotspots
    assert hotspots[0]["count"] >= 2
    assert hotspots[0]["severity"] in {"low", "medium", "high", "critical"}


def test_narrative():
    response = client.post(
        "/narrative",
        headers=HEADERS,
        json={
            "stats": {"total": 100, "resolved": 72, "pending": 18, "overdue": 4, "avgResolutionHours": 30.5},
            "language": "en",
        },
    )
    assert response.status_code == 200
    narrative = response.json()["narrative"]
    assert "100" in narrative
    assert "72" in narrative


def test_categories_taxonomy():
    response = client.get("/categories", headers=HEADERS)
    assert response.status_code == 200
    codes = {item["code"] for item in response.json()["categories"]}
    assert {"road-damage", "garbage", "other"}.issubset(codes)


def test_rejects_unauthorised_when_token_required():
    response = client.post(
        "/analyze",
        json={"title": "Test title", "description": "Test description", "language": "en"},
    )
    assert response.status_code == 401
