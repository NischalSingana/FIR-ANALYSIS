"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import { GoogleMap, useJsApiLoader, Circle, HeatmapLayer } from "@react-google-maps/api";
import { API_BASE_URL } from "@/lib/api";
import { GOOGLE_MAPS_LIBRARIES } from "@/lib/map-config";

const containerStyle = {
  width: "100%",
  height: "500px",
};

const center = {
  lat: 16.60,
  lng: 80.45,
};

interface AccidentMarker {
  id: number;
  fir_number: string;
  severity: string;
  cause: string;
  incident_date: string;
  address: string;
  area: string;
  city: string;
  lat: number;
  lng: number;
  victim_count: number;
  fatality_count: number;
  confidence_score: number;
}

interface MapData {
  count: number;
  center: { lat: number; lng: number };
  data: AccidentMarker[];
}

const SEVERITY_COLORS: Record<string, string> = {
  Fatal: "#ef4444",
  Grievous: "#f59e0b",
  "Non-Fatal": "#3b82f6",
  Unknown: "#6b7280",
};

export default function AccidentMap() {
  const router = useRouter();
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [heatmapData, setHeatmapData] = useState<google.maps.visualization.WeightedLocation[]>([]);

  const { isLoaded, loadError } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  // Load data
  useEffect(() => {
    fetch(`${API_BASE_URL}/map/locations`)
      .then((res) => res.json())
      .then((data) => {
        setMapData(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Map data error:", err);
        setError("Failed to load map data");
        setLoading(false);
      });
  }, []);

  // Fetch heatmap data when toggled
  useEffect(() => {
    if (showHeatmap && heatmapData.length === 0) {
      fetch(`${API_BASE_URL}/map/heatmap`)
        .then((res) => res.json())
        .then((data) => {
            if (data.data && Array.isArray(data.data)) {
                 const points = data.data.map((point: [number, number, number]) => ({
                    location: new google.maps.LatLng(point[0], point[1]),
                    weight: point[2]
                }));
                setHeatmapData(points);
            }
        })
        .catch((err) => console.error("Heatmap error:", err));
    }
  }, [showHeatmap, heatmapData.length]);

  const onMarkerClick = useCallback((id: number) => {
    router.push(`/accidents/${id}`);
  }, [router]);

  const mapOptions = useMemo(() => ({
    styles: [
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
        {
          featureType: "administrative.locality",
          elementType: "labels.text.fill",
          stylers: [{ color: "#d59563" }],
        },
        {
          featureType: "poi",
          elementType: "labels.text.fill",
          stylers: [{ color: "#d59563" }],
        },
        {
          featureType: "poi.park",
          elementType: "geometry",
          stylers: [{ color: "#263c3f" }],
        },
        {
          featureType: "poi.park",
          elementType: "labels.text.fill",
          stylers: [{ color: "#6b9a76" }],
        },
        {
          featureType: "road",
          elementType: "geometry",
          stylers: [{ color: "#38414e" }],
        },
        {
          featureType: "road",
          elementType: "geometry.stroke",
          stylers: [{ color: "#212a37" }],
        },
        {
          featureType: "road",
          elementType: "labels.text.fill",
          stylers: [{ color: "#9ca5b3" }],
        },
        {
          featureType: "road.highway",
          elementType: "geometry",
          stylers: [{ color: "#746855" }],
        },
        {
          featureType: "road.highway",
          elementType: "geometry.stroke",
          stylers: [{ color: "#1f2835" }],
        },
        {
          featureType: "road.highway",
          elementType: "labels.text.fill",
          stylers: [{ color: "#f3d19c" }],
        },
        {
          featureType: "transit",
          elementType: "geometry",
          stylers: [{ color: "#2f3948" }],
        },
        {
          featureType: "transit.station",
          elementType: "labels.text.fill",
          stylers: [{ color: "#d59563" }],
        },
        {
          featureType: "water",
          elementType: "geometry",
          stylers: [{ color: "#17263c" }],
        },
        {
          featureType: "water",
          elementType: "labels.text.fill",
          stylers: [{ color: "#515c6d" }],
        },
        {
          featureType: "water",
          elementType: "labels.text.stroke",
          stylers: [{ color: "#17263c" }],
        },
      ],
      disableDefaultUI: false,
      zoomControl: true,
      streetViewControl: false, // Cleaner UI
      mapTypeControl: false,    // Cleaner UI
      fullscreenControl: true,
  }), []);

  if (loadError) {
    return <div className="text-red-500">Error loading maps</div>
  }

  return (
    <div className="space-y-4">
      {/* Controls */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-bold text-slate-200">
            Accident Hotspots — Vijayawada
          </h2>
          {mapData && (
            <span className="px-3 py-1 text-sm bg-slate-700 rounded-full text-slate-300">
              {mapData.count} locations
            </span>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowHeatmap(!showHeatmap)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              showHeatmap
                ? "bg-orange-500/20 text-orange-400 border border-orange-500/30"
                : "bg-slate-700 text-slate-300 hover:bg-slate-600"
            }`}
          >
            {showHeatmap ? "🔥 Heatmap ON" : "Heatmap OFF"}
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-6 text-sm">
        {Object.entries(SEVERITY_COLORS).map(([severity, color]) => (
          <div key={severity} className="flex items-center gap-2">
            <div
              className="w-3 h-3 rounded-full"
              style={{ backgroundColor: color }}
            />
            <span className="text-slate-400">{severity}</span>
          </div>
        ))}
        <span className="text-xs text-slate-500 ml-auto italic">Click marker for details</span>
      </div>

      {/* Map Container */}
      <div className="relative rounded-xl overflow-hidden border border-slate-700 shadow-2xl">
        {loading && (
          <div className="absolute inset-0 bg-slate-800 flex items-center justify-center z-10">
            <div className="flex items-center gap-3 text-slate-400">
              <div className="animate-spin w-5 h-5 border-2 border-slate-500 border-t-blue-500 rounded-full" />
              Loading map data...
            </div>
          </div>
        )}
        {error && (
          <div className="absolute inset-0 bg-slate-800 flex items-center justify-center z-10">
            <p className="text-red-400">{error}</p>
          </div>
        )}
        
        {isLoaded && (
            <GoogleMap
                mapContainerStyle={containerStyle}
                center={mapData?.center || center}
                zoom={10}
                options={mapOptions}
            >
                {/* Markers */}
                {!showHeatmap && mapData?.data.map((marker) => (
                    <Circle
                        key={marker.id}
                        center={{ lat: marker.lat, lng: marker.lng }}
                        radius={marker.severity === "Fatal" ? 120 : marker.severity === "Grievous" ? 80 : 50} 
                        options={{
                            strokeColor: "#1e293b",
                            strokeOpacity: 0.8,
                            strokeWeight: 2,
                            fillColor: SEVERITY_COLORS[marker.severity] || "#6b7280",
                            fillOpacity: 0.8,
                            clickable: true,
                        }}
                        onClick={() => onMarkerClick(marker.id)}
                    />
                ))}

                 {/* Heatmap */}
                 {showHeatmap && heatmapData.length > 0 && (
                    <HeatmapLayer
                        data={heatmapData}
                        options={{
                            radius: 30,
                            opacity: 0.6,
                        }}
                    />
                 )}
            </GoogleMap>
        )}
      </div>

      {/* Stats below map */}
      {mapData && mapData.data.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard
            label="Total Mapped"
            value={mapData.count}
            color="#3b82f6"
          />
          <StatCard
            label="Fatal"
            value={mapData.data.filter((d) => d.severity === "Fatal").length}
            color="#ef4444"
          />
          <StatCard
            label="Grievous"
            value={mapData.data.filter((d) => d.severity === "Grievous").length}
            color="#f59e0b"
          />
          <StatCard
            label="Non-Fatal"
            value={
              mapData.data.filter((d) => d.severity === "Non-Fatal").length
            }
            color="#10b981"
          />
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  color,
}: {
  label: string;
  value: number;
  color: string;
}) {
  return (
    <div className="bg-slate-800 rounded-xl p-4 border border-slate-700">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="text-2xl font-bold" style={{ color }}>
        {value}
      </p>
    </div>
  );
}
