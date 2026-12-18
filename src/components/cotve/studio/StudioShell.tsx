import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import {
  CircleDot,
  Grid3x3,
  History,
  Home,
  ListOrdered,
  PanelLeftClose,
  PanelLeftOpen,
  PenLine,
  Siren,
} from "lucide-react";
import { useSimStore } from "@/lib/cotve/store";

const SIDEBAR_KEY = "cotve.sidebar.collapsed";

const NAV = [
  { to: "/dashboard", label: "Dashboard", Icon: Home },
  { to: "/simulation", label: "Simulation", Icon: CircleDot },
  { to: "/results", label: "Results", Icon: ListOrdered },
  { to: "/history", label: "Run History", Icon: History },
  { to: "/database", label: "Database", Icon: Grid3x3 },
  { to: "/comparison", label: "Research comparison", Icon: PenLine },
];

const TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/simulation": "Simulation",
  "/results": "Results",
  "/history": "Simulation Run History",
  "/database": "Database",
  "/comparison": "Research comparison",
};

/** App shell: workspace sidebar + breadcrumb header, as in the studio layout. */
export default function StudioShell() {
  const { pathname } = useLocation();
  const title = TITLES[pathname] ?? "Dashboard";
  const status = useSimStore((s) => s.status);
  const running = status?.phase === "to-patient" || status?.phase === "pickup" || status?.phase === "to-hospital";
  // collapsible rail: keeps the choice so a reload does not undo it
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_KEY, collapsed ? "1" : "0");
    } catch {
      // storage unavailable (private mode): the rail still works this session
    }
  }, [collapsed]);

  return (
    <div className="flex min-h-screen flex-col bg-[#f6f7fb] text-slate-900 lg:flex-row">
      {/* ---------------- sidebar (desktop) ---------------- */}
      <aside
        className={`sticky top-0 hidden h-screen shrink-0 flex-col overflow-hidden border-r border-[#ebeef5] bg-[#fafafa] transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[78px]" : "w-[248px]"
        }`}
      >
        <div className={`flex items-center gap-3 pt-6 ${collapsed ? "flex-col px-2 pb-4" : "px-6 pb-8"}`}>
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-gradient-to-br from-[#ef4444] to-[#dc2626] shadow-[0_6px_16px_-4px_rgba(220,38,38,0.45)]">
            <Siren className="h-6 w-6 text-white" />
          </div>
          {!collapsed && (
            <div className="leading-tight">
              <div className="text-[19px] font-bold tracking-tight text-slate-900">CoTV-E</div>
              <div className="mt-0.5 text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Simulation studio
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={`flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 ${
              collapsed ? "" : "ml-auto"
            }`}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {!collapsed && (
          <div className="px-6 pb-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            Workspace
          </div>
        )}
        <nav className="flex flex-col gap-1 px-2">
          {NAV.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              title={collapsed ? label : undefined}
              aria-label={label}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl py-2.5 text-[13.5px] transition-colors ${
                  collapsed ? "justify-center px-0" : "px-3"
                } ${
                  isActive
                    ? "bg-[#fef2f2] font-semibold text-[#b91c1c]"
                    : "font-medium text-slate-500 hover:bg-slate-100/70 hover:text-slate-800"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={`h-[18px] w-[18px] shrink-0 ${isActive ? "text-[#dc2626]" : "text-slate-400"}`} />
                  {!collapsed && <span className="leading-snug">{label}</span>}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="mt-auto px-3 pb-3">
          {collapsed ? (
            <div
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-xl border border-[#eceef5] bg-white"
              title="Simulation engine · in-browser"
            >
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[#eceef5] bg-white px-4 py-3">
                <div className="flex items-center gap-2 text-[12px] font-medium text-slate-700">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                  </span>
                  Simulation engine
                </div>
                <div className="mt-1 pl-4 text-[11px] text-slate-400">In-browser · running locally</div>
              </div>
              <div className="mt-3 flex items-center justify-between px-1 text-[10px] text-slate-400">
                <span>CoTV-E</span>
                <span>Frontend preview</span>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* ---------------- content ---------------- */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-[#ebeef5] bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#ef4444] to-[#dc2626]">
              <Siren className="h-4 w-4 text-white" />
            </div>
            <span className="text-[14px] font-bold tracking-tight text-slate-900">CoTV-E</span>
          </div>
          <div className="hidden items-center gap-2 text-[13px] sm:flex">
            <span className="text-slate-400">Workspace</span>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-slate-800">{title}</span>
          </div>
          <div className="ml-auto flex items-center gap-3 sm:gap-5">
            <span className="flex items-center gap-2 text-[12px] text-slate-500">
              <span
                className={`h-2 w-2 rounded-full ${running ? "bg-emerald-500" : "bg-emerald-400"}`}
              />
              <span className="hidden sm:inline">{running ? "Simulation running" : "Engine ready"}</span>
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#fef2f2] text-[11px] font-semibold text-[#dc2626]">
              CE
            </div>
          </div>
        </header>

        {/* ---------------- nav strip (small screens) ---------------- */}
        <nav className="sticky top-16 z-20 flex gap-1 overflow-x-auto border-b border-[#ebeef5] bg-white px-3 py-2 lg:hidden">
          {NAV.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] ${
                  isActive
                    ? "bg-[#fef2f2] font-semibold text-[#b91c1c]"
                    : "font-medium text-slate-500"
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </NavLink>
          ))}
        </nav>

        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

/** Shared page header used by every studio page. */
export function PageHeading({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <div className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">{eyebrow}</div>
        <h1 className="mt-2 text-[24px] font-semibold leading-tight tracking-tight text-slate-900 sm:text-[30px]">{title}</h1>
        <p className="mt-1.5 max-w-2xl text-[13.5px] text-slate-500">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/** White rounded card used across the studio pages. */
export function Panel({
  title,
  subtitle,
  action,
  children,
  className = "",
  bodyClassName = "",
}: {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`rounded-2xl border border-[#eceef5] bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${className}`}>
      {(title || subtitle || action) && (
        <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-5 sm:px-6">
          <div>
            {title && <h2 className="text-[15px] font-semibold text-slate-800">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-[12px] text-slate-400">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      <div className={`px-4 pb-6 sm:px-6 ${title ? "" : "pt-6"} ${bodyClassName}`}>{children}</div>
    </section>
  );
}
