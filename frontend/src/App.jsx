import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import { LayersControl, MapContainer, Polygon, TileLayer, useMap } from "react-leaflet";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
const DEFAULT_CENTER = [20.5937, 78.9629];

function coordinatesToLatLngs(coordinates) {
  return coordinates.map(([lng, lat]) => [lat, lng]);
}

function extractCoordinates(layer) {
  if (layer instanceof L.Rectangle) {
    const bounds = layer.getBounds();
    const northWest = bounds.getNorthWest();
    const northEast = bounds.getNorthEast();
    const southEast = bounds.getSouthEast();
    const southWest = bounds.getSouthWest();

    return [
      [northWest.lng, northWest.lat],
      [northEast.lng, northEast.lat],
      [southEast.lng, southEast.lat],
      [southWest.lng, southWest.lat],
    ];
  }

  const latLngs = layer.getLatLngs()[0];
  return latLngs.map((point) => [point.lng, point.lat]);
}

function FitToBounds({ coordinates }) {
  const map = useMap();

  useEffect(() => {
    if (!coordinates?.length) {
      return;
    }

    const bounds = L.latLngBounds(coordinatesToLatLngs(coordinates));
    map.fitBounds(bounds, { padding: [24, 24] });
  }, [coordinates, map]);

  return null;
}

function MapHint({ message, active }) {
  const map = useMap();

  useEffect(() => {
    const control = L.control({ position: "topright" });

    control.onAdd = () => {
      const div = L.DomUtil.create("div", `map-hint ${active ? "active" : ""}`);
      div.innerHTML = message;
      return div;
    };

    control.addTo(map);

    return () => {
      control.remove();
    };
  }, [active, map, message]);

  return null;
}

function SelectionEditor({
  activeTool,
  brushMode,
  coordinates,
  onChange,
  onEditorReady,
  onStatusChange,
}) {
  const map = useMap();
  const featureGroupRef = useRef(new L.FeatureGroup());
  const isReadyRef = useRef(false);
  const brushLayerRef = useRef(null);
  const brushPointsRef = useRef([]);
  const isBrushingRef = useRef(false);
  const drawToolsRef = useRef({ polygon: null, rectangle: null });

  useEffect(() => {
    let isMounted = true;

    const setup = async () => {
      window.L = L;
      await import("leaflet-draw");
      if (!isMounted) {
        return;
      }

      const featureGroup = featureGroupRef.current;
      map.addLayer(featureGroup);
      isReadyRef.current = true;

      drawToolsRef.current = {
        polygon: new L.Draw.Polygon(map, {
          allowIntersection: false,
          showArea: true,
          shapeOptions: { color: "#2b6a34", weight: 2 },
        }),
        rectangle: new L.Draw.Rectangle(map, {
          shapeOptions: { color: "#2b6a34", weight: 2 },
        }),
      };

      onEditorReady?.({
        startPolygon: () => {
          if (!isReadyRef.current) {
            onStatusChange?.("Map tools are still loading. Try again in a moment.");
            return;
          }
          onStatusChange?.("Polygon mode active. Click around the field and double-click to finish.");
          drawToolsRef.current.polygon?.enable();
        },
        startRectangle: () => {
          if (!isReadyRef.current) {
            onStatusChange?.("Map tools are still loading. Try again in a moment.");
            return;
          }
          onStatusChange?.("Rectangle mode active. Click and drag on the map.");
          drawToolsRef.current.rectangle?.enable();
        },
        clearSelection: () => {
          featureGroup.clearLayers();
          onChange([]);
          onStatusChange?.("Selection cleared. Choose a tool and draw a fresh region.");
        },
      });

      const syncLayer = (layer) => {
        featureGroup.clearLayers();
        featureGroup.addLayer(layer);
        const nextCoordinates = extractCoordinates(layer);
        onChange(nextCoordinates);
        onStatusChange?.(`Region captured with ${nextCoordinates.length} boundary points.`);
      };

      const handleCreated = (event) => syncLayer(event.layer);

      map.on(L.Draw.Event.CREATED, handleCreated);

      featureGroupRef.current._cleanup = () => {
        map.off(L.Draw.Event.CREATED, handleCreated);
      };
    };

    setup();

    return () => {
      isMounted = false;
      isReadyRef.current = false;
      featureGroupRef.current._cleanup?.();
      if (map.hasLayer(featureGroupRef.current)) {
        map.removeLayer(featureGroupRef.current);
      }
      onEditorReady?.(null);
    };
  }, [map, onChange, onEditorReady, onStatusChange]);

  useEffect(() => {
    const featureGroup = featureGroupRef.current;
    featureGroup.clearLayers();

    if (coordinates?.length >= 3) {
      featureGroup.addLayer(
        L.polygon(coordinatesToLatLngs(coordinates), {
          color: "#2b6a34",
          weight: 2,
        }),
      );
    }
  }, [coordinates]);

  useEffect(() => {
    const container = map.getContainer();
    container.classList.toggle("map-crosshair", brushMode || activeTool === "rectangle" || activeTool === "polygon");

    return () => {
      container.classList.remove("map-crosshair");
    };
  }, [activeTool, brushMode, map]);

  useEffect(() => {
    const featureGroup = featureGroupRef.current;

    const finishBrush = () => {
      const points = brushPointsRef.current;
      isBrushingRef.current = false;
      map.dragging.enable();

      if (brushLayerRef.current) {
        map.removeLayer(brushLayerRef.current);
        brushLayerRef.current = null;
      }

      if (points.length < 3) {
        brushPointsRef.current = [];
        return;
      }

      const polygon = L.polygon(points, { color: "#2b6a34", weight: 2 });
      featureGroup.clearLayers();
      featureGroup.addLayer(polygon);
      const nextCoordinates = points.map((point) => [point.lng, point.lat]);
      onChange(nextCoordinates);
      onStatusChange?.(`Brush selection captured with ${nextCoordinates.length} sampled points.`);
      brushPointsRef.current = [];
    };

    const handleMouseDown = (event) => {
      if (!brushMode) {
        return;
      }

      isBrushingRef.current = true;
      brushPointsRef.current = [event.latlng];
      map.dragging.disable();

      if (brushLayerRef.current) {
        map.removeLayer(brushLayerRef.current);
      }

      brushLayerRef.current = L.polyline([event.latlng], {
        color: "#2b6a34",
        weight: 3,
      }).addTo(map);
    };

    const handleMouseMove = (event) => {
      if (!brushMode || !isBrushingRef.current || !brushLayerRef.current) {
        return;
      }

      brushPointsRef.current = [...brushPointsRef.current, event.latlng];
      brushLayerRef.current.setLatLngs(brushPointsRef.current);
    };

    const handleMouseUp = () => {
      if (brushMode && isBrushingRef.current) {
        finishBrush();
      }
    };

    if (brushMode) {
      map.doubleClickZoom.disable();
      map.on("mousedown", handleMouseDown);
      map.on("mousemove", handleMouseMove);
      map.on("mouseup", handleMouseUp);
      map.on("mouseout", handleMouseUp);
    }

    return () => {
      map.doubleClickZoom.enable();
      map.dragging.enable();
      map.off("mousedown", handleMouseDown);
      map.off("mousemove", handleMouseMove);
      map.off("mouseup", handleMouseUp);
      map.off("mouseout", handleMouseUp);
      if (brushLayerRef.current) {
        map.removeLayer(brushLayerRef.current);
        brushLayerRef.current = null;
      }
      isBrushingRef.current = false;
      brushPointsRef.current = [];
    };
  }, [brushMode, map, onChange, onStatusChange]);

  const hintMessage = brushMode
    ? "Brush mode: hold click and sketch the area"
    : activeTool === "rectangle"
      ? "Rectangle mode: click and drag to frame the field"
      : activeTool === "polygon"
        ? "Polygon mode: click points, double-click to finish"
        : "Choose a drawing tool from the panel";

  return (
    <>
      <MapHint active={Boolean(activeTool) || brushMode} message={hintMessage} />
      <FitToBounds coordinates={coordinates} />
    </>
  );
}

function NdviTileLayer({ tileUrl, bounds }) {
  const map = useMap();

  useEffect(() => {
    if (bounds?.length) {
      map.fitBounds(coordinatesToLatLngs(bounds), { padding: [24, 24] });
    }
  }, [bounds, map]);

  if (!tileUrl) {
    return null;
  }

  return <TileLayer url={tileUrl} opacity={0.7} zIndex={1000} />;
}

function SelectionModal({ isOpen, initialCoordinates, onClose, onSave }) {
  const [draftCoordinates, setDraftCoordinates] = useState(initialCoordinates ?? []);
  const [editorApi, setEditorApi] = useState(null);
  const [activeTool, setActiveTool] = useState(null);
  const [brushMode, setBrushMode] = useState(false);
  const [status, setStatus] = useState(
    initialCoordinates?.length ? "Existing selection loaded. Adjust it or save as-is." : "Choose a tool and draw the area.",
  );

  useEffect(() => {
    setDraftCoordinates(initialCoordinates ?? []);
  }, [initialCoordinates, isOpen]);

  useEffect(() => {
    setActiveTool(null);
    setBrushMode(false);
    setStatus(
      initialCoordinates?.length
        ? "Existing selection loaded. Adjust it or save as-is."
        : "Choose a tool and draw the area.",
    );
  }, [initialCoordinates, isOpen]);

  if (!isOpen) {
    return null;
  }

  const activeLabel = brushMode
    ? "Brush"
    : activeTool === "rectangle"
      ? "Rectangle"
      : activeTool === "polygon"
        ? "Polygon"
        : draftCoordinates.length >= 3
          ? "Saved draft"
          : "None";

  return (
    <div className="picker-overlay">
      <div className="picker-modal">
        <div className="picker-sidebar">
          <p className="section-kicker">Place picker</p>
          <h2>Select an area on the map</h2>
          <p className="picker-intro">
            This works like the example you shared: open a dedicated map, choose a tool,
            draw the region, and save it back to the analysis screen.
          </p>

          <div className="selection-meta">
            <span className="selection-chip">{activeLabel}</span>
            <span className="selection-chip muted">
              {draftCoordinates.length >= 3 ? `${draftCoordinates.length} boundary points ready` : "No area drawn yet"}
            </span>
          </div>

          <button
            className={`tool-button ${activeTool === "rectangle" ? "active" : ""}`}
            type="button"
            onClick={() => {
              setBrushMode(false);
              setActiveTool("rectangle");
              editorApi?.startRectangle();
            }}
          >
            Drag rectangle
          </button>
          <p className="tool-caption">Quickest way to capture a field or block.</p>

          <button
            className={`tool-button ${activeTool === "polygon" ? "active" : ""}`}
            type="button"
            onClick={() => {
              setBrushMode(false);
              setActiveTool("polygon");
              editorApi?.startPolygon();
            }}
          >
            Click polygon points
          </button>
          <p className="tool-caption">Use this when you need a precise field boundary.</p>

          <button
            className={`tool-button outline ${brushMode ? "active" : ""}`}
            type="button"
            onClick={() => {
              setBrushMode((current) => {
                const next = !current;
                setStatus(
                  next
                    ? "Brush mode active. Hold the mouse button and sketch the area."
                    : "Brush mode off. Choose rectangle or polygon to continue.",
                );
                return next;
              });
              setActiveTool(null);
            }}
          >
            {brushMode ? "Brush mode on" : "Enable brush mode"}
          </button>
          <p className="tool-caption">Freehand drawing, best with a mouse.</p>

          <button
            className="tool-button muted"
            type="button"
            onClick={() => {
              setActiveTool(null);
              setBrushMode(false);
              editorApi?.clearSelection();
            }}
          >
            Clear selection
          </button>

          <div className="card status-card">
            <p className="section-kicker">Status</p>
            <p>{status}</p>
          </div>

          <div className="picker-actions">
            <button className="tool-button muted" type="button" onClick={onClose}>
              Cancel
            </button>
            <button
              className="primary-button compact"
              type="button"
              onClick={() => onSave(draftCoordinates)}
              disabled={draftCoordinates.length < 3}
            >
              Save selected area
            </button>
          </div>
        </div>

        <div className="picker-map-shell">
          <MapContainer center={DEFAULT_CENTER} zoom={5} className="picker-map">
            <LayersControl position="topright">
              <LayersControl.BaseLayer checked name="Satellite">
                <TileLayer
                  attribution='Tiles &copy; <a href="https://www.esri.com/">Esri</a>'
                  url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                />
              </LayersControl.BaseLayer>
              <LayersControl.BaseLayer name="OpenStreetMap">
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
              </LayersControl.BaseLayer>
            </LayersControl>

            <SelectionEditor
              activeTool={activeTool}
              brushMode={brushMode}
              coordinates={draftCoordinates}
              onChange={setDraftCoordinates}
              onEditorReady={setEditorApi}
              onStatusChange={setStatus}
            />
          </MapContainer>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [selectedCoordinates, setSelectedCoordinates] = useState([]);
  const [ndviData, setNdviData] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);

  const selectedLatLngs = useMemo(
    () => (selectedCoordinates.length >= 3 ? coordinatesToLatLngs(selectedCoordinates) : []),
    [selectedCoordinates],
  );

  const handleAnalyze = async () => {
    if (selectedCoordinates.length < 3) {
      setError("Open the place picker and save a region before running NDVI.");
      return;
    }

    setIsLoading(true);
    setError("");

    try {
      const response = await fetch(`${API_BASE_URL}/api/ndvi`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coordinates: selectedCoordinates }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.detail || "Failed to generate NDVI.");
      }

      setNdviData(data);
    } catch (requestError) {
      setNdviData(null);
      setError(requestError.message || "Unable to reach the backend.");
    } finally {
      setIsLoading(false);
    }
  };

  const selectionSummary =
    selectedCoordinates.length >= 3
      ? `${selectedCoordinates.length} boundary points stored and ready for NDVI`
      : "No saved area yet";

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <p className="eyebrow">Sentinel-2 NDVI</p>
        <h1>Crop health map</h1>
        <p className="intro">
          Select a place on the map, save the area, then run NDVI analysis over the full zone.
          The picker flow now works more like a dedicated map tool instead of inline controls.
        </p>

        <button className="primary-button" onClick={handleAnalyze} disabled={isLoading}>
          {isLoading ? "Analyzing field..." : "Generate NDVI"}
        </button>

        <div className="card selection-card">
          <p className="section-kicker">Step 1</p>
          <h2>Select place</h2>
          <p>Open the place picker, draw the region, and save it back to the main screen.</p>
          <div className="selection-meta">
            <span className="selection-chip">
              {selectedCoordinates.length >= 3 ? "Area saved" : "No saved area"}
            </span>
            <span className="selection-chip muted">{selectionSummary}</span>
          </div>
          <button className="tool-button active" type="button" onClick={() => setPickerOpen(true)}>
            Open place picker
          </button>
          <p className="tool-caption">
            Use a larger satellite map in a dedicated modal, then save the selected area.
          </p>
        </div>

        <div className="card status-card">
          <p className="section-kicker">Step 2</p>
          <h2>Saved selection</h2>
          <p>
            {selectedCoordinates.length >= 3
              ? "A region is ready for analysis. You can reopen the picker to adjust it."
              : "No region saved yet. Open the place picker to select an area."}
          </p>
        </div>

        <div className="card">
          <p className="section-kicker">Step 3</p>
          <h2>How to use</h2>
          <p>1. Click Open place picker.</p>
          <p>2. Draw a rectangle, polygon, or brush outline on the map.</p>
          <p>3. Click Save selected area.</p>
          <p>4. Back on the main screen, click Generate NDVI.</p>
        </div>

        <div className="card legend">
          <h2>NDVI legend</h2>
          <div className="legend-row">
            <span className="swatch low"></span>
            <span>Low vegetation health</span>
          </div>
          <div className="legend-row">
            <span className="swatch medium"></span>
            <span>Moderate vegetation health</span>
          </div>
          <div className="legend-row">
            <span className="swatch high"></span>
            <span>High vegetation health</span>
          </div>
        </div>

        {error ? <div className="status error">{error}</div> : null}

        {ndviData ? (
          <div className="card results">
            <h2>Zone analysis</h2>
            <p>Date: {ndviData.acquisition_date}</p>
            <p>Cloud cover: {ndviData.cloud_cover.toFixed(2)}%</p>
            <p>Area: {ndviData.analysis.area_hectares} ha</p>
            <p>Mean NDVI: {ndviData.stats.mean}</p>
            <p>Min / Max: {ndviData.stats.min} / {ndviData.stats.max}</p>
            <p>
              Low health: {ndviData.analysis.health_distribution.low.percent}% (
              {ndviData.analysis.health_distribution.low.area_hectares} ha)
            </p>
            <p>
              Medium health: {ndviData.analysis.health_distribution.medium.percent}% (
              {ndviData.analysis.health_distribution.medium.area_hectares} ha)
            </p>
            <p>
              High health: {ndviData.analysis.health_distribution.high.percent}% (
              {ndviData.analysis.health_distribution.high.area_hectares} ha)
            </p>
          </div>
        ) : null}
      </aside>

      <main className="map-panel">
        <MapContainer center={DEFAULT_CENTER} zoom={5} className="map">
          <LayersControl position="topright">
            <LayersControl.BaseLayer checked name="OpenStreetMap">
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
            </LayersControl.BaseLayer>
            <LayersControl.BaseLayer name="Satellite">
              <TileLayer
                attribution='Tiles &copy; <a href="https://www.esri.com/">Esri</a>'
                url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
              />
            </LayersControl.BaseLayer>
          </LayersControl>

          {selectedLatLngs.length >= 3 ? (
            <Polygon pathOptions={{ color: "#2b6a34", weight: 2, fillOpacity: 0.1 }} positions={selectedLatLngs} />
          ) : null}
          <FitToBounds coordinates={ndviData?.bounds ?? selectedCoordinates} />
          <NdviTileLayer tileUrl={ndviData?.tile_url} bounds={ndviData?.bounds} />
        </MapContainer>
      </main>

      <SelectionModal
        isOpen={pickerOpen}
        initialCoordinates={selectedCoordinates}
        onClose={() => setPickerOpen(false)}
        onSave={(coordinates) => {
          setSelectedCoordinates(coordinates);
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
