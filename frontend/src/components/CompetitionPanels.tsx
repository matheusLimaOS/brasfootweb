import {useMemo,useState} from "react";
import type {CareerView,CareerFixture,RankingRow} from "../types/models";
import {positions} from "./TacticsBoard";

export function roundLabel(career:CareerView,round:number){
  if(round<=career.leagueRounds)return "Rodada "+round;
  const left=career.totalRounds-round;
  return left===0?"Final":left===1?"Semifinais":left===2?"Quartas de final":left===3?"Oitavas de final":"Fase preliminar "+(round-career.leagueRounds);
}
export function scoreLabel(f:CareerFixture){
  if(f.homeGoals===null)return "×";
  return f.homeGoals+" × "+f.awayGoals+(f.homePenalties!==null?" ("+f.homePenalties+"–"+f.awayPenalties+" pên.)":"");
}
type RankKey="goals"|"assists"|"minutes"|"yellow"|"red";
const metrics:Record<RankKey,string>={goals:"Artilharia",assists:"Assistências",minutes:"Minutos",yellow:"Amarelos",red:"Vermelhos"};
export function RankingsPanel({career}:{career:CareerView}){
  const [competition,setCompetition]=useState("ALL"),[club,setClub]=useState("ALL"),[metric,setMetric]=useState<RankKey>("goals"),[search,setSearch]=useState("");
  const [limit,setLimit]=useState(20);
  const teams=new Map(career.teams.map(t=>[t.id,t.shortName]));
  const ranked=useMemo(()=>{
    const map=new Map<string,RankingRow&{clubs:Set<string>}>();
    for(const r of career.rankings.filter(r=>(competition==="ALL"||competition===r.competition)&&(club==="ALL"||club===r.teamId))){
      const existing=map.get(r.playerId);
      if(!existing){map.set(r.playerId,{...r,clubs:new Set([r.teamId])});continue;}
      existing.clubs.add(r.teamId);for(const key of ["matches","minutes","goals","assists","shots","yellow","red"] as const)existing[key]+=r[key];
    }
    return [...map.values()].sort((a,b)=>b[metric]-a[metric]||b.goals-a.goals||b.assists-a.assists||a.minutes-b.minutes||a.playerName.localeCompare(b.playerName)||a.playerId.localeCompare(b.playerId));
  },[career.rankings,competition,club,metric]);
  const rows=ranked.map((r,i)=>({...r,rank:i+1})).filter(r=>r.playerName.toLowerCase().includes(search.toLowerCase().trim()));
  const played=career.fixtures.filter(f=>f.homeGoals!==null&&(competition==="ALL"||competition===f.competition));
  const covered=played.filter(f=>f.engineVersion==="5").length;
  const leader=ranked[0];
  return <div className="space-y-3">
    <section className="panel"><div className="panel-title">Estatísticas da temporada <span>Temporada {career.season}</span></div>
      <div className="panel-body ranking-summary">
        <div><span>Jogos com relatório</span><b>{covered}/{played.length}</b></div>
        <div><span>Gols registrados</span><b>{ranked.reduce((n,p)=>n+p.goals,0)}</b></div>
        <div><span>Assistências</span><b>{ranked.reduce((n,p)=>n+p.assists,0)}</b></div>
      </div></section>
    <section className="panel"><div className="panel-title">{metrics[metric]} <span>{leader&&leader[metric]>0?leader.playerName+" · "+leader[metric]:"Sem registros"}</span></div><div className="panel-body space-y-2">
      <div className="stats-filters">
        <label>Competição<select aria-label="Competição" className="field" value={competition} onChange={e=>{setCompetition(e.target.value);setLimit(20);}}><option value="ALL">Todas</option><option value="LEAGUE">Liga</option>{career.cupEnabled&&<option value="CUP">Copa</option>}</select></label>
        <label>Clube<select aria-label="Clube" className="field" value={club} onChange={e=>{setClub(e.target.value);setLimit(20);}}><option value="ALL">Todos</option>{career.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <label>Jogador<input aria-label="Jogador" className="field" placeholder="Pesquisar nome" value={search} onChange={e=>{setSearch(e.target.value);setLimit(20);}}/></label>
      </div>
      <div className="career-tabs stats-tabs">{Object.entries(metrics).map(([key,name])=><button key={key} aria-pressed={metric===key} onClick={()=>{setMetric(key as RankKey);setLimit(20);}}>{name}</button>)}</div>
    </div><div className="table-wrap"><table className="data-table"><caption className="sr-only">Ranking de jogadores</caption><thead><tr>{["#","Jogador","Clube","J","MIN","G","AST","FIN","CA","CV"].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>{rows.slice(0,limit).map(r=><tr key={r.playerId} className={r.clubs.has(career.managedTeamId)?"managed":""}><td>{r.rank}</td><th scope="row" className="left">{r.playerName}</th><td>{[...r.clubs].map(id=>teams.get(id)).join(" / ")}</td><td>{r.matches}</td><td className={metric==="minutes"?"points":""}>{r.minutes}</td><td className={metric==="goals"?"points":""}>{r.goals}</td><td className={metric==="assists"?"points":""}>{r.assists}</td><td>{r.shots}</td><td className={metric==="yellow"?"points":""}>{r.yellow}</td><td className={metric==="red"?"points":""}>{r.red}</td></tr>)}</tbody></table></div>
    <div className="panel-body flex items-center justify-between gap-2"><small className="muted">{rows.length?Math.min(limit,rows.length)+" de "+rows.length+" atletas":"Nenhum registro encontrado."}</small>{rows.length>limit&&<button className="secondary" onClick={()=>setLimit(n=>n+20)}>Mostrar mais</button>}</div>
    {covered<played.length&&<p className="panel-body muted text-xs">Resultados legados sem relatórios permanecem na classificação, mas não geram gols individuais fictícios.</p>}
    </section>
    <section className="panel"><div className="panel-title">Controle disciplinar · meu clube</div><div className="table-wrap"><table className="data-table"><caption className="sr-only">Controle disciplinar</caption><thead><tr>{["Jogador","Pos.","Amarelos (ciclo)","Jogos de suspensão","Situação"].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{[...career.roster].sort((a,b)=>b.suspensionMatches-a.suspensionMatches||b.disciplineYellows-a.disciplineYellows||a.name.localeCompare(b.name)).map(p=><tr key={p.id}><th className="left" scope="row">{p.name}</th><td>{positions[p.position]}</td><td>{p.disciplineYellows}/3</td><td>{p.suspensionMatches}</td><td className={p.suspended?"negative":p.disciplineYellows===2?"yellow-card":""}>{p.suspended?"Suspenso":p.suspensionMatches?"Punição adiada":p.disciplineYellows===2?"Pendurado":"Regular"}</td></tr>)}</tbody></table></div><p className="panel-body muted text-xs">Três amarelos ou expulsão: um jogo de suspensão. Em caso de plantel insuficiente, a punição é adiada para preservar uma escalação legal.</p></section>
  </div>;
}

export function CompetitionsPanel({career,onMatch}:{career:CareerView;onMatch:(f:CareerFixture)=>void}){
  const [club,setClub]=useState(career.managedTeamId);
  const names=new Map(career.teams.map(t=>[t.id,t.name]));
  const current=career.standings.find(t=>t.id===club)!;
  const cup=career.fixtures.filter(f=>f.competition==="CUP");
  const rounds=Array.from({length:career.totalRounds-career.leagueRounds},(_,i)=>career.leagueRounds+i+1);
  const selected=career.fixtures.filter(f=>f.homeGoals!==null&&(f.homeTeamId===club||f.awayTeamId===club));
  const clubCup=cup.filter(f=>f.homeTeamId===club||f.awayTeamId===club);
  const eliminated=clubCup.some(f=>f.winnerTeamId&&f.winnerTeamId!==club);
  const cupStatus=!career.cupEnabled?"Não inscrito":career.cupChampion?.id===club?"Campeão":eliminated?"Eliminado":career.finished?"Encerrada":career.leagueFinished?"Classificado":"Aguardando liga";
  const teamResult=(f:CareerFixture)=>f.winnerTeamId?(f.winnerTeamId===club?"V":"D"):f.homeGoals===f.awayGoals?"E":(f.homeGoals!>f.awayGoals!?(f.homeTeamId===club?"V":"D"):(f.awayTeamId===club?"V":"D"));
  return <div className="space-y-3">
    <section className="panel"><div className="panel-title">Competições da temporada</div><div className="panel-body competition-cards">
      <div className="competition-card"><span className="competition-emblem">L</span><div><b>Liga Nacional</b><small>{career.teams.length} clubes · turno e returno</small><strong>{career.champion?"Campeão: "+career.champion.name:"Em disputa"}</strong><small>{Math.min(career.nextRound-1,career.leagueRounds)} de {career.leagueRounds} rodadas</small></div></div>
      <div className="competition-card"><span className="competition-emblem cup">C</span><div><b>Copa Nacional</b><small>{career.cupEnabled?"Mata-mata · jogo único":"Desativada neste save"}</small><strong>{career.cupChampion?"Campeão: "+career.cupChampion.name:career.cupEnabled?(career.leagueFinished?"Em disputa":"Após a liga"):"Não inscrito"}</strong><small>{career.cupEnabled?rounds.length+" fases · pênaltis em caso de empate":"Disponível em novas carreiras"}</small></div></div>
    </div></section>
    {career.cupEnabled&&<section className="panel"><div className="panel-title">Copa Nacional · fases eliminatórias</div><div className="cup-grid panel-body">{rounds.map(r=>{
      const matches=cup.filter(f=>f.round===r);
      const bye=r===rounds[0]&&career.leagueFinished?career.standings.filter(t=>!matches.some(f=>f.homeTeamId===t.id||f.awayTeamId===t.id)):[];
      return <div className="cup-stage" key={r}><h3>{roundLabel(career,r)} <span>{matches.length&&matches.every(f=>f.winnerTeamId)?"Concluída":matches.length?"Em disputa":"A definir"}</span></h3>
        {matches.length?matches.map(f=><button className="cup-tie" key={f.id} disabled={f.homeGoals===null} onClick={()=>onMatch(f)}><span className={f.winnerTeamId===f.homeTeamId?"cup-winner":""}>{names.get(f.homeTeamId)} <b>{f.homeGoals??"–"}</b></span><span className={f.winnerTeamId===f.awayTeamId?"cup-winner":""}>{names.get(f.awayTeamId)} <b>{f.awayGoals??"–"}</b></span>{f.homePenalties!==null&&<small>Pênaltis: {f.homePenalties} × {f.awayPenalties}</small>}</button>):<div className="cup-empty">Aguardando classificados</div>}
        {bye.length>0&&<div className="cup-byes"><b>Avançam direto</b>{bye.map(t=><span key={t.id}>{t.name}</span>)}</div>}
      </div>;})}</div><p className="panel-body muted text-xs">Mandos e confrontos definidos pela classificação da liga. Os classificados são reordenados a cada fase.</p></section>}
    <section className="panel"><div className="panel-title">Histórico esportivo · temporada {career.season}</div><div className="panel-body space-y-3"><label className="block text-sm">Clube<select aria-label="Clube" className="field" value={club} onChange={e=>setClub(e.target.value)}>{career.teams.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
      <div className="ranking-summary"><div><span>Posição na liga</span><b>{current.position}º</b></div><div><span>Pontos</span><b>{current.points}</b></div><div><span>Copa</span><strong>{cupStatus}</strong></div></div>
      <div className="history-form">{selected.slice(-10).map(f=><span key={f.id} title={names.get(f.homeTeamId)+" × "+names.get(f.awayTeamId)} className={"form-"+teamResult(f)}>{teamResult(f)}</span>)}</div>
    </div><div className="table-wrap"><table className="data-table"><caption className="sr-only">Histórico do clube</caption><thead><tr>{["Competição","Fase","Mandante","Placar","Visitante","Res."].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{[...selected].reverse().map(f=><tr key={f.id}><td>{f.competition==="CUP"?"Copa":"Liga"}</td><td>{roundLabel(career,f.round)}</td><td>{names.get(f.homeTeamId)}</td><td><button className="fixture-score" onClick={()=>onMatch(f)}>{scoreLabel(f)}</button></td><td>{names.get(f.awayTeamId)}</td><td className={"result-"+teamResult(f)}>{teamResult(f)}</td></tr>)}</tbody></table></div>{!selected.length&&<p className="panel-body muted text-sm">Nenhuma partida disputada.</p>}</section>
  </div>;
}
