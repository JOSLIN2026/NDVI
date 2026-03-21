from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.schemas import NdviResponse, PolygonRequest
from app.services.earth_engine import build_ndvi_layer

settings = get_settings()
app = FastAPI(
    title="NDVI Crop Health API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/ndvi", response_model=NdviResponse)
def create_ndvi_layer(payload: PolygonRequest) -> NdviResponse:
    try:
        result = build_ndvi_layer(payload.coordinates)
        return NdviResponse(**result)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
