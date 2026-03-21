from typing import Any

from pydantic import BaseModel, Field, field_validator


Coordinate = list[float]


class PolygonRequest(BaseModel):
    coordinates: list[Coordinate] = Field(
        ...,
        description="Polygon coordinates in [lng, lat] order. The first coordinate may be repeated to close the polygon.",
    )

    @field_validator("coordinates")
    @classmethod
    def validate_coordinates(cls, coordinates: list[Coordinate]) -> list[Coordinate]:
        if len(coordinates) < 3:
            raise ValueError("A polygon needs at least three coordinate pairs.")

        for pair in coordinates:
            if len(pair) != 2:
                raise ValueError("Each coordinate must contain [lng, lat].")

            lng, lat = pair
            if not -180 <= lng <= 180:
                raise ValueError("Longitude must be between -180 and 180.")
            if not -90 <= lat <= 90:
                raise ValueError("Latitude must be between -90 and 90.")

        return coordinates


class NdviResponse(BaseModel):
    tile_url: str
    acquisition_date: str
    cloud_cover: float
    bounds: list[list[float]]
    stats: dict[str, Any]
    analysis: dict[str, Any]
