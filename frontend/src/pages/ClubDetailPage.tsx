import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getPlayers, getTeam } from "../api/client";
import type { PlayerPosition, PlayerRow, TeamDetailResponse } from "../types/models";

const POSITION_LABEL: Record<PlayerPosition, string> = {
  GOALKEEPER: "Goleiro",
  DEFENDER: "Zagueiro / Lateral",
  MIDFIELDER: "Meio-campo",
  FORWARD: "Atacante",
};

export function ClubDetailPage() {
  const { teamId } = useParams<{ teamId: string }>();
  const [team, setTeam] = useState<TeamDetailResponse | null>(null);
  const [players, setPlayers] = useState<PlayerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!teamId) return;
    setLoading(true);
    setError(null);
    setTeam(null);
    setPlayers([]);
    let cancelled = false;
    (async () => {
      try {
        const [t, p] = await Promise.all([getTeam(teamId), getPlayers(teamId)]);
        if (!cancelled) {
          setTeam(t);
          setPlayers(p);
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : "Erro ao carregar clube");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [teamId]);

  if (!teamId) {
    return <p className="text-slate-600">Clube inválido.</p>;
  }

  if (loading || (team && team.id !== teamId)) {
    return <p className="text-slate-600">Carregando elenco…</p>;
  }

  if (error || !team) {
    return (
      <div className="rounded-sm border border-red-900 bg-red-50/40 p-4 text-red-800">
        {error ?? "Clube não encontrado."}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Link
        to="/"
        className="text-sm text-green-800 hover:text-green-700"
      >
        ← Voltar aos clubes
      </Link>
      <div>
        <h2 className="text-xl font-semibold text-green-950">{team.name}</h2>
        <p className="text-sm text-slate-600">
          Sigla {team.shortName} · {team._count.players} jogadores fictícios ·
          Atributos ATA / CRI / DEF (1–99).
        </p>
      </div>
      <div className="overflow-x-auto rounded-sm border border-gray-300">
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-white/80">
            <tr>
              <th className="px-3 py-2 text-left font-medium text-slate-700">
                Jogador
              </th>
              <th className="px-3 py-2 text-left font-medium text-slate-700">
                Posição
              </th>
              <th className="px-3 py-2 text-right font-medium text-slate-700">
                ATA
              </th>
              <th className="px-3 py-2 text-right font-medium text-slate-700">
                CRI
              </th>
              <th className="px-3 py-2 text-right font-medium text-slate-700">
                DEF
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200 bg-white/40">
            {players.map((p) => (
              <tr key={p.id} className="hover:bg-white/50">
                <td className="px-3 py-2 text-green-950">{p.name}</td>
                <td className="px-3 py-2 text-slate-700">
                  {POSITION_LABEL[p.position]}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                  {p.attack}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                  {p.creativity}
                </td>
                <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                  {p.defense}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
