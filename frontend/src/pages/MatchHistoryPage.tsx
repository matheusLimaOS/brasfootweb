import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getMatches } from "../api/client";
import type { MatchRow } from "../types/models";

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function MatchHistoryPage() {
  const [matches, setMatches] = useState<MatchRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const data = await getMatches();
        if (!cancelled) setMatches(data);
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Erro ao carregar histórico");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <p className="text-slate-400">Carregando partidas…</p>;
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-white">
            Histórico de partidas
          </h2>
          <p className="text-sm text-slate-400">
            Últimas {matches.length} partidas registradas.
          </p>
        </div>
        <Link
          to="/simular"
          className="text-sm text-emerald-400 hover:text-emerald-300"
        >
          Nova simulação →
        </Link>
      </div>

      {matches.length === 0 ? (
        <p className="text-slate-400">
          Nenhuma partida ainda. Simule em{" "}
          <Link to="/simular" className="text-emerald-400 hover:underline">
            Simular
          </Link>
          .
        </p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-800">
          <table className="min-w-full divide-y divide-slate-800 text-sm">
            <thead className="bg-slate-900/80">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-300">
                  Data
                </th>
                <th className="px-3 py-2 text-left font-medium text-slate-300">
                  Partida
                </th>
                <th className="px-3 py-2 text-right font-medium text-slate-300">
                  Placar
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800 bg-slate-950/40">
              {matches.map((m) => (
                <tr key={m.id} className="hover:bg-slate-900/50">
                  <td className="whitespace-nowrap px-3 py-2 text-slate-400">
                    {formatDate(m.simulatedAt)}
                  </td>
                  <td className="px-3 py-2 text-slate-200">
                    {m.homeTeam.name}{" "}
                    <span className="text-slate-500">vs</span> {m.awayTeam.name}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-white">
                    {m.homeGoals} × {m.awayGoals}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
