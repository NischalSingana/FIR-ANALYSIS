"use client";

import { GoogleMap, useJsApiLoader, Marker } from "@react-google-maps/api";
import { useMemo } from "react";
import { GOOGLE_MAPS_LIBRARIES } from "@/lib/map-config";

interface MiniMapProps {
  lat: number;
  lng: number;
}

const containerStyle = {
  width: "100%",
  height: "100%",
};

export default function MiniMap({ lat, lng }: MiniMapProps) {
  const { isLoaded } = useJsApiLoader({
    id: "google-map-script",
    googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const center = useMemo(() => ({ lat, lng }), [lat, lng]);

  const mapOptions = useMemo(() => ({
    disableDefaultUI: true,
    zoomControl: true,
    streetViewControl: false,
    mapTypeControl: false,
    styles: [
        { elementType: "geometry", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.stroke", stylers: [{ color: "#242f3e" }] },
        { elementType: "labels.text.fill", stylers: [{ color: "#746855" }] },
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
            featureType: "water",
            elementType: "geometry",
            stylers: [{ color: "#17263c" }],
        },
    ]
  }), []);

  if (!isLoaded) {
    return (
        <div className="w-full h-64 bg-slate-800 animate-pulse rounded-xl border border-slate-700 flex items-center justify-center">
             <span className="text-slate-500">Loading Map...</span>
        </div>
    );
  }

  return (
    <div className="rounded-xl overflow-hidden border border-slate-700 h-64 w-full relative z-0">
       <GoogleMap
        mapContainerStyle={containerStyle}
        center={center}
        zoom={15}
        options={mapOptions}
       >
        <Marker position={center} />
       </GoogleMap>
    </div>
  );
}
