import { NavLink, Outlet } from "react-router-dom";

const linkClass = ({ isActive }: { isActive: boolean }) =>
  [
    "rounded-md px-3 py-2 text-sm font-medium transition",
    isActive
      ? "bg-emerald-600 text-white"
      : "text-slate-300 hover:bg-slate-800 hover:text-white",
  ].join(" ");

export function AppLayout() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-800 bg-slate-900/80">
        <div className="mx-auto flex max-w-5xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-wide text-emerald-400">
              Brasfoot Web
            </p>
            <h1 className="text-lg font-semibold text-white">Sprint 1 — Simulação</h1>
          </div>
          <nav className="flex flex-wrap gap-2">
            <NavLink to="/" className={linkClass} end>
              Clubes
            </NavLink>
            <NavLink to="/simular" className={linkClass}>
              Simular
            </NavLink>
            <NavLink to="/historico" className={linkClass}>
              Histórico
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
