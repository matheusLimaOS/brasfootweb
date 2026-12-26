import type { Formation, PlayerPosition, CareerPlayer, Tactics } from "../types/models";
type Player = CareerPlayer;

export const positions = { GOALKEEPER: "GOL", DEFENDER: "DEF", MIDFIELDER: "MEI", FORWARD: "ATA" };
export const formations = {
  "4-3-3": [1,4,3,3], "4-4-2": [1,4,4,2], "3-5-2": [1,3,5,2],
} as const;
const order = Object.keys(positions) as PlayerPosition[];
export function skill(p: Player) {
  const factor=.65+.35*p.fitness/100;
  const a=Math.max(1,Math.round(p.attack*factor)), c=Math.max(1,Math.round(p.creativity*factor)), d=Math.max(1,Math.round(p.defense*factor));
  switch (p.position) {
    case "GOALKEEPER": return d*.9+c*.1;
    case "DEFENDER": return d*.75+c*.15+a*.1;
    case "MIDFIELDER": return c*.6+a*.2+d*.2;
    case "FORWARD": return a*.8+c*.15+d*.05;
  }
}
export function automatic(roster: Player[], formation: Formation = "4-3-3"): Tactics {
  return { formation, style:"balanced", lineup:order.flatMap((position,i)=>roster.filter(p=>p.position===position&&p.injuryRounds===0&&!p.suspended)
    .sort((a,b)=>skill(b)-skill(a)||(a.id<b.id?-1:a.id>b.id?1:0)).slice(0,formations[formation][i]).map(p=>p.id)) };
}
export function valid(roster: Player[], tactics: Tactics) {
  return tactics.lineup.length===11 && new Set(tactics.lineup).size===11 &&
    order.every((position,i)=>tactics.lineup.filter(id=>roster.find(p=>p.id===id&&p.injuryRounds===0&&!p.suspended)?.position===position).length===formations[tactics.formation][i]);
}
export function TacticsBoard({roster,tactics,onChange,disabled}:{roster:Player[];tactics:Tactics;onChange:(t:Tactics)=>void;disabled:boolean}) {
  const chosen=tactics.lineup.map(id=>roster.find(p=>p.id===id)).filter((p):p is Player=>!!p);
  const reserves=roster.filter(p=>!tactics.lineup.includes(p.id));
  return <div className="panel">
    <div className="panel-title">Prancheta tática <span>{tactics.formation}</span></div>
    <div className="panel-body space-y-3">
      <div className="tactic-controls">
        <label>Formação<select aria-label="Formação" className="field" disabled={disabled} value={tactics.formation} onChange={e=>onChange({...automatic(roster,e.target.value as Formation),style:tactics.style})}>
          {(Object.keys(formations) as Formation[]).map(f=><option key={f} disabled={automatic(roster,f).lineup.length!==11}>{f}</option>)}
        </select></label>
        <label>Estilo de jogo<select aria-label="Estilo de jogo" className="field" disabled={disabled} value={tactics.style} onChange={e=>onChange({...tactics,style:e.target.value as Tactics["style"]})}>
          <option value="balanced">Equilibrado</option><option value="attack">Ofensivo</option><option value="defense">Defensivo</option>
        </select></label>
      </div>
      <div className="tactics-grid">
        <div className="pitch" aria-label="Campo tático">
          <div className="center-circle"/><div className="penalty top"/><div className="penalty bottom"/>
          {[...order].reverse().map(position=><div className="pitch-line" key={position}>
            {chosen.filter(p=>p.position===position).map(p=><div className="pitch-player" key={p.id}><span className="shirt">{positions[p.position]}</span><span>{p.name} · {p.fitness}%</span></div>)}
          </div>)}
        </div>
        <div>
          <div className="flex justify-between items-center gap-1"><h3>Titulares</h3><button className="secondary text-xs" disabled={disabled} onClick={()=>onChange({...automatic(roster,tactics.formation),style:tactics.style})}>Automática</button></div>
          {chosen.map((p,i)=><label key={i} className="tactic-select"><span className="pos-label">{positions[p.position]}</span>
            <select aria-label={"Titular "+(i+1)+" "+positions[p.position]} className="field" disabled={disabled} value={p.id} onChange={e=>onChange({...tactics,lineup:tactics.lineup.map(id=>id===p.id?e.target.value:id)})}>
              {roster.filter(r=>r.position===p.position&&r.injuryRounds===0&&!r.suspended&&(r.id===p.id||!tactics.lineup.includes(r.id))).map(r=><option key={r.id} value={r.id}>{r.name} · {r.fitness}%</option>)}
            </select></label>)}
        </div>
      </div>
      <h3>Reservas ({reserves.length})</h3>
      <div className="flex flex-wrap gap-1">{reserves.map(p=><span className={"pos-label "+(p.injuryRounds||p.suspended?"negative":"")} key={p.id}>{positions[p.position]} · {p.name} · {p.injuryRounds?"Lesão "+p.injuryRounds+" rod.":p.suspended?"Suspenso":p.fitness+"%"}</span>)}</div>
      <p className="muted text-xs">Jogadores lesionados ou suspensos não podem ser escalados. Escalação e estilo aplicados ao próximo jogo. Alterar a formação redefine os titulares. Escolhas táticas ficam neste navegador até a partida.</p>
    </div>
  </div>;
}
