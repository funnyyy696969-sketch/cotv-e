/**
 * Browser-side OpenStreetMap access via the public Overpass API.
 *
 * The app used to route these calls through Convex actions, which meant the
 * dispatch flow only worked while a Convex deployment was reachable from the
 * browser. Overpass sends `Access-Control-Allow-Origin: *`, so the same
 * queries can run directly from the client — no backend required.
 *
 * Two REAL sources are used: Overpass mirrors first (fast, purpose-built) and
 * the official OSM API bbox snapshot in parallel. Both return genuine
 * OpenStreetMap geometry. If neither answers, each function returns
 * { ok: false, error } and the dispatch flow reports it — no synthetic road
 * grid or fabricated hospital is ever substituted.
 */

import { parseMaxspeed } from "./units";

const OVERPASS_MIRRORS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
];

/** Official OpenStreetMap API. Used as the SECOND real-data source when every
 * Overpass mirror is unreachable/rate-limited: `GET /api/0.6/map?bbox=` returns
 * the actual OSM nodes, ways and relations for a small box, with CORS enabled.
 * Roads, hospitals, signals and buildings all come from that one real snapshot,
 * so they are guaranteed to agree with each other and with the map tiles. */
const OSM_API_MAP = "https://api.openstreetmap.org/api/0.6/map";

const ROAD_TYPES =
  "motorway|trunk|primary|secondary|tertiary|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link|residential|unclassified|living_street|service";

/** Parking aisles and drive-throughs are not emergency access roads. */
function isUsableServiceRoad(tags: Record<string, string>): boolean {
  return tags.service !== "parking_aisle" && tags.service !== "drive-through";
}

/** access=private/no (or motor_vehicle=private/no) ways stay on the map but
 * are never used as a through-route for the ambulance. */
function isPrivateAccess(tags: Record<string, string>): boolean {
  const access = (tags.access ?? "").toLowerCase();
  const motor = (tags.motor_vehicle ?? "").toLowerCase();
  return access === "private" || access === "no" || motor === "private" || motor === "no";
}

const LICENSE = "ODbL 1.0 — © OpenStreetMap contributors";
// Per-attempt ceiling: a mirror that queues/hangs must not stall the whole
// dispatch, so it is cycled quickly.
const ATTEMPT_TIMEOUT_MS = 6_000;
/** One pass over the mirrors: the OSM API snapshot runs in parallel as the
 * real-data fallback, so a slow mirror must not hold the dispatch hostage. */
const ATTEMPT_ROUNDS = 1;

/** Hard budget for one query group. When every mirror is saturated the
 * parallel OSM API snapshot answers instead of leaving the user staring at
 * "DISPATCHING…" for minutes. */
function withDeadline<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)} s`)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

export interface OverpassElement {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
  geometry?: { lat: number; lon: number }[];
  members?: { type: string; role: string; ref: number }[];
}

/** Try every mirror over two rounds; browsers set their own User-Agent. */
async function overpass(query: string): Promise<{ elements: OverpassElement[] }> {
  let lastErr: Error | null = null;
  for (let round = 0; round < ATTEMPT_ROUNDS; round++) {
    for (const url of OVERPASS_MIRRORS) {
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`Overpass HTTP ${res.status} (${new URL(url).host})`);
        return (await res.json()) as { elements: OverpassElement[] };
      } catch (e) {
        lastErr = e as Error;
        await new Promise((r) => setTimeout(r, 250));
      }
    }
  }
  throw lastErr ?? new Error("All Overpass endpoints failed");
}

export interface GeocodeResult {
  id: string;
  name: string;
  context: string;
  lat: number;
  lng: number;
}

/** ---------------- OSM API bbox snapshot (real data, CORS-enabled) ----------------
 *
 * `GET /api/0.6/map?bbox=left,bottom,right,top` returns every OSM element in a
 * small box as XML. It has no specialty tags filter, so one request yields the
 * road network, the signal nodes, the hospitals AND the building footprints
 * from the same snapshot. When Overpass is unreachable this is what keeps the
 * simulation on REAL OpenStreetMap roads instead of a synthetic grid.
 *
 * The endpoint rejects boxes over 50 000 elements; on that error the box is
 * retried smaller, and an honest error is returned if even that fails.
 */
export interface OsmBboxRoads {
  ways: {
    id: number;
    nodes: { id: number; lat: number; lng: number }[];
    oneway: boolean;
    type: string;
    maxspeed: number | null;
    maxspeedRaw?: string | null;
    maxspeedUnit?: "km/h" | "mph" | null;
    speedSource?: "osm" | "configurable-default" | "access-scenario";
    lanes: number | null;
    privateAccess?: boolean;
  }[];
  signals: { lat: number; lng: number }[];
  restrictions: { viaLat: number; viaLng: number; fromWay: number; toWay: number; restriction: string }[];
  source: "osm";
}

export interface OsmBboxHospitals {
  elements: { type: string; id: number; lat?: number; lng?: number; tags: Record<string, string> }[];
}

export interface OsmBboxSnapshot {
  roads: OsmBboxRoads;
  hospitals: OsmBboxHospitals["elements"];
  buildings: { id: number; ring: { lat: number; lng: number }[]; tags: Record<string, string> }[];
  meta: { elementCount: number; bbox: string; endpoint: string; license: string; fetchedAt: number };
}

const ROAD_TYPE_SET = new Set(ROAD_TYPES.split("|"));
const bboxCache = new Map<string, Promise<{ ok: true; snapshot: OsmBboxSnapshot } | { ok: false; error: string }>>();

function bboxKey(lat: number, lng: number, radiusM: number) {
  return `${lat.toFixed(3)}:${lng.toFixed(3)}:${Math.round(radiusM)}`;
}

function tagsOf(el: Element): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of Array.from(el.getElementsByTagName("tag"))) {
    const k = t.getAttribute("k");
    const v = t.getAttribute("v");
    if (k && v !== null) out[k] = v;
  }
  return out;
}

/** Fetch + parse one real OSM snapshot. Cached per rounded center/radius so a
 * dispatch costs at most one request for roads, hospitals and buildings. */
export function fetchOsmBboxSnapshot(args: { lat: number; lng: number; radiusM: number }) {
  const key = bboxKey(args.lat, args.lng, args.radiusM);
  const cached = bboxCache.get(key);
  if (cached) return cached;
  const p = loadOsmBbox(args).then((res) => {
    // never cache a failure: a transient outage must not poison the session
    if (!res.ok) bboxCache.delete(key);
    return res;
  }).catch((err) => {
    bboxCache.delete(key);
    return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
  });
  bboxCache.set(key, p);
  return p;
}

async function loadOsmBbox(args: { lat: number; lng: number; radiusM: number }) {
  let radius = args.radiusM;
  let lastErr = "OSM API request failed";
  for (let attempt = 0; attempt < 2; attempt++) {
    const dLat = radius / 111320;
    const dLng = radius / (111320 * Math.cos((args.lat * Math.PI) / 180));
    const bbox = `${(args.lng - dLng).toFixed(6)},${(args.lat - dLat).toFixed(6)},${(args.lng + dLng).toFixed(6)},${(args.lat + dLat).toFixed(6)}`;
    try {
      const res = await fetch(`${OSM_API_MAP}?bbox=${bbox}`, {
        headers: { Accept: "application/xml" },
        signal: AbortSignal.timeout(45_000),
      });
      if (!res.ok) {
        lastErr = `OpenStreetMap API HTTP ${res.status}`;
        if (radius > 350) { radius = Math.round(radius * 0.6); continue; }
        throw new Error(lastErr);
      }
      const xml = await res.text();
      const doc = new DOMParser().parseFromString(xml, "application/xml");
      if (doc.getElementsByTagName("parsererror").length > 0) throw new Error("OpenStreetMap API returned malformed XML");
      const root = doc.documentElement;
      const nodes = new Map<number, { lat: number; lng: number; tags: Record<string, string> }>();
      for (const n of Array.from(root.getElementsByTagName("node"))) {
        const id = Number(n.getAttribute("id"));
        const lat = Number(n.getAttribute("lat"));
        const lng = Number(n.getAttribute("lon"));
        if (!Number.isFinite(id) || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
        nodes.set(id, { lat, lng, tags: tagsOf(n) });
      }

      const ways: OsmBboxRoads["ways"] = [];
      const hospitals: OsmBboxSnapshot["hospitals"] = [];
      const buildings: OsmBboxSnapshot["buildings"] = [];
      for (const w of Array.from(root.getElementsByTagName("way"))) {
        const id = Number(w.getAttribute("id"));
        const refs = Array.from(w.getElementsByTagName("nd"))
          .map((nd) => Number(nd.getAttribute("ref")))
          .filter((r) => nodes.has(r));
        if (refs.length < 2) continue;
        const tags = tagsOf(w);
        const geometry = refs.map((r) => ({ id: r, ...nodes.get(r)! }));
        const amenity = tags.amenity;
        const healthcare = tags.healthcare;
        if (amenity === "hospital" || amenity === "clinic" || healthcare === "hospital" || healthcare === "clinic") {
          const lat = geometry.reduce((s, p) => s + p.lat, 0) / geometry.length;
          const lng = geometry.reduce((s, p) => s + p.lng, 0) / geometry.length;
          hospitals.push({ type: "way", id, lat, lng, tags });
        }
        if (tags.building) {
          buildings.push({ id, ring: geometry.map((p) => ({ lat: p.lat, lng: p.lng })), tags });
        }
        const highway = tags.highway;
        if (!highway || !ROAD_TYPE_SET.has(highway)) continue;
        if (highway === "service" && !isUsableServiceRoad(tags)) continue;
        const lanes = tags.lanes ? Number.parseInt(tags.lanes, 10) : null;
        const parsedSpeed = parseMaxspeed(tags.maxspeed);
        ways.push({
          id,
          nodes: geometry.map((p) => ({ id: p.id, lat: p.lat, lng: p.lng })),
          oneway: tags.oneway === "yes" || tags.oneway === "1" || tags.oneway === "true",
          type: highway,
          maxspeed: parsedSpeed.valueMps,
          maxspeedRaw: parsedSpeed.raw,
          maxspeedUnit: parsedSpeed.unit,
          speedSource: parsedSpeed.valueMps !== null ? ("osm" as const) : ("configurable-default" as const),
          lanes: Number.isFinite(lanes as number) ? (lanes as number) : null,
          privateAccess: isPrivateAccess(tags),
        });
      }

      const signals: { lat: number; lng: number }[] = [];
      for (const [nodeId, n] of nodes) {
        if (n.tags.highway === "traffic_signals") signals.push({ lat: n.lat, lng: n.lng });
        const amenity = n.tags.amenity;
        const healthcare = n.tags.healthcare;
        if (amenity === "hospital" || amenity === "clinic" || healthcare === "hospital" || healthcare === "clinic") {
          hospitals.push({ type: "node", id: nodeId, lat: n.lat, lng: n.lng, tags: n.tags });
        }
      }

      // real turn restrictions (relations with a via node)
      const restrictions: OsmBboxRoads["restrictions"] = [];
      for (const rel of Array.from(root.getElementsByTagName("relation"))) {
        const tags = tagsOf(rel);
        if (tags.type !== "restriction" || !tags.restriction?.startsWith("no_")) continue;
        let via: number | null = null;
        let from: number | null = null;
        let to: number | null = null;
        for (const m of Array.from(rel.getElementsByTagName("member"))) {
          const role = m.getAttribute("role");
          const ref = Number(m.getAttribute("ref"));
          if (role === "via" && m.getAttribute("type") === "node") via = ref;
          if (role === "from") from = ref;
          if (role === "to") to = ref;
        }
        const v = via !== null ? nodes.get(via) : undefined;
        if (!v || from === null || to === null) continue;
        restrictions.push({ viaLat: v.lat, viaLng: v.lng, fromWay: from, toWay: to, restriction: tags.restriction });
      }

      if (ways.length === 0) throw new Error("No routable OSM highways in this area");
      return {
        ok: true as const,
        snapshot: {
          roads: { ways, signals, restrictions, source: "osm" as const },
          hospitals,
          buildings,
          meta: {
            elementCount: nodes.size + ways.length,
            bbox,
            endpoint: "OpenStreetMap API 0.6 (bbox)",
            license: LICENSE,
            fetchedAt: Date.now(),
          },
        },
      };
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
      if (radius > 350) { radius = Math.round(radius * 0.6); continue; }
      return { ok: false as const, error: lastErr };
    }
  }
  return { ok: false as const, error: lastErr };
}

/**
 * Free-text place lookup via the public Nominatim geocoder, so a location can be
 * chosen by name instead of panning/zooming the map by hand. Results come
 * straight from OpenStreetMap; nothing is invented when the lookup fails.
 */
export async function geocodePlace(args: { query: string; near?: { lat: number; lng: number } }) {
  const query = args.query.trim();
  if (query.length < 2) return { ok: true as const, results: [] as GeocodeResult[] };
  const params = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "6",
    addressdetails: "1",
    "accept-language": "en",
  });
  // bias towards the study city without excluding the rest of the country
  if (args.near) {
    const d = 0.6;
    params.set(
      "viewbox",
      `${args.near.lng - d},${args.near.lat + d},${args.near.lng + d},${args.near.lat - d}`,
    );
  }
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${params.toString()}`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const rows = (await res.json()) as {
      place_id: number;
      lat: string;
      lon: string;
      name?: string;
      display_name?: string;
      type?: string;
    }[];
    const results: GeocodeResult[] = [];
    for (const row of rows) {
      const lat = Number.parseFloat(row.lat);
      const lng = Number.parseFloat(row.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue; // never invent a point
      const parts = (row.display_name ?? "").split(",");
      results.push({
        id: String(row.place_id),
        name: row.name?.trim() || parts[0]?.trim() || query,
        context: parts.slice(1).join(",").trim() || (row.type ?? ""),
        lat,
        lng,
      });
    }
    return { ok: true as const, results };
  } catch (err) {
    return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function searchHospitals(args: { lat: number; lng: number; radiusM: number }) {
  const { lat, lng, radiusM } = args;
  // started in parallel: the real OSM snapshot is the fallback source
  const bboxPromise = fetchOsmBboxSnapshot(args);
  try {
    const q = `[out:json][timeout:25];(
      node["amenity"~"^(hospital|clinic)$"](around:${radiusM},${lat},${lng});
      way["amenity"~"^(hospital|clinic)$"](around:${radiusM},${lat},${lng});
      node["healthcare"~"^(hospital|clinic)$"](around:${radiusM},${lat},${lng});
      way["healthcare"~"^(hospital|clinic)$"](around:${radiusM},${lat},${lng});
    );out center tags;`;
    const data = await withDeadline(overpass(q), 40_000, "Hospital query");
    const elements = data.elements.map((el) => ({
      type: el.type,
      id: el.id,
      lat: el.lat ?? el.center?.lat,
      lng: el.lon ?? el.center?.lon,
      tags: el.tags ?? {},
    }));
    return { ok: true as const, elements };
  } catch (err) {
    // REAL-DATA fallback: the official OSM API snapshot for the same box
    // (already in flight, started in parallel above).
    const snap = await bboxPromise;
    if (snap.ok) {
      return {
        ok: true as const,
        elements: snap.snapshot.hospitals.map((h) => ({
          type: h.type,
          id: h.id,
          lat: h.lat,
          lng: h.lng,
          tags: h.tags,
        })),
      };
    }
    const first = err instanceof Error ? err.message : String(err);
    return { ok: false as const, error: `${first}; ${snap.error}` };
  }
}

export async function fetchBuildings(args: { lat: number; lng: number; radiusM: number }) {
  const { lat, lng, radiusM } = args;
  const bboxPromise = fetchOsmBboxSnapshot(args);
  try {
    const q = `[out:json][timeout:30];way["building"](around:${radiusM},${lat},${lng});out geom tags;`;
    const data = await withDeadline(overpass(q), 45_000, "Building query");
    const buildings = data.elements
      .filter((el) => el.type === "way" && el.geometry && el.geometry.length >= 3)
      .map((el) => {
        const tags = el.tags ?? {};
        const heightM = tags.height ? Number.parseFloat(tags.height) : null;
        const levels = tags["building:levels"] ? Number.parseFloat(tags["building:levels"]) : null;
        return {
          id: el.id,
          ring: el.geometry!.map((pt) => ({ lat: pt.lat, lng: pt.lon })),
          building: tags.building ?? "yes",
          heightM: Number.isFinite(heightM as number) ? (heightM as number) : null,
          levels: Number.isFinite(levels as number) ? (levels as number) : null,
          name: tags.name ?? null,
        };
      })
      .filter((b) => b.ring.length >= 3);
    return {
      ok: true as const,
      buildings,
      meta: { count: buildings.length, fetchedAt: Date.now(), license: LICENSE, endpoint: "Overpass API" },
    };
  } catch (err) {
    const snap = await bboxPromise;
    if (snap.ok) {
      const buildings = snap.snapshot.buildings
        .filter((b) => b.ring.length >= 3)
        .map((b) => {
          const heightM = b.tags.height ? Number.parseFloat(b.tags.height) : null;
          const levels = b.tags["building:levels"] ? Number.parseFloat(b.tags["building:levels"]) : null;
          return {
            id: b.id,
            ring: b.ring,
            building: b.tags.building ?? "yes",
            heightM: Number.isFinite(heightM as number) ? (heightM as number) : null,
            levels: Number.isFinite(levels as number) ? (levels as number) : null,
            name: b.tags.name ?? null,
          };
        });
      return {
        ok: true as const,
        buildings,
        meta: { count: buildings.length, fetchedAt: Date.now(), license: LICENSE, endpoint: snap.snapshot.meta.endpoint },
      };
    }
    const first = err instanceof Error ? err.message : String(err);
    return { ok: false as const, error: `${first}; ${snap.error}` };
  }
}

export async function fetchRoads(args: { lat: number; lng: number; radiusM: number }) {
  const { lat, lng, radiusM } = args;
  // In flight in parallel with Overpass: whichever real source answers first is
  // used. This keeps a dispatch responsive even when mirrors are rate-limited.
  const bboxPromise = fetchOsmBboxSnapshot(args);
  try {
    const q = `[out:json][timeout:30];(
      way["highway"~"^(${ROAD_TYPES})$"](around:${radiusM},${lat},${lng});
      node["highway"="traffic_signals"](around:${radiusM},${lat},${lng});
    );out geom tags;`;
    const data = await withDeadline(overpass(q), 45_000, "Road network query");

    const signalCoords = new Set<string>();
    for (const el of data.elements) {
      if (el.type === "node" && el.lat !== undefined && el.lon !== undefined) {
        signalCoords.add(`${el.lat.toFixed(5)}:${el.lon.toFixed(5)}`);
      }
    }

    // real turn restrictions (relations) — an enhancement, absence is fine
    const restrictions: { viaLat: number; viaLng: number; fromWay: number; toWay: number; restriction: string }[] = [];
    try {
      const qRel = `[out:json][timeout:25];relation["type"="restriction"]["restriction"~"^no_"](around:${radiusM},${lat},${lng});out body;`;
      const relData = await withDeadline(overpass(qRel), 15_000, "Turn-restriction query");
      const viaNodeIds: number[] = [];
      const parsed: { viaRef: number; from: number; to: number; restriction: string }[] = [];
      for (const el of relData.elements) {
        if (el.type !== "relation" || !el.members) continue;
        const restriction = el.tags?.restriction;
        if (!restriction || !restriction.startsWith("no_")) continue;
        const via = el.members.find((m) => m.type === "node" && m.role === "via");
        const from = el.members.find((m) => m.type === "way" && m.role === "from");
        const to = el.members.find((m) => m.type === "way" && m.role === "to");
        if (!via || !from || !to) continue;
        viaNodeIds.push(via.ref);
        parsed.push({ viaRef: via.ref, from: from.ref, to: to.ref, restriction });
      }
      if (viaNodeIds.length > 0) {
        const nodeData = await withDeadline(
          overpass(`[out:json][timeout:25];node(id:${viaNodeIds.join(",")});out body;`),
          15_000,
          "Restriction-node query",
        );
        const coords = new Map<number, { lat: number; lng: number }>();
        for (const el of nodeData.elements) {
          if (el.type === "node" && el.lat !== undefined && el.lon !== undefined) {
            coords.set(el.id, { lat: el.lat, lng: el.lon });
          }
        }
        for (const p of parsed) {
          const c = coords.get(p.viaRef);
          if (c) restrictions.push({ viaLat: c.lat, viaLng: c.lng, fromWay: p.from, toWay: p.to, restriction: p.restriction });
        }
      }
    } catch {
      // restrictions are optional
    }

    const ways = data.elements
      .filter((el) => el.type === "way" && el.geometry && el.geometry.length >= 2)
      .filter((el) => {
        const tags = el.tags ?? {};
        return tags.highway !== "service" || isUsableServiceRoad(tags);
      })
      .map((el) => {
        const tags = el.tags ?? {};
        const lanes = tags.lanes ? Number.parseInt(tags.lanes, 10) : null;
        const parsedSpeed = parseMaxspeed(tags.maxspeed);
        return {
          id: el.id,
          nodes: el.geometry!.map((pt, i) => ({ id: i, lat: pt.lat, lng: pt.lon })),
          oneway: tags.oneway === "yes" || tags.oneway === "1",
          type: tags.highway ?? "residential",
          maxspeed: parsedSpeed.valueMps,
          maxspeedRaw: parsedSpeed.raw,
          maxspeedUnit: parsedSpeed.unit,
          speedSource: parsedSpeed.valueMps !== null ? ("osm" as const) : ("configurable-default" as const),
          lanes: Number.isFinite(lanes as number) ? lanes : null,
          privateAccess: isPrivateAccess(tags),
        };
      });

    if (ways.length === 0) throw new Error("No routable ways in range");

    return {
      ok: true as const,
      network: {
        ways,
        signals: [...signalCoords].map((k) => {
          const [la, lo] = k.split(":").map(Number);
          return { lat: la, lng: lo };
        }),
        restrictions,
        source: "osm" as const,
      },
      meta: {
        osmSignalNodes: signalCoords.size,
        turnRestrictions: restrictions.length,
        fetchedAt: Date.now(),
        license: LICENSE,
        endpoint: "Overpass API",
      },
    };
  } catch (err) {
    // SECOND real source: official OSM API bbox snapshot. Same real roads,
    // hospitals and signals — the simulation stays on actual OSM geometry.
    const snap = await bboxPromise;
    if (snap.ok) {
      return {
        ok: true as const,
        network: snap.snapshot.roads,
        meta: {
          osmSignalNodes: snap.snapshot.roads.signals.length,
          turnRestrictions: snap.snapshot.roads.restrictions.length,
          fetchedAt: snap.snapshot.meta.fetchedAt,
          license: snap.snapshot.meta.license,
          endpoint: snap.snapshot.meta.endpoint,
        },
      };
    }
    const first = err instanceof Error ? err.message : String(err);
    return { ok: false as const, error: `${first}; ${snap.error}` };
  }
}
