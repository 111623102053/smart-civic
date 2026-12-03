"""Geographic hotspot clustering for complaint density."""

from __future__ import annotations

import math

try:
    from sklearn.cluster import DBSCAN  # type: ignore

    SKLEARN_AVAILABLE = True
except Exception:  # pragma: no cover
    SKLEARN_AVAILABLE = False


def _haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    earth = 6371.0
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = (
        math.sin(dlat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    )
    return 2 * earth * math.asin(math.sqrt(a))


def _grid_clusters(points: list[dict], eps_km: float, min_samples: int) -> list[list[dict]]:
    """Deterministic grid-based clustering fallback (no sklearn needed)."""
    remaining = list(points)
    clusters: list[list[dict]] = []
    cell = max(0.1, eps_km)

    while remaining:
        seed = remaining.pop(0)
        group = [seed]
        changed = True
        while changed:
            changed = False
            for point in list(remaining):
                if any(
                    _haversine_km(point["lat"], point["lng"], member["lat"], member["lng"]) <= cell
                    for member in group
                ):
                    group.append(point)
                    remaining.remove(point)
                    changed = True
        if len(group) >= min_samples:
            clusters.append(group)
    return clusters


def _describe(count: int, weight: float) -> tuple[str, str]:
    if count >= 8 or weight >= 10:
        level = ("critical", "மிக அதிகம்")
    elif count >= 4 or weight >= 5:
        level = ("high", "அதிகம்")
    elif count >= 2:
        level = ("medium", "நடுத்தரம்")
    else:
        level = ("low", "குறைவு")
    return level


def find_hotspots(points: list[dict], eps_km: float = 0.35, min_samples: int = 2) -> list[dict]:
    if not points:
        return []

    clean = [
        {
            "lat": float(p["lat"]),
            "lng": float(p["lng"]),
            "weight": float(p.get("weight", 1.0)),
        }
        for p in points
        if p.get("lat") is not None and p.get("lng") is not None
    ]
    if not clean:
        return []

    clusters: list[list[dict]] = []
    if SKLEARN_AVAILABLE and len(clean) >= min_samples:
        try:
            import numpy as np  # type: ignore

            coordinates = np.radians([[p["lat"], p["lng"]] for p in clean])
            epsilon = eps_km / 6371.0
            labels = DBSCAN(eps=epsilon, min_samples=min_samples, metric="haversine").fit_predict(
                coordinates
            )
            for label in sorted(set(labels)):
                if label == -1:
                    continue
                clusters.append([p for p, assigned in zip(clean, labels) if assigned == label])
        except Exception:
            clusters = []

    if not clusters:
        clusters = _grid_clusters(clean, eps_km, min_samples)

    hotspots: list[dict] = []
    for group in clusters:
        total_weight = sum(p["weight"] for p in group)
        centroid_lat = sum(p["lat"] * p["weight"] for p in group) / total_weight
        centroid_lng = sum(p["lng"] * p["weight"] for p in group) / total_weight
        radius = max(
            (_haversine_km(centroid_lat, centroid_lng, p["lat"], p["lng"]) for p in group),
            default=0.0,
        )
        level, level_ta = _describe(len(group), total_weight)
        hotspots.append(
            {
                "lat": round(centroid_lat, 5),
                "lng": round(centroid_lng, 5),
                "count": len(group),
                "weight": round(total_weight, 2),
                "radiusKm": round(max(0.05, radius), 2),
                "severity": level,
                "severityTa": level_ta,
            }
        )

    hotspots.sort(key=lambda item: (item["count"], item["weight"]), reverse=True)
    return hotspots[:25]
