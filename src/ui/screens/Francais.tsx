// 2M-01 huit Français, 2L-01 les prix du quotidien, 2M-07 le moral par génération, 2M-02 les micro-trottoirs.
import { useMe } from '../../store';
import { PERSONAS, personaQuote, prices, moralByGen } from '../../engine/vie';
import { Gauge } from './Dashboard';
import { fmtDay } from '../../engine/core';

export default function Francais() {
  const ctx = useMe()!;
  const { s, pl } = ctx;
  const pr = prices(s);
  const mg = moralByGen(s, pl);
  const micro = pl.inbox.filter((m) => m.role === 'Micro-trottoir').slice(0, 3);
  return (
    <div className="fadein">
      <div className="page-title"><div><h1>Les Français</h1><div className="sub">Huit Français inventés te suivent toute la partie. Ils réagissent à ce que tu fais, avec leurs mots.</div></div></div>
      <div className="grid g4" style={{ marginBottom: 14 }}>
        {PERSONAS.map((p) => {
          const q = personaQuote(s, pl, p);
          return (
            <div key={p.id} className="card">
              <div className="row"><span style={{ fontSize: 26 }}>{q.mood > 0.15 ? '😊' : q.mood < -0.15 ? '😠' : '😐'}</span><div><b>{p.name}, {p.age} ans</b><div className="tiny muted">{p.job}, {p.place}</div></div></div>
              <p className="small" style={{ marginTop: 8 }}>« {q.text} »</p>
            </div>
          );
        })}
      </div>
      <div className="grid g3">
        <div className="card">
          <h3>Les prix du quotidien</h3>
          {pr.map((x) => <div key={x.id} className="stat"><span className="muted">{x.name}</span><span /><b className="num">{x.v.toFixed(x.v < 10 ? 2 : 0).replace('.', ',')} €</b></div>)}
          <p className="tiny dim" style={{ marginTop: 6 }}>Ils bougent avec l'inflation et le pétrole. Les journalistes peuvent te demander le prix d'une baguette en direct…</p>
        </div>
        <div className="card">
          <h3>Le moral par génération</h3>
          <div className="grid g3" style={{ gap: 6 }}>
            <Gauge label="Jeunes" v={mg.jeunes} />
            <Gauge label="Actifs" v={mg.actifs} />
            <Gauge label="Retraités" v={mg.retraites} />
          </div>
        </div>
        <div className="card">
          <h3>Derniers micro-trottoirs</h3>
          {!micro.length && <p className="small muted">Après chaque grande annonce, des passants donnent leur avis.</p>}
          {micro.map((m) => <div key={m.id} style={{ marginBottom: 8 }}><b className="tiny gold">{fmtDay(s, m.day)} · {m.subject.replace('Micro-trottoir : ', '')}</b><p className="tiny pre">{m.body.split('\n').slice(2).join('\n')}</p></div>)}
        </div>
      </div>
    </div>
  );
}
