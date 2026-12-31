![NDVI Field Map · Sentinel-2 imagery and Google Earth Engine](.github/board.svg)

[**Setup**](#local-setup) · [Map](frontend/src/App.jsx) · [NDVI code](backend/app/services/earth_engine.py) · [Joslin Joseph](https://github.com/JOSLIN2026)

Draw a field boundary and see how much vegetation varies across it. The app uses Sentinel-2 imagery to colour the selected area and reports the image date, scene cloud cover, field area and the share of land in each vegetation band.

## Read the map

The [Earth Engine service](backend/app/services/earth_engine.py) chooses the most recent overlapping scene since January 2023 with less than 20% scene cloud cover. It clips the image to your polygon and computes the normalized difference vegetation index (NDVI) from near-infrared (B8) and red (B4) reflectance.

| Step | Calculation |
| --- | --- |
| Raw NDVI | `(B8 - B4) / (B8 + B4)` |
| Displayed value | `(raw NDVI + 1) / 2`, limited to 0–1 |

**The dashboard reports rescaled values.** For example, a raw NDVI of 0.40 appears as 0.70. The overlay is a colour gradient. The area summary groups the rescaled values into three bands.

| Colour | Displayed value | Dashboard label |
| --- | --- | --- |
| Red | Below 0.33 | Low health |
| Orange | 0.33 to below 0.66 | Medium health |
| Green | 0.66 and above | High health |

Check the image date and cloud cover before comparing areas. A scene can pass the cloud filter while a small field is still obscured. These bands describe vegetation differences. They cannot establish why a patch looks different.

## Local setup

Use Python 3.11 or newer, Node.js 18 or newer with npm, and a Google account with access to an Earth Engine project. Run the PowerShell examples from the repository root in two separate terminals.

### 1. Prepare Earth Engine

Choose a Google Cloud project, [enable the Earth Engine API](https://console.cloud.google.com/apis/library/earthengine.googleapis.com) and [register the project for Earth Engine](https://console.cloud.google.com/earth-engine/configuration). Keep the **project ID** for the next step.

### 2. Start FastAPI

In the first terminal, create the local environment and install the [backend dependencies](backend/requirements.txt).

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
if (!(Test-Path .env)) { Copy-Item .env.example .env }
earthengine authenticate
```

Finish the account sign-in. In `backend/.env`, set the project ID and the origin of the Vite server. The [example file](backend/.env.example) uses port 5174, so change it to **5173** for the commands below. Leave the service account fields blank for local user authentication.

```dotenv
EARTH_ENGINE_PROJECT=your-project-id
EARTH_ENGINE_SERVICE_ACCOUNT=
EARTH_ENGINE_PRIVATE_KEY_PATH=
CORS_ORIGINS=["http://localhost:5173"]
```

Start the server and keep the terminal open.

```powershell
python -m uvicorn app.main:app --port 8000
```

Open the [health check](http://localhost:8000/api/health). A response of `{"status":"ok"}` confirms that FastAPI is running. The first map request tests Earth Engine access.

### 3. Start the map

In the second terminal, install the frontend and start Vite.

```powershell
cd frontend
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run dev -- --port 5173 --strictPort
```

The [frontend example](frontend/.env.example) sets `VITE_API_BASE_URL=http://localhost:8000`. If you already have a local `.env`, check that the URL matches your API server.

### 4. Select a field

1. Open [the local map](http://localhost:5173/) and choose **Open place picker**.
2. Zoom to the field. Drag a rectangle, click polygon points or use brush mode to trace its outline.
3. Choose **Save selected area**, then **Generate NDVI**.
4. Compare the overlay with the reported minimum, maximum, mean and area in hectares.

## Developer reference

| File | Responsibility |
| --- | --- |
| [Map and controls](frontend/src/App.jsx) | React, Leaflet, drawing tools and results |
| [Frontend entry point](frontend/src/main.jsx) · [Styles](frontend/src/styles.css) | Rendering and layout |
| [API routes](backend/app/main.py) · [Settings](backend/app/config.py) | FastAPI endpoints, environment and allowed origins |
| [Request and response models](backend/app/schemas.py) | Coordinate validation and response structure |
| [Earth Engine service](backend/app/services/earth_engine.py) | Image selection, tile URL, statistics and area calculations |

### API example

Send at least three `[longitude, latitude]` pairs to `POST /api/ndvi`. The backend closes the ring if needed.

```json
{
  "coordinates": [
    [77.5946, 12.9716],
    [77.5954, 12.9716],
    [77.5954, 12.9723],
    [77.5946, 12.9723]
  ]
}
```

Use the [local API explorer](http://localhost:8000/docs) to try this request. The response includes `tile_url`, `bounds`, `acquisition_date`, `cloud_cover`, `stats` and `analysis`. Each group in `analysis.health_distribution` contains a percentage and an area in hectares.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Failed to fetch | Open the health check. Match the API port to `VITE_API_BASE_URL` and the browser origin to `CORS_ORIGINS`. Restart both servers after editing environment files. |
| No project found | Use the project ID in `backend/.env` and authenticate with an account that can access it. |
| API disabled or project unregistered | Check both steps in [Prepare Earth Engine](#1-prepare-earth-engine) for the same project. |
| Port in use | Stop the conflicting process or choose another port and update its matching environment value. |

## Scope and next steps

The viewer uses a single scene with a scene-wide cloud filter. Pixel-level cloud masking, date selection, time-series comparisons and report exports are possible extensions.

Review Earth Engine and imagery provider terms, quotas and eligibility before deployment. Keep local environment files and credentials out of Git.
