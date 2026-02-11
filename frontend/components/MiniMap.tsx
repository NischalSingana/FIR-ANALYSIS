"use client";

import { useEffect, useRef } from "react";

interface MiniMapProps {
  lat: number;
  lng: number;
}

export default function MiniMap({ lat, lng }: MiniMapProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null);

  useEffect(() => {
    const initMap = async () => {
      // Check if map is already initialized on this container to prevent "Map container is already initialized" error
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (mapRef.current || (mapContainerRef.current as any)?._leaflet_id) {
          return;
      }

      const L = (await import("leaflet")).default;
      // @ts-expect-error - CSS import for side effects
      await import("leaflet/dist/leaflet.css");

      // Double check after await
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if (mapRef.current || (mapContainerRef.current as any)?._leaflet_id) {
        return; 
      }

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

      if (!mapContainerRef.current) return;

      const map = L.map(mapContainerRef.current, {
        center: [lat, lng],
        zoom: 15, // Zoomed in for detail view
        zoomControl: true,
        scrollWheelZoom: false, // Disable scroll zoom on mini map
        attributionControl: false, // Cleaner look
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
      }).addTo(map);

      // Add single marker
      L.marker([lat, lng]).addTo(map);

      mapRef.current = map;
    };

    initMap();

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [lat, lng]);

  return (
    <div className="rounded-xl overflow-hidden border border-slate-700 h-64 w-full relative z-0">
       <div ref={mapContainerRef} style={{ height: "100%", width: "100%", background: "#1e293b" }} />
    </div>
  );
}
