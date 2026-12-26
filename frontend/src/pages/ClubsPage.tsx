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
    return <p className="text-slate-600">Carregando clubes…</p>;
  }

  if (error) {
    return (
      <div className="rounded-sm border border-red-900 bg-red-50/40 p-4 text-red-800">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold text-green-950">Clubes</h2>
        <p className="text-sm text-slate-600">
          Selecione um clube para ver o elenco fictício usado na simulação.
        </p>
      </div>
      <ul className="panel divide-y divide-gray-200">
        {teams.map((t) => (
          <li key={t.id}>
            <Link
              to={`/clubes/${t.id}`}
              className="flex items-center justify-between gap-4 px-3 py-2 hover:bg-green-50"
            >
              <div className="flex items-center gap-3">
                <span className="font-medium text-green-950">{t.name}</span>
                <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-slate-700">
                  {t.shortName}
                </span>
              </div>
              <p className="text-sm text-slate-600">
                {t._count.players} jogadores
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
