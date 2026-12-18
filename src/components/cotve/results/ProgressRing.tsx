import { useEffect, useRef, useState } from "react";

/**
 * Reusable circular percentage indicator (SVG ring + centred value).
 *
 * The arc length is computed from the ACTUAL value every render
 * (stroke-dashoffset = circumference x (1 - value/100)) — never a static
 * circle. Values animate 0 -> value on mount/update; a null value renders the
 * neutral "N/A" state.
 */

export type RingTone = "excellent" | "good" | "moderate" | "attention" | "unavailable";

const TONES: Record<RingTone, { stroke: string; track: string; chip: string; label: string }> = {
  excellent: { stroke: "#059669", track: "#e7f5ef", chip: "bg-emerald-50 text-emerald-700", label: "Excellent" },
  good: { stroke: "#0284c7", track: "#e6f1fb", chip: "bg-sky-50 text-sky-700", label: "Good" },
  moderate: { stroke: "#d97706", track: "#fdf3e3", chip: "bg-amber-50 text-amber-700", label: "Moderate" },
  attention: { stroke: "#dc2626", track: "#fdeaea", chip: "bg-red-50 text-red-700", label: "Needs attention" },
  unavailable: { stroke: "#cbd5e1", track: "#f1f3f7", chip: "bg-slate-100 text-slate-500", label: "Not available" },
};

/** 90+ excellent, 75-89 good, 50-74 moderate, <50 needs attention. */
function ringTone(value: number | null | undefined): RingTone {
  if (value === null || value === undefined || !Number.isFinite(value)) return "unavailable";
  if (value >= 90) return "excellent";
  if (value >= 75) return "good";
  if (value >= 50) return "moderate";
  return "attention";
}

function formatPct(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return `${Number.isInteger(rounded) ? rounded.toFixed(0) : rounded.toFixed(1)}%`;
}

export function ProgressRing({
  value,
  title,
  subtitle,
  exact,
  inactiveReason,
  size = 156,
  stroke = 11,
  className = "",
}: {
  /** percentage 0-100, or null when the metric is unavailable */
  value: number | null;
  title: string;
  /** override for the status line (defaults to the colour-band label) */
  subtitle?: string;
  /** extra exact value shown under the ring, e.g. "Jw = 0.91" */
  exact?: string | null;
  /** why a null metric is unavailable (shown instead of a status label) */
  inactiveReason?: string;
  size?: number;
  stroke?: number;
  className?: string;
}) {
  const tone = ringTone(value);
  const palette = TONES[tone];
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const [shown, setShown] = useState(0);
  const frame = useRef<number | null>(null);

  useEffect(() => {
    if (value === null || !Number.isFinite(value)) return;
    const target = Math.max(0, Math.min(100, value));
    const reduce =
      typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || target === 0) {
      // still deferred: state updates inside an effect body would cascade renders
      frame.current = requestAnimationFrame(() => setShown(target));
      return () => {
        if (frame.current) cancelAnimationFrame(frame.current);
      };
    }
    const start = performance.now();
    const duration = 850;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(target * eased);
      if (p < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
    return () => {
      if (frame.current) cancelAnimationFrame(frame.current);
    };
  }, [value]);

  // a null / zero value always draws an empty ring, even before the deferred
  // state update lands
  const animated = value === null || value === 0 ? 0 : shown;
  const offset = circumference * (1 - animated / 100);
  const statusLabel = value === null ? (inactiveReason ?? "Not reported by this run") : (subtitle ?? palette.label);

  return (
    <div
      className={`flex h-full flex-col items-center justify-center rounded-[18px] border border-[#e8ebf0] bg-white px-4 py-5 text-center shadow-[0_4px_16px_rgba(16,24,40,0.04)] ${className}`}
    >
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${title}: ${value === null ? "not available" : formatPct(value)}`}>
          <title>{`${title}: ${value === null ? "not available" : formatPct(value)}`}</title>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={palette.track}
            strokeWidth={stroke}
          />
          <circle
            className="transition-[stroke] duration-300"
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={palette.stroke}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${circumference} ${circumference}`}
            strokeDashoffset={offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="font-semibold tracking-tight text-slate-900"
            style={{ fontSize: Math.round(size / 4.6) }}
          >
            {value === null ? "N/A" : formatPct(animated)}
          </span>
          {exact && <span className="mt-0.5 font-mono text-[10.5px] text-slate-400">{exact}</span>}
        </div>
      </div>
      <div className="mt-3 text-[13.5px] font-semibold leading-snug text-slate-800">{title}</div>
      <div className="mt-1.5 text-[11.5px] leading-snug text-slate-400">{statusLabel}</div>
    </div>
  );
}

export default ProgressRing;
