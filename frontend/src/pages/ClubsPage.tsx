import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getTeams } from "../api/client";
import type { TeamSummary } from "../types/models";

export function ClubsPage() {
  const [teams, setTeams] = useState<TeamSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getTeams();
        if (!cancelled) setTeams(data);
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Erro ao carregar clubes");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <p className="text-slate-400">Carregando clubes…</p>;
  }

  if (error) {
    return (
      <div className="rounded-md border border-red-900 bg-red-950/40 p-4 text-red-200">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-white">Clubes</h2>
        <p className="text-sm text-slate-400">
          Selecione um clube para ver o elenco fictício usado na simulação.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {teams.map((t) => (
          <li key={t.id}>
            <Link
              to={`/clubes/${t.id}`}
              className="block rounded-lg border border-slate-800 bg-slate-900/60 p-4 transition hover:border-emerald-700 hover:bg-slate-900"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-white">{t.name}</span>
                <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                  {t.shortName}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-400">
                {t._count.players} jogadores
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
