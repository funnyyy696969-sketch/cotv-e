import { useEffect, useRef, useState } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { Search, Loader2, X } from "lucide-react";
import { geocodePlace, type GeocodeResult } from "@/lib/cotve/osmClient";

interface Props {
  /** Called when a result is chosen: the point becomes the active emergency. */
  onPlace: (lat: number, lng: number) => void;
}

/**
 * Place search drawn on top of the map. Typing a name and picking a result
 * flies the map to that point (so far-away locations need no manual zooming)
 * and hands the coordinates to the caller, which places the active emergency
 * there. Geocoding is Nominatim/OpenStreetMap; failures are reported, never
 * replaced with a made-up location.
 */
export default function MapSearchBar({ onPlace }: Props) {
  const map = useMap();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  // keep map clicks/drags from firing while the user works in the search bar
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    L.DomEvent.disableClickPropagation(el);
    L.DomEvent.disableScrollPropagation(el);
  }, []);

  const run = async (raw: string) => {
    const q = raw.trim();
    if (q.length < 2) {
      setResults([]);
      setError("Type at least 2 characters.");
      setOpen(true);
      return;
    }
    setBusy(true);
    setError(null);
    const center = map.getCenter();
    const res = await geocodePlace({ query: q, near: { lat: center.lat, lng: center.lng } });
    setBusy(false);
    setOpen(true);
    if (!res.ok) {
      setResults([]);
      setError(`Place search failed: ${res.error}`);
      return;
    }
    setResults(res.results);
    if (res.results.length === 0) setError("No place matched that name in OpenStreetMap.");
  };

  const choose = (r: GeocodeResult) => {
    map.flyTo([r.lat, r.lng], 17, { duration: 0.9 });
    onPlace(r.lat, r.lng);
    setQuery(r.name);
    setResults([]);
    setOpen(false);
    setError(null);
  };

  return (
    <div ref={boxRef} className="absolute left-2 top-2 z-[1000] w-[min(22rem,calc(100%-1rem))]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void run(query);
        }}
        className="flex items-center gap-1 rounded-md border border-slate-400/70 bg-white/95 px-2 py-1 shadow-[0_1px_5px_rgba(15,23,42,0.25)] backdrop-blur"
      >
        <Search className="size-3.5 shrink-0 text-red-600" />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            if (error) setError(null);
          }}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder="Search a place, e.g. Majestic, Bengaluru"
          aria-label="Search a place on the map"
          className="min-w-0 flex-1 bg-transparent py-0.5 text-[12px] text-slate-800 outline-none placeholder:text-slate-400"
        />
        {busy && <Loader2 className="mr-1 size-3.5 shrink-0 animate-spin text-slate-500" />}
        {open && !busy && (results.length > 0 || error) && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setQuery("");
              setResults([]);
              setError(null);
            }}
            aria-label="Clear place search"
            className="mr-0.5 text-slate-400 hover:text-slate-700"
          >
            <X className="size-3.5" />
          </button>
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-red-600/90 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-red-600 disabled:opacity-60"
        >
          Go
        </button>
      </form>

      {open && (error || results.length > 0) && (
        <div className="mt-1 overflow-hidden rounded-md border border-slate-400/70 bg-white/97 text-slate-800 shadow-[0_2px_8px_rgba(15,23,42,0.25)] backdrop-blur">
          {error && <p className="px-2 py-1.5 text-[11px] text-red-600">{error}</p>}
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => choose(r)}
              className="block w-full border-t border-slate-200 px-2 py-1.5 text-left first:border-t-0 hover:bg-red-50"
            >
              <span className="block text-[12px] font-semibold text-slate-800">{r.name}</span>
              <span className="block text-[10px] text-slate-500">{r.context}</span>
              <span className="block font-mono text-[10px] text-slate-400">
                {r.lat.toFixed(5)}, {r.lng.toFixed(5)}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
