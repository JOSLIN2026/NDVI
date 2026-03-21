# NDVI Crop Health Viewer

A full-stack geospatial web application for selecting a farm area on a map and visualizing crop health using Sentinel-2 satellite imagery and NDVI from Google Earth Engine.

This project was built from scratch with:

- `FastAPI` for the backend API
- `React + Vite` for the frontend
- `Leaflet` and `leaflet-draw` for the map and area selection
- `Google Earth Engine` for satellite imagery and NDVI processing

The app lets a user:

- open a map-based place picker
- draw a rectangle, polygon, or freehand selection
- save that area back to the main screen
- request the latest low-cloud Sentinel-2 imagery
- compute NDVI with `(B8 - B4) / (B8 + B4)`
- show the result as a red/orange/green overlay
- view zone-wide summary statistics for the selected area

## What The App Does

The frontend sends a user-selected region to the backend as a polygon in `[longitude, latitude]` coordinate order.

The backend:

1. Initializes Google Earth Engine
2. Loads Sentinel-2 surface reflectance imagery
3. Filters images by:
   - selected area
   - date range
   - cloud cover
4. Chooses the latest low-cloud image
5. Computes NDVI:

```text
NDVI = (B8 - B4) / (B8 + B4)
```

6. Normalizes NDVI values into `0..1`
7. Applies a color palette:
   - `red` for lower vegetation health
   - `orange` for medium vegetation health
   - `green` for healthier vegetation
8. Returns:
   - an Earth Engine tile URL
   - image date
   - cloud cover
   - area bounds
   - NDVI min / max / mean
   - zone-wide low / medium / high health distribution

## Current Workflow

The app currently uses a dedicated place-picker flow:

1. Open the main app
2. Click `Open place picker`
3. Draw the region of interest
4. Click `Save selected area`
5. Back on the main screen, click `Generate NDVI`
6. Review:
   - map overlay
   - date
   - cloud cover
   - area in hectares
   - mean NDVI
   - low / medium / high health split

## Tech Stack

### Frontend

- React 18
- Vite
- Leaflet
- React Leaflet
- Leaflet Draw

### Backend

- Python
- FastAPI
- Google Earth Engine Python API
- Pydantic Settings

## Project Structure

```text
NDVI/
|-- backend/
|   |-- app/
|   |   |-- config.py
|   |   |-- main.py
|   |   |-- schemas.py
|   |   `-- services/
|   |       `-- earth_engine.py
|   |-- .env
|   |-- .env.example
|   |-- .venv/
|   `-- requirements.txt
|-- frontend/
|   |-- src/
|   |   |-- App.jsx
|   |   |-- main.jsx
|   |   `-- styles.css
|   |-- .env
|   |-- .env.example
|   |-- node_modules/
|   |-- index.html
|   |-- package-lock.json
|   |-- package.json
|   `-- vite.config.js
|-- .gitignore
`-- README.md
```

## Important Files

### Backend

- [backend/app/main.py](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend\app\main.py)
  FastAPI app, routes, and CORS setup.

- [backend/app/config.py](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend\app\config.py)
  Loads environment variables such as Earth Engine project and allowed CORS origins.

- [backend/app/schemas.py](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend\app\schemas.py)
  Request and response models for polygon analysis and NDVI results.

- [backend/app/services/earth_engine.py](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend\app\services\earth_engine.py)
  Google Earth Engine initialization, Sentinel-2 filtering, NDVI computation, and statistics.

### Frontend

- [frontend/src/App.jsx](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend\src\App.jsx)
  Main UI, place picker modal, drawing logic, saved selection preview, API call, and results display.

- [frontend/src/styles.css](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend\src\styles.css)
  Layout, card styles, map modal, and selection UI styling.

- [frontend/src/main.jsx](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend\src\main.jsx)
  React entry point.

## NDVI Logic

Sentinel-2 bands used:

- `B8` = Near Infrared
- `B4` = Red

Raw NDVI:

```text
(B8 - B4) / (B8 + B4)
```

Normalization used in backend:

```text
(NDVI + 1) / 2
```

This converts values from roughly `-1..1` into `0..1`, which makes visualization easier.

Current visualization palette:

```python
["red", "orange", "green"]
```

Current health grouping:

- low: NDVI `< 0.33`
- medium: NDVI `>= 0.33 and < 0.66`
- high: NDVI `>= 0.66`

## API Endpoints

### Health Check

`GET /api/health`

Response:

```json
{
  "status": "ok"
}
```

### NDVI Analysis

`POST /api/ndvi`

Request body:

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

Example response:

```json
{
  "tile_url": "https://earthengine.googleapis.com/map/...",
  "acquisition_date": "2026-01-14",
  "cloud_cover": 4.21,
  "bounds": [
    [77.5946, 12.9716],
    [77.5954, 12.9716],
    [77.5954, 12.9723],
    [77.5946, 12.9723],
    [77.5946, 12.9716]
  ],
  "stats": {
    "min": 0.12,
    "max": 0.84,
    "mean": 0.53
  },
  "analysis": {
    "area_hectares": 4.78,
    "health_distribution": {
      "low": {
        "area_hectares": 0.62,
        "percent": 13.0
      },
      "medium": {
        "area_hectares": 2.44,
        "percent": 51.0
      },
      "high": {
        "area_hectares": 1.72,
        "percent": 36.0
      }
    }
  }
}
```

## Prerequisites

Install these first:

1. Python 3.11 or newer
2. Node.js 18 or newer
3. A Google account with Earth Engine access
4. A Google Cloud project registered for Earth Engine

## Google Earth Engine Setup

This project depends on a correctly configured Earth Engine project. All of the following are required.

### Step 1: Create Or Choose A Google Cloud Project

Use the Google Cloud Console project selector and choose a project you want to use for Earth Engine.

Example from this project:

- Project name: `NDVI`
- Project ID: `atomic-kit-490906-g2`

Important:

- use the **Project ID**
- not the display name

### Step 2: Enable The Earth Engine API

Open:

[https://console.developers.google.com/apis/api/earthengine.googleapis.com/overview?project=YOUR_PROJECT_ID](https://console.developers.google.com/apis/api/earthengine.googleapis.com/overview?project=YOUR_PROJECT_ID)

Then click `Enable`.

### Step 3: Register The Project For Earth Engine

Open:

[https://console.cloud.google.com/earth-engine/configuration?project=YOUR_PROJECT_ID](https://console.cloud.google.com/earth-engine/configuration?project=YOUR_PROJECT_ID)

Then register the project for Earth Engine use.

For personal / educational / research use, this is often the `noncommercial` flow.

### Step 4: Authenticate Locally

After activating the backend virtual environment:

```powershell
earthengine authenticate
```

Follow the browser-based login flow.

## Environment Variables

### Backend `.env`

Create [backend/.env](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend\.env) with:

```env
EARTH_ENGINE_PROJECT=atomic-kit-490906-g2
EARTH_ENGINE_SERVICE_ACCOUNT=
EARTH_ENGINE_PRIVATE_KEY_PATH=
CORS_ORIGINS=["http://localhost:5174"]
```

Notes:

- `EARTH_ENGINE_PROJECT` is required for current Earth Engine initialization.
- Leave service account fields blank for local user authentication.
- Update `CORS_ORIGINS` if your frontend runs on another port.

### Frontend `.env`

Create [frontend/.env](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend\.env) with:

```env
VITE_API_BASE_URL=http://localhost:8001
```

## Local Setup

### Backend Setup

In PowerShell:

```powershell
cd C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Then edit [backend/.env](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend\.env) with your real values.

### Frontend Setup

In a second terminal:

```powershell
cd C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend
npm install
Copy-Item .env.example .env
```

Then edit [frontend/.env](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend\.env) if needed.

## Running The Project

### Start Backend

```powershell
cd C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\backend
.\.venv\Scripts\Activate.ps1
python -m uvicorn app.main:app --port 8001
```

Backend health check:

[http://127.0.0.1:8001/api/health](http://127.0.0.1:8001/api/health)

### Start Frontend

```powershell
cd C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend
npm run dev
```

Vite will usually show a local URL such as:

[http://localhost:5174/](http://localhost:5174/)

## How To Use The App

1. Start backend
2. Start frontend
3. Open the frontend URL
4. Click `Open place picker`
5. Choose one of:
   - `Drag rectangle`
   - `Click polygon points`
   - `Enable brush mode`
6. Draw the area
7. Click `Save selected area`
8. Back on the main page, click `Generate NDVI`
9. Review the map overlay and statistics

## Troubleshooting

### `Failed to fetch`

Usually means the frontend cannot reach the backend.

Check:

- backend is actually running
- backend port matches frontend `.env`
- CORS origin matches frontend port

Verify backend:

[http://127.0.0.1:8001/api/health](http://127.0.0.1:8001/api/health)

### `ee.Initialize: no project found`

Cause:

- `EARTH_ENGINE_PROJECT` missing from backend `.env`

Fix:

```env
EARTH_ENGINE_PROJECT=your-project-id
```

### `Google Earth Engine API has not been used ... or it is disabled`

Cause:

- Earth Engine API not enabled for the selected Google Cloud project

Fix:

Enable it in Google Cloud Console.

### `Project ... is not registered to use Earth Engine`

Cause:

- The Google Cloud project exists and API is enabled, but it has not been registered/configured for Earth Engine

Fix:

Register it at:

[https://console.cloud.google.com/earth-engine/configuration](https://console.cloud.google.com/earth-engine/configuration)

### `type object 'Date' has no attribute 'now'`

Cause:

- Earlier backend code used an invalid Earth Engine Python API call

Status:

- fixed in the current code

### Port Already In Use

Error example:

```text
[WinError 10048] only one usage of each socket address ...
```

Fix:

- stop the old process, or
- run backend on another port such as `8001`, and
- update [frontend/.env](C:\Users\DELL\OneDrive\ドキュメント\PROJECTS\NDVI\frontend\.env) accordingly

## Current Known Limitations

- No date picker yet
- No historical time-series charts yet
- No export to GeoTIFF or PDF report yet
- Brush mode is best with a mouse; rectangle mode is easier on a touchpad
- Statistics are summary-based, not per-pixel downloadable outputs

## Suggested Next Improvements

- Add a date selector for historical imagery
- Add NDVI time-series charts
- Add field name saving
- Add export of analysis results
- Add cloud masking beyond simple scene-level filtering
- Add zonal classification and downloadable reports

## License / Usage Note

Sentinel-2 imagery access and Earth Engine usage are subject to Google Earth Engine terms and the source data provider terms. If you deploy this project publicly or commercially, verify licensing, quota, and Earth Engine eligibility for your use case.
