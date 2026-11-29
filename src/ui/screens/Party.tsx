import { fmtDay } from '../../engine/core';
import { useGame, useMe } from '../../store';
import { PROGRAM_MEASURES } from '../../data/backgrounds';
import { PolPortrait, Stat, money, leanColor, knownRange } from '../components';
import { lean } from '../../engine/media';
import { ideoLabel } from '../../engine/ideology';

export default function Party() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, party, country } = ctx;
  if (!party) return <p className="muted">Tu n'as pas de parti.</p>;
  const members = Object.values(s.pols).filter((p) => p.partyId === party.id && p.alive && p.id !== pl.polId).sort((a, b) => b.notoriete - a.notoriete);
  const seats = country.chambers.map((ch) => ({ ch: ch.name, n: ch.groups.filter((g) => g.partyIds.includes(party.id)).reduce((a, g) => a + g.seats, 0) }));
  const program = party.program ?? [];
  const leader = party.leaderId ? s.pols[party.leaderId] : null;
  return (
    <div className="fadein">
      <div className="page-title">
        <div className="row" style={{ gap: 14 }}>
          <span style={{ width: 54, height: 54, borderRadius: 12, background: party.color, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 16, color: '#fff' }}>{party.short}</span>
          <div>
            <h1>{party.name}</h1>
            <div className="sub">{party.slogan ? `« ${party.slogan} » · ` : ''}{ideoLabel(party.ideo)}{leader ? ` · dirigé par ${leader.name}` : ''}</div>
          </div>
        </div>
      </div>
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card"><h3>Adhérents</h3><b style={{ fontSize: 26 }}>{party.members.toLocaleString('fr-FR')}</b></div>
        <div className="card"><h3>Trésorerie</h3><b style={{ fontSize: 26 }}>{money(party.treasury)}</b></div>
        <div className="card"><h3>Réseau d'élus</h3><b style={{ fontSize: 26 }}>{party.elus.toLocaleString('fr-FR')}</b><p className="tiny muted">signatures et relais locaux</p></div>
        <div className="card"><h3>Sièges</h3>{seats.map((x) => <div key={x.ch} className="small"><b>{x.n}</b> <span className="muted">{x.ch}</span></div>)}</div>
      </div>
      <div className="grid g2">
        <div className="card">
          <h3>Unité du parti</h3>
          <Stat label="Cohésion" v={party.cohesion} />
          <p className="tiny muted">Une cohésion basse provoque des frondes, des départs, et réduit tes parrainages.</p>
          <div className="sep" />
          <h3>Programme</h3>
          {party.created || party.leaderId === pl.polId ? (
            <div className="col" style={{ gap: 4 }}>
              {PROGRAM_MEASURES.map((m) => {
                const on = program.includes(m.id);
                return (
                  <button key={m.id} className={'pick' + (on ? ' on' : '')} style={{ minHeight: 36, padding: '6px 10px' }} onClick={() => dispatch({ t: 'program', measure: m.id, add: !on })}>
                    <span className="dot" style={{ background: leanColor(lean(m.ideo)) }} />
                    <span className="small">{m.label}</span>
                    {on && <span className="chip gold right">au programme</span>}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="muted small">Seul·e le/la chef·fe du parti peut modifier le programme. Prends le parti d'abord !</p>
          )}
        </div>
        <div className="card">
          <h3>Figures du parti ({members.length})</h3>
          {members.slice(0, 30).map((p) => {
            const k = pl.knowledge[p.id] ?? 20;
            return (
              <div key={p.id} className="li">
                <PolPortrait s={s} p={p} size={36} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <b className="small ellipsis" style={{ display: 'block' }}>{p.name}</b>
                  <div className="tiny muted ellipsis">{p.role}</div>
                </div>
                <div style={{ width: 170 }}>
                  <Stat label="Loyauté" v={p.stats.loyaute} range={knownRange(p.stats.loyaute, k)} />
                </div>
              </div>
            );
          })}
          {!members.length && <p className="muted small">Personne d'autre pour l'instant. Débauche des élus depuis l'Agenda !</p>}
        </div>
      </div>
      <div className="card" style={{ marginTop: 14 }}>
        <h3>Les courants du parti</h3>
        {!(party.currents ?? []).length && <p className="small muted">Le parti est encore trop petit pour avoir des courants (il en faut à partir de 800 adhérents).</p>}
        {(party.currents ?? []).map((c) => (
          <div key={c.id} className="li small">
            <b style={{ width: 170 }}>{c.name}</b>
            <span className="muted" style={{ width: 170 }}>{c.leaderId ? s.pols[c.leaderId]?.name : '—'}</span>
            <span style={{ width: 80 }}>{c.weight} % du parti</span>
            <div style={{ flex: 1 }}><Stat label="Humeur" v={Math.round(c.mood)} color={c.mood < 30 ? 'var(--red)' : c.mood > 65 ? 'var(--green)' : 'var(--gold2)'} /></div>
          </div>
        ))}
        <p className="tiny dim" style={{ marginTop: 6 }}>Tes lois et tes prises de position plaisent à certains courants et fâchent les autres. Un courant furieux peut faire sécession. {party.congressDay && party.congressDay > s.day ? `Prochain congrès le ${fmtDay(s, party.congressDay)}.` : ''}</p>
      </div>
    </div>
  );
}
