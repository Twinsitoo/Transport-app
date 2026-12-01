import "server-only";

/**
 * Géocodage et distance routière.
 * - Géocodage : Base Adresse Nationale (api-adresse.data.gouv.fr), gratuite et sans clé.
 * - Itinéraire : OpenRouteService si OPENROUTESERVICE_API_KEY est défini,
 *   sinon estimation (distance à vol d'oiseau × 1,3, 75 km/h de moyenne).
 */

export type GeoPoint = { label: string; city: string | null; lat: number; lng: number };
export type Route = { distanceKm: number; durationMin: number; source: "openrouteservice" | "estimation" };

export async function geocode(address: string): Promise<GeoPoint | null> {
  const q = address.trim();
  if (q.length < 3) return null;
  try {
    const res = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q)}&limit=1`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      features?: { geometry: { coordinates: [number, number] }; properties: { label: string; city?: string } }[];
    };
    const f = json.features?.[0];
    if (!f) return null;
    return {
      label: f.properties.label,
      city: f.properties.city ?? null,
      lat: f.geometry.coordinates[1],
      lng: f.geometry.coordinates[0],
    };
  } catch {
    return null;
  }
}

function haversineKm(a: GeoPoint, b: GeoPoint) {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export async function route(from: GeoPoint, to: GeoPoint): Promise<Route> {
  const key = process.env.OPENROUTESERVICE_API_KEY;
  if (key) {
    try {
      const res = await fetch("https://api.openrouteservice.org/v2/directions/driving-car", {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({ coordinates: [[from.lng, from.lat], [to.lng, to.lat]] }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) {
        const json = (await res.json()) as { routes?: { summary: { distance: number; duration: number } }[] };
        const s = json.routes?.[0]?.summary;
        if (s) {
          return {
            distanceKm: Math.round(s.distance / 100) / 10,
            durationMin: Math.round(s.duration / 60),
            source: "openrouteservice",
          };
        }
      }
    } catch {
      // repli sur l'estimation
    }
  }
  const km = Math.round(haversineKm(from, to) * 1.3);
  return { distanceKm: km, durationMin: Math.round((km / 75) * 60), source: "estimation" };
}
