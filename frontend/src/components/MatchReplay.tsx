import { useEffect, useMemo, useState } from "react";

type Props = { home: string; away: string; homeGoals: number; awayGoals: number; matchId: string };
export function MatchReplay({home,away,homeGoals,awayGoals,matchId}:Props) {
  const events=useMemo(()=>{
    let seed=Array.from(matchId).reduce((n,c)=>Math.imul(n,31)+c.charCodeAt(0)|0,123);
    const goals=[...Array.from({length:homeGoals},()=>home),...Array.from({length:awayGoals},()=>away)];
    return goals.map((team,i)=>{seed=Math.imul(seed,1664525)+1013904223|0;return {minute:1+(seed>>>0)%89,team,i};}).sort((a,b)=>a.minute-b.minute||a.i-b.i);
  },[home,away,homeGoals,awayGoals,matchId]);
  const [minute,setMinute]=useState(0);
  const [playing,setPlaying]=useState(false);
  useEffect(()=>{
    if(!playing || minute>=90)return;
    const timer=window.setTimeout(()=>setMinute(m=>Math.min(90,m+5)),350);
    return ()=>window.clearTimeout(timer);
  },[playing,minute]);
  const visible=events.filter(e=>e.minute<=minute);
  return <section className="panel">
    <div className="panel-title">Reprise da partida <span>{minute===90?"Encerrada":minute+"′"}</span></div>
    <div className="scoreboard">
      <div>{home} × {away}</div>
      <div className="score" aria-label="Placar da reprise">{visible.filter(e=>e.team===home).length} : {visible.filter(e=>e.team===away).length}</div>
      <progress className="w-full max-w-xs accent-yellow-400" max={90} value={minute} aria-label="Tempo de jogo"/>
    </div>
    <div className="panel-body">
      <div className="flex flex-wrap gap-2">
        <button className="action" onClick={()=>{if(minute===90)setMinute(0);setPlaying(p=>minute===90||!p);}}>{minute===90?"Rever":playing?"Pausar":minute===0?"Assistir":"Continuar"}</button>
        <button className="secondary" onClick={()=>{setPlaying(false);setMinute(90);}}>Ver placar final</button>
      </div>
      <ul className="match-log mt-2" aria-label="Narração da reprise">
        {minute===90&&<li><time>90′</time>Fim de jogo.</li>}
        {[...visible].reverse().map(e=><li key={e.i}><time>{e.minute}′</time>Gol! {e.team} marca.</li>)}
        <li><time>0′</time>Início da partida.</li>
      </ul>
      <p className="muted text-xs mt-2">Reprise ilustrativa do placar calculado pelo servidor. Os minutos dos gols não são eventos do motor.</p>
    </div>
  </section>;
}
