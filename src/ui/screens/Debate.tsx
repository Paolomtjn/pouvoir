import { useState } from 'react';
import { useGame, useMe } from '../../store';
import { buildDebate, DEBATE_TACTICS, lean } from '../../engine/media';
import { THEME_BY_ID } from '../../data/themes';
import { PolPortrait, leanColor, Bar } from '../components';

export default function Debate() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const { s, pl, pol } = ctx;
  const m = pl.inbox.find((x) => x.kind === 'debate' && !x.resolved);
  const [picks, setPicks] = useState<{ stance: string; tactic: string }[]>([]);
  const [result, setResult] = useState<any>(null);
  const [shown, setShown] = useState(0);
  if (!m && !result) return <p className="muted">Aucun débat prévu pour l'instant.</p>;
  const rivals: string[] = m?.ref?.p?.rivals ?? result?.rivals ?? [];
  const plan = buildDebate(s, pl, rivals);
  const round = picks.length;
  const cur = plan.themes[round];
  const th = cur ? THEME_BY_ID[cur] : null;

  const choose = async (st: string, tac: string) => {
    const next = [...picks, { stance: st, tactic: tac }];
    setPicks(next);
    if (next.length === plan.themes.length) {
      const r = await dispatch({ t: 'debate', rivalId: rivals.join(','), picks: next, themes: plan.themes });
      setResult({ ...r.data, rivals });
      setShown(0);
      const id = setInterval(() => setShown((x) => {
        if (x >= (r.data?.rounds?.length ?? 0)) clearInterval(id);
        return x + 1;
      }), 1100);
    }
  };

  return (
    <div className="fadein" style={{ maxWidth: 940, margin: '0 auto' }}>
      <div className="row" style={{ marginBottom: 18, gap: 14 }}>
        <PolPortrait s={s} p={pol} size={64} />
        <h1 style={{ fontSize: 26 }}>VS</h1>
        {rivals.map((r) => <PolPortrait key={r} s={s} p={s.pols[r]} size={64} />)}
        <div className="right">
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>Débat télévisé · en direct</div>
          <b>{rivals.map((r) => s.pols[r].name).join(', ')}</b>
        </div>
      </div>
      {!result && th && (
        <RoundPicker key={round} round={round} total={plan.themes.length} themeId={cur} onPick={choose} />
      )}
      {!result && !th && <p className="muted">Les caméras se rallument…</p>}
      {result && (
        <div>
          {result.rounds?.slice(0, shown).map((r: any, k: number) => (
            <div key={k} className="card fadein" style={{ marginBottom: 10, borderColor: r.win === true ? 'var(--green)' : r.win === false ? 'var(--red)' : 'var(--line)' }}>
              <div className="row"><b>{r.theme}</b><span className={'chip right ' + (r.win === true ? 'green' : r.win === false ? 'red' : '')}>{r.text}</span></div>
              <p className="small" style={{ marginTop: 6 }}>🎤 Toi : {r.me}</p>
              <p className="small muted">🎤 {r.rival}</p>
            </div>
          ))}
          {shown > (result.rounds?.length ?? 0) && (
            <div className="card hl fadein">
              <h3>Sondage flash : qui a été le plus convaincant ?</h3>
              {Object.entries(result.verdict as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([id, v]) => (
                <div key={id} className="resbar" style={{ gridTemplateColumns: '200px 1fr 50px' }}>
                  <b>{s.pols[id].name}</b>
                  <Bar v={v} color={id === pol.id ? 'var(--gold)' : '#64748b'} h={16} />
                  <b className="num">{v} %</b>
                </div>
              ))}
              <button className="btn primary" style={{ marginTop: 12 }} onClick={() => setTab('accueil')}>Quitter le plateau</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RoundPicker({ round, total, themeId, onPick }: { round: number; total: number; themeId: string; onPick: (stance: string, tactic: string) => void }) {
  const th = THEME_BY_ID[themeId];
  const [st, setSt] = useState<string | null>(null);
  return (
    <div className="fadein">
      <div className="card" style={{ marginBottom: 12 }}>
        <span className="chip gold">Thème {round + 1} / {total}</span>
        <h2 style={{ fontSize: 22, margin: '10px 0 4px' }}>{th.name}</h2>
        <p className="muted">{th.questions[0]}</p>
      </div>
      {!st ? (
        <>
          <p className="small muted" style={{ marginBottom: 8 }}>1. Ta position :</p>
          {th.stances.slice().sort((a, b) => lean(a.ideo) - lean(b.ideo)).map((x) => (
            <button key={x.id} className="answer" onClick={() => setSt(x.id)}>
              <span className="lean" style={{ background: leanColor(lean(x.ideo)) }} />
              <span className="body"><b>{x.label}</b><span className="small muted" style={{ display: 'block' }}>« {x.quote} »</span></span>
              <span />
            </button>
          ))}
        </>
      ) : (
        <>
          <p className="small muted" style={{ marginBottom: 8 }}>2. Ta tactique face à ton adversaire :</p>
          <div className="grid g2">
            {DEBATE_TACTICS.map((t) => (
              <button key={t.id} className="choice" onClick={() => onPick(st, t.id)}>
                <div><div className="t">{t.label}</div><div className="tiny muted">{t.desc}</div></div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
