"use client";

import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { Fragment, useEffect, useMemo, useState } from "react";
import { CircleMarker, MapContainer, Marker, Polyline, TileLayer, Tooltip, useMap } from "react-leaflet";
import type { MapMission } from "@/lib/data/dashboard-compute";
import { formatDateTime } from "@/lib/format";
import { MISSION_STATUS } from "@/lib/status";
import { cn } from "@/lib/utils";

/** Suit le thème clair/sombre (classe .dark sur <html>). */
function useIsDark() {
  const [dark, setDark] = useState(true);
  useEffect(() => {
    const root = document.documentElement;
    const update = () => setDark(root.classList.contains("dark"));
    update();
    const obs = new MutationObserver(update);
    obs.observe(root, { attributes: true, attributeFilter: ["class"] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** Cadre la carte sur l'ensemble des trajets affichés. */
function FitBounds({ missions }: { missions: MapMission[] }) {
  const map = useMap();
  useEffect(() => {
    const pts = missions.flatMap((m) => [
      [m.from.lat, m.from.lng],
      [m.to.lat, m.to.lng],
    ]) as [number, number][];
    if (pts.length) map.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 9 });
  }, [map, missions]);
  return null;
}

function truckIcon(late: boolean) {
  const color = late ? "var(--danger)" : "var(--transport)";
  return L.divIcon({
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<span style="position:relative;display:grid;place-items:center;width:30px;height:30px">
      <span style="position:absolute;inset:0;border-radius:9999px;background:${color};opacity:.25;animation:ping 1.8s cubic-bezier(0,0,.2,1) infinite"></span>
      <span style="display:grid;place-items:center;width:24px;height:24px;border-radius:9999px;background:${color};box-shadow:0 0 0 2px var(--viz-surface),0 4px 14px -2px ${color}">
        <svg xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#0b1120" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>
      </span></span>`,
  });
}

export default function MissionsMap({ missions }: { missions: MapMission[] }) {
  const dark = useIsDark();
  const icons = useMemo(() => ({ ok: truckIcon(false), late: truckIcon(true) }), []);

  return (
    // La classe de thème est portée par le conteneur : MapContainer ne relit pas className après le montage.
    <div className={cn("missions-map h-full w-full", dark && "missions-map--dark")}>
      <MapContainer
        center={[46.6, 2.5]}
        zoom={5}
        scrollWheelZoom={false}
        className="h-full w-full rounded-xl"
        style={{ background: "var(--viz-surface)" }}
        attributionControl
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        />
        <FitBounds missions={missions} />
        {missions.map((m) => {
          const color = m.late ? "var(--danger)" : "var(--transport)";
          return (
            <Fragment key={m.id}>
              <Polyline
                positions={[
                  [m.from.lat, m.from.lng],
                  [m.to.lat, m.to.lng],
                ]}
                pathOptions={{ color, weight: 2, opacity: 0.7, dashArray: m.position ? undefined : "6 6" }}
              />
              <CircleMarker
                center={[m.from.lat, m.from.lng]}
                radius={5}
                pathOptions={{ color, weight: 2, fillColor: "var(--viz-surface)", fillOpacity: 1 }}
              >
                <Tooltip direction="top">Départ · {m.from.city}</Tooltip>
              </CircleMarker>
              <CircleMarker
                center={[m.to.lat, m.to.lng]}
                radius={5}
                pathOptions={{ color, weight: 2, fillColor: color, fillOpacity: 1 }}
              >
                <Tooltip direction="top">Arrivée · {m.to.city}</Tooltip>
              </CircleMarker>
              {m.position && (
                <Marker position={[m.position.lat, m.position.lng]} icon={m.late ? icons.late : icons.ok}>
                  <Tooltip direction="top" offset={[0, -14]}>
                    <div className="space-y-0.5 text-xs">
                      <p className="font-semibold">
                        Mission #{m.number} · {MISSION_STATUS[m.status].label}
                        {m.late ? " · en retard" : ""}
                      </p>
                      <p>
                        {m.from.city} → {m.to.city}
                      </p>
                      {m.driver && <p>Chauffeur : {m.driver}</p>}
                      {m.client && <p>Client : {m.client}</p>}
                      {m.eta && <p>Livraison prévue : {formatDateTime(m.eta)}</p>}
                    </div>
                  </Tooltip>
                </Marker>
              )}
            </Fragment>
          );
        })}
      </MapContainer>
    </div>
  );
}
