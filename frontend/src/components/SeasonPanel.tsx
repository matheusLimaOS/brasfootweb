import { useEffect, useState } from "react";
import type { CareerView, SeasonDetail } from "../types/models";
import { getSeasonHistory } from "../api/client";
import { money } from "./EconomyPanels";
import { positions } from "./TacticsBoard";
import { scoreLabel } from "./CompetitionPanels";
import { SavedMatch } from "./MatchCentre";

const eventLabels={RETIRED:"Aposentadoria",EXPIRED:"Fim de contrato",YOUTH:"Base",RENEWED:"Renovação"};
export function SeasonPanel({career,token,busy,action}:{career:CareerView;token:string;busy:boolean;action:(playerId?:string)=>Promise<void>}){
  const [mode,setMode]=useState<"summary"|"contracts"|"archive">("summary");
  const [selected,setSelected]=useState(0);
  const [detail,setDetail]=useState<SeasonDetail|null>(null);
  const [error,setError]=useState("");
  const [fixtureId,setFixtureId]=useState("");
  const [round,setRound]=useState(0);
  const [confirm,setConfirm]=useState("");
  const byId=new Map(career.teams.map(t=>[t.id,t.name]));
  const season=selected||career.history[0]?.season||0;
  useEffect(()=>{if(mode!=="archive"||!season)return;let alive=true;setDetail(null);setError("");setFixtureId("");setRound(0);getSeasonHistory(career.id,token,season).then(d=>{if(alive)setDetail(d);}).catch(e=>{if(alive)setError(e.message);});return()=>{alive=false;};},[career.id,token,season,mode]);
  const current=career.standings.find(s=>s.id===career.managedTeamId)!;
  const expiring=career.roster.filter(p=>p.contractUntil<=career.season&&!p.retirementPlanned);
  const retiring=career.roster.filter(p=>p.retirementPlanned);
  const ownedTitles=career.history.filter(h=>h.summary.champion.id===h.summary.managedTeamId).length;
  const cups=career.history.filter(h=>h.summary.cupChampion?.id===h.summary.managedTeamId).length;
  const chosen=career.roster.find(p=>p.id===confirm);
  const fixture=detail?.fixtures.find(f=>f.id===fixtureId);
  const currentEvents=career.rosterEvents.filter(e=>e.season===career.season);
  return <div className="space-y-3">
    <section className="panel"><div className="panel-title">Carreira do treinador <span>Temporada {career.season}</span></div>
      <div className="panel-body"><div className="grid grid-cols-3 gap-2 text-center mb-3">{[["Temporadas arquivadas",career.history.length],["Títulos de liga",ownedTitles],["Títulos de copa",cups]].map(([label,n])=><div key={label} className="bg-green-50 border border-gray-200 p-2"><b className="block text-2xl">{n}</b><span className="muted text-xs">{label}</span></div>)}</div>
      <div className="flex flex-wrap gap-2">{([["summary","Gestão da temporada"],["contracts","Contratos"],["archive","Histórico e resultados"]] as const).map(([key,label])=><button className={mode===key?"action":"secondary"} key={key} onClick={()=>{setMode(key);setConfirm("");}}>{label}</button>)}</div></div></section>
    {mode==="summary"&&<>
      <section className="panel"><div className="panel-title">{career.finished?"Encerramento da temporada":"Planejamento de elenco"}</div><div className="panel-body space-y-3">
        <p><b>{current.position}º</b> lugar na liga · {current.points} pontos{career.finished?" · Encerrada":""}</p>
        {career.finished&&<><p>Campeão da liga: <b>{career.champion?.name}</b></p>{career.cupChampion&&<p>Campeão da copa: <b>{career.cupChampion.name}</b></p>}</>}
        <div className="grid grid-cols-2 gap-2"><div className="border p-3"><b className="block text-xl">{expiring.length}</b> Contratos vencendo</div><div className="border p-3"><b className="block text-xl">{retiring.length}</b> Aposentadorias previstas</div></div>
        <button className="secondary" onClick={()=>setMode("contracts")}>Revisar contratos</button>
        {career.finished&&<div className="border border-green-700 bg-green-50 p-3 space-y-2"><h3 className="font-bold">Temporada {career.season+1}</h3><p className="text-sm">Os resultados serão arquivados. Aposentados e atletas sem contrato deixam o elenco, jovens chegam da base e o calendário recomeça.</p>
          {confirm==="next"?<div className="flex flex-wrap gap-2"><button className="action" disabled={busy} onClick={()=>{setConfirm("");void action();}}>Confirmar nova temporada</button><button className="secondary" onClick={()=>setConfirm("")}>Cancelar</button></div>:<button className="action" disabled={busy} onClick={()=>setConfirm("next")}>Iniciar temporada {career.season+1}</button>}
          </div>}
      </div></section>
      <section className="panel"><div className="panel-title">Movimentações do elenco <span>Temp. {career.season}</span></div>
        <div className="table-wrap"><table className="data-table"><thead><tr><th className="left">Jogador</th><th>Evento</th><th className="left">Detalhe</th></tr></thead><tbody>{currentEvents.map(e=><tr key={e.id}><td className="left">{e.playerName}</td><td>{eventLabels[e.type]}</td><td className="left">{e.description}</td></tr>)}</tbody></table></div>{!currentEvents.length&&<p className="panel-body muted">Nenhuma movimentação nesta temporada.</p>}</section>
    </>}
    {mode==="contracts"&&<section className="panel"><div className="panel-title">Contratos do elenco <span>Caixa: {money(career.finance.balance)}</span></div>
      <p className="panel-body text-sm muted">Renovações disponíveis quando restam até duas temporadas, incluindo a atual. A taxa é paga à vista, com reajuste salarial de 10%.</p>
      {chosen?.renewal&&<div className="panel-body bg-green-50 space-y-2"><b>Renovar {chosen.name}</b><p>Até temporada {chosen.renewal.contractUntil} · Salário {money(chosen.renewal.salary)} por rodada · Taxa {money(chosen.renewal.fee)}</p><div className="flex gap-2"><button className="action" disabled={busy} onClick={()=>{setConfirm("");void action(chosen.id);}}>Confirmar renovação</button><button className="secondary" onClick={()=>setConfirm("")}>Cancelar</button></div></div>}
      <div className="table-wrap"><table className="data-table"><thead><tr><th className="left">Jogador</th><th>Pos.</th><th>Idade</th><th>Até temp.</th><th>Salário</th><th>Situação</th><th>Ação</th></tr></thead><tbody>{[...career.roster].sort((a,b)=>a.contractUntil-b.contractUntil||Number(b.retirementPlanned)-Number(a.retirementPlanned)||a.name.localeCompare(b.name)).map(p=><tr key={p.id}><td className="left">{p.name}{p.joinedSeason>1&&<small className="muted"> · Base {p.joinedSeason}</small>}</td><td>{positions[p.position]}</td><td>{p.age}</td><td>{p.contractUntil}</td><td>{money(p.salary)}</td><td className={p.retirementPlanned||p.contractUntil<=career.season?"negative":""}>{p.retirementPlanned?"Aposentadoria":p.contractUntil<=career.season?"Vencendo":p.renewal?"Renovável":"Vigente"}</td><td>{p.renewal?<button className="secondary" disabled={busy||career.finance.balance<p.renewal.fee} onClick={()=>setConfirm(p.id)}>Renovar</button>:"—"}</td></tr>)}</tbody></table></div>

    </section>}
    {mode==="archive"&&<>
      <section className="panel"><div className="panel-title">Histórico de temporadas</div><div className="table-wrap"><table className="data-table"><thead><tr><th>Temp.</th><th className="left">Clube treinado</th><th>Pos.</th><th>Liga</th><th>Copa</th><th>Saldo final</th></tr></thead><tbody>{career.history.map(h=><tr key={h.season}><td><button className="player-link" onClick={()=>setSelected(h.season)}>{h.season}</button></td><td className="left">{h.summary.standings.find(s=>s.id===h.summary.managedTeamId)?.name}</td><td>{h.summary.standings.find(s=>s.id===h.summary.managedTeamId)?.position}º</td><td>{h.summary.champion.name}</td><td>{h.summary.cupChampion?.name??"—"}</td><td>{money(h.summary.balance)}</td></tr>)}</tbody></table></div>{!career.history.length&&<p className="panel-body muted">As temporadas concluídas aparecem aqui ao iniciar a próxima.</p>}</section>
      {error&&<p role="alert" className="alert">{error}</p>}
      {detail&&<><section className="panel"><div className="panel-title">Classificação final · Temporada {detail.season}</div><div className="table-wrap"><table className="data-table"><thead><tr><th>Pos.</th><th className="left">Clube</th><th>Pts</th><th>J</th><th>V</th><th>E</th><th>D</th><th>SG</th></tr></thead><tbody>{detail.summary.standings.map(s=><tr key={s.id} className={s.id===career.managedTeamId?"bg-green-100":""}><td>{s.position}</td><td className="left">{s.name}</td><td>{s.points}</td><td>{s.played}</td><td>{s.wins}</td><td>{s.draws}</td><td>{s.losses}</td><td>{s.goalDifference}</td></tr>)}</tbody></table></div></section>
      <section className="panel"><div className="panel-title">Artilharia histórica · Temporada {detail.season}</div><div className="table-wrap"><table className="data-table"><thead><tr><th>Comp.</th><th className="left">Jogador</th><th>Clube</th><th>Gols</th><th>Assist.</th></tr></thead><tbody>{["LEAGUE","CUP"].flatMap(comp=>detail.summary.rankings.filter(r=>r.competition===comp&&r.goals>0).sort((a,b)=>b.goals-a.goals||b.assists-a.assists).slice(0,5)).map(r=><tr key={r.playerId+r.teamId+r.competition}><td>{r.competition==="LEAGUE"?"Liga":"Copa"}</td><td className="left">{r.playerName}</td><td>{byId.get(r.teamId)}</td><td>{r.goals}</td><td>{r.assists}</td></tr>)}</tbody></table></div></section>
      <section className="panel"><div className="panel-title">Resultados arquivados</div><div className="panel-body"><label htmlFor="archive-round">Rodada</label> <select id="archive-round" className="field" value={round} onChange={e=>{setRound(Number(e.target.value));setFixtureId("");}}><option value={0}>Todas</option>{[...new Set(detail.fixtures.map(f=>f.round))].map(r=><option key={r} value={r}>{r}</option>)}</select></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Rod.</th><th>Comp.</th><th>Mandante</th><th>Placar</th><th>Visitante</th></tr></thead><tbody>{detail.fixtures.filter(f=>!round||f.round===round).map(f=><tr key={f.id}><td>{f.round}</td><td>{f.competition==="CUP"?"Copa":"Liga"}</td><td>{byId.get(f.homeTeamId)}</td><td><button className="player-link" onClick={()=>setFixtureId(f.id)}>{scoreLabel(f)}</button></td><td>{byId.get(f.awayTeamId)}</td></tr>)}</tbody></table></div></section>
      {fixture&&<SavedMatch careerId={career.id} token={token} fixture={fixture} home={byId.get(fixture.homeTeamId)??""} away={byId.get(fixture.awayTeamId)??""}/>}
      </>}
    </>}
  </div>;
}
