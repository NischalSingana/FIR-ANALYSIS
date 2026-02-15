"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { API_BASE_URL } from "@/lib/api";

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
  const mapContainerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);
  const [mapData, setMapData] = useState<MapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [leafletLoaded, setLeafletLoaded] = useState(false);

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

  // Initialize map (client-side only)
  useEffect(() => {
    if (typeof window === "undefined") return;

    let isMounted = true;

    // Dynamically import Leaflet (SSR-safe)
    const initMap = async () => {
      const L = (await import("leaflet")).default;
      // @ts-expect-error - CSS import for side effects
      await import("leaflet/dist/leaflet.css");

      if (!isMounted) return;
      if (!mapContainerRef.current) return;
      if (mapRef.current) return; // Already initialized

      // Fix default marker icons
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      delete (L.Icon.Default.prototype as any)._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl:
          "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png",
        iconUrl:
          "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png",
        shadowUrl:
          "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
      });

      const map = L.map(mapContainerRef.current, {
        center: [16.5062, 80.648],
        zoom: 12,
        zoomControl: true,
        scrollWheelZoom: true,
      });

      // OpenStreetMap Tiles
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        maxZoom: 19,
      }).addTo(map);

      if (isMounted) {
        mapRef.current = map;
        setLeafletLoaded(true);
      } else {
        map.remove();
      }
    };

    initMap();

    return () => {
      isMounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Add markers when data + map are ready
  useEffect(() => {
    if (!mapRef.current || !mapData || !leafletLoaded) return;

    const addMarkers = async () => {
      const L = (await import("leaflet")).default;
      const map = mapRef.current;

      // Clear existing layers (except tile layer)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      map.eachLayer((layer: any) => {
        if (layer instanceof L.Marker || layer instanceof L.CircleMarker) {
          map.removeLayer(layer);
        }
      });

      if (mapData.data.length === 0) return;

      const bounds = L.latLngBounds([]);

      mapData.data.forEach((marker) => {
        const color = SEVERITY_COLORS[marker.severity] || "#6b7280";

        const circleMarker = L.circleMarker([marker.lat, marker.lng], {
          radius: marker.severity === "Fatal" ? 12 : marker.severity === "Grievous" ? 10 : 8,
          fillColor: color,
          color: "#1e293b",
          weight: 2,
          opacity: 1,
          fillOpacity: 0.8,
          className: 'cursor-pointer', // Standard Leaflet option for adding CSS class
        }).addTo(map);

        // Click handler -> Navigate to detail page
        circleMarker.on('click', () => {
            router.push(`/accidents/${marker.id}`);
        });

        // Hover tooltip (Popup acts as hover info if we set it to open on hover, but click is better for mobile/details)
        // Let's stick to click-for-details which is standard, but add a tooltip for quick info
        circleMarker.bindTooltip(`FIR #${marker.fir_number} (${marker.severity})`, {
            permanent: false,
            direction: 'top',
            offset: [0, -10],
            opacity: 0.9,
            className: 'accident-tooltip'
        });

        bounds.extend([marker.lat, marker.lng]);
      });

      // Fit map to show all markers
      if (mapData.data.length > 0) {
        map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
      }
    };

    addMarkers();
  }, [mapData, leafletLoaded, showHeatmap, router]);

  // Heatmap toggle
  useEffect(() => {
    if (!mapRef.current || !leafletLoaded || !showHeatmap) return;

    const addHeatmap = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/map/heatmap`);
        const heatData = await res.json();

        if (!heatData.data || heatData.data.length === 0) return;

        const L = (await import("leaflet")).default;

        // Simple heat visualization using circles
        heatData.data.forEach((point: [number, number, number]) => {
          const [lat, lng, intensity] = point;
          L.circle([lat, lng], {
            radius: 300 * intensity,
            fillColor: intensity > 0.7 ? "#ef4444" : intensity > 0.4 ? "#f59e0b" : "#3b82f6",
            fillOpacity: 0.3,
            stroke: false,
            interactive: false, // Heatmap layer shouldn't block clicks
          }).addTo(mapRef.current);
        });
      } catch (err) {
        console.error("Heatmap error:", err);
      }
    };

    addHeatmap();
  }, [showHeatmap, leafletLoaded]);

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
        <div
          ref={mapContainerRef}
          id="accident-map"
          style={{ height: "500px", width: "100%", background: "#1e293b" }}
        />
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
