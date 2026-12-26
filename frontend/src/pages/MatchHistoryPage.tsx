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
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const pageSize = 20;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    let cancelled = false;
    (async () => {
      try {
        const { data, pagination } = await getMatches(offset, pageSize);
        if (!cancelled) { setMatches(data); setTotal(pagination.total); }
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
  }, [offset]);

  if (loading) {
    return <p className="text-slate-600">Carregando partidas…</p>;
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
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-green-950">
            Histórico de partidas
          </h2>
          <p className="text-sm text-slate-600">
            {total} partidas registradas.
          </p>
        </div>
        <Link
          to="/simular"
          className="text-sm text-green-800 hover:text-green-700"
        >
          Nova simulação →
        </Link>
      </div>

      {matches.length === 0 ? (
        <p className="text-slate-600">
          Nenhuma partida ainda. Simule em{" "}
          <Link to="/simular" className="text-green-800 hover:underline">
            Simular
          </Link>
          .
        </p>
      ) : (
        <div className="overflow-x-auto rounded-sm border border-gray-300">
          <table className="min-w-full divide-y divide-gray-200 text-sm">
            <thead className="bg-white/80">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-700">
                  Data
                </th>
                <th className="px-3 py-2 text-left font-medium text-slate-700">
                  Partida
                </th>
                <th className="px-3 py-2 text-right font-medium text-slate-700">
                  Placar
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 bg-white/40">
              {matches.map((m) => (
                <tr key={m.id} className="hover:bg-white/50">
                  <td className="whitespace-nowrap px-3 py-2 text-slate-600">
                    {formatDate(m.simulatedAt)}
                  </td>
                  <td className="px-3 py-2 text-slate-800">
                    {m.homeTeam.name}{" "}
                    <span className="text-slate-600">vs</span> {m.awayTeam.name}
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-green-950">
                    {m.homeGoals} × {m.awayGoals}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {total > 0 && (
        <div className="flex items-center justify-between gap-2">
          <button className="rounded border border-gray-400 px-3 py-2 disabled:opacity-40" disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - pageSize))}>Anterior</button>
          <span className="text-sm text-slate-600">{offset + 1}–{Math.min(offset + pageSize, total)} de {total}</span>
          <button className="rounded border border-gray-400 px-3 py-2 disabled:opacity-40" disabled={offset + pageSize >= total}
            onClick={() => setOffset(offset + pageSize)}>Próxima</button>
        </div>
      )}
    </div>
  );
}
