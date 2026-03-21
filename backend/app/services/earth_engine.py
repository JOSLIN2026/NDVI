from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

import ee

from app.config import get_settings

_initialized = False


def initialize_earth_engine() -> None:
    global _initialized
    if _initialized:
        return

    settings = get_settings()
    initialize_kwargs = {}
    if settings.earth_engine_project:
        initialize_kwargs["project"] = settings.earth_engine_project

    if settings.earth_engine_service_account and settings.earth_engine_private_key_path:
        credentials = ee.ServiceAccountCredentials(
            settings.earth_engine_service_account,
            settings.earth_engine_private_key_path,
        )
        ee.Initialize(credentials, **initialize_kwargs)
    else:
        ee.Initialize(**initialize_kwargs)

    _initialized = True


def _ensure_closed_ring(coordinates: list[list[float]]) -> list[list[float]]:
    if coordinates[0] != coordinates[-1]:
        return [*coordinates, coordinates[0]]
    return coordinates


def _normalize_ndvi(ndvi_image: ee.Image) -> ee.Image:
    return ndvi_image.add(1).divide(2).clamp(0, 1).rename("ndvi")


def _round_or_zero(value: Any, digits: int = 3) -> float:
    if value is None:
        return 0.0
    return round(float(value), digits)


def build_ndvi_layer(coordinates: list[list[float]]) -> dict[str, Any]:
    initialize_earth_engine()
    ring = _ensure_closed_ring(coordinates)
    geometry = ee.Geometry.Polygon([ring])

    collection = (
        ee.ImageCollection("COPERNICUS/S2_SR_HARMONIZED")
        .filterBounds(geometry)
        .filterDate("2023-01-01", ee.Date(datetime.now(timezone.utc)))
        .filter(ee.Filter.lt("CLOUDY_PIXEL_PERCENTAGE", 20))
        .sort("system:time_start", False)
    )

    if collection.size().getInfo() == 0:
        raise ValueError("No Sentinel-2 image was found for the selected field.")

    image = ee.Image(collection.first())
    clipped = ee.Image(image).clip(geometry)
    raw_ndvi = clipped.normalizedDifference(["B8", "B4"]).rename("ndvi_raw")
    ndvi = _normalize_ndvi(raw_ndvi)

    vis_params = {
        "min": 0,
        "max": 1,
        "palette": ["red", "orange", "green"],
    }
    map_id = ndvi.getMapId(vis_params)

    stats = ndvi.reduceRegion(
        reducer=ee.Reducer.minMax().combine(ee.Reducer.mean(), sharedInputs=True),
        geometry=geometry,
        scale=10,
        maxPixels=1_000_000,
    ).getInfo()

    pixel_area = ee.Image.pixelArea().divide(10_000)
    low_health = pixel_area.updateMask(ndvi.lt(0.33)).rename("low")
    medium_health = pixel_area.updateMask(ndvi.gte(0.33).And(ndvi.lt(0.66))).rename("medium")
    high_health = pixel_area.updateMask(ndvi.gte(0.66)).rename("high")

    zone_analysis = (
        low_health.addBands(medium_health)
        .addBands(high_health)
        .reduceRegion(
            reducer=ee.Reducer.sum(),
            geometry=geometry,
            scale=10,
            maxPixels=1_000_000,
        )
        .getInfo()
    )

    properties = image.toDictionary(["system:time_start", "CLOUDY_PIXEL_PERCENTAGE"]).getInfo()
    acquisition_date = ee.Date(properties["system:time_start"]).format("YYYY-MM-dd").getInfo()

    bounds = geometry.bounds().coordinates().getInfo()[0]
    total_area_hectares = geometry.area(1).divide(10_000).getInfo()
    low_area = float(zone_analysis.get("low", 0) or 0)
    medium_area = float(zone_analysis.get("medium", 0) or 0)
    high_area = float(zone_analysis.get("high", 0) or 0)

    return {
        "tile_url": map_id["tile_fetcher"].url_format,
        "acquisition_date": acquisition_date,
        "cloud_cover": float(properties.get("CLOUDY_PIXEL_PERCENTAGE", 0)),
        "bounds": bounds,
        "stats": {
            "min": _round_or_zero(stats.get("ndvi_min")),
            "max": _round_or_zero(stats.get("ndvi_max")),
            "mean": _round_or_zero(stats.get("ndvi_mean")),
        },
        "analysis": {
            "area_hectares": _round_or_zero(total_area_hectares, 2),
            "health_distribution": {
                "low": {
                    "area_hectares": _round_or_zero(low_area, 2),
                    "percent": _round_or_zero((low_area / total_area_hectares * 100) if total_area_hectares else 0, 1),
                },
                "medium": {
                    "area_hectares": _round_or_zero(medium_area, 2),
                    "percent": _round_or_zero((medium_area / total_area_hectares * 100) if total_area_hectares else 0, 1),
                },
                "high": {
                    "area_hectares": _round_or_zero(high_area, 2),
                    "percent": _round_or_zero((high_area / total_area_hectares * 100) if total_area_hectares else 0, 1),
                },
            },
        },
    }
