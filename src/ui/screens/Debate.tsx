import { useEffect, useState, lazy, Suspense } from 'react';
import { useGame, useMe } from '../../store';
import { buildDebate, DEBATE_TACTICS, lean, OPENINGS, CLOSINGS } from '../../engine/media';
import { pvpKey } from '../../engine/sim';
import { DEBATE_FORMATS } from '../../engine/debats';
import DebateCombat from '../DebateCombat';
import { THEME_BY_ID } from '../../data/themes';
import { PolPortrait, leanColor, Bar, visible } from '../components';

const DuelStudio = lazy(() => import('../three/Avatar3D').then((m) => ({ default: m.DuelStudio })));

export default function Debate() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const { s, pl, pol } = ctx;
  const mOpen = pl.inbox.find((x) => x.kind === 'debate' && !x.resolved);
  const m = mOpen ?? pl.inbox.find((x) => x.kind === 'debate' && x.day === s.day);
  const [picks, setPicks] = useState<{ stance: string; tactic: string }[]>([]);
  const [opening, setOpening] = useState<string | null>(null);
  const [closing, setClosing] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);
  const [shown, setShown] = useState(0);
  // contre l'ordinateur, le débat se joue comme un combat ; on garde l'écran ouvert jusqu'au résultat
  const [fightId, setFightId] = useState<string | null>(null);
  const rivals: string[] = m?.ref?.p?.rivals ?? result?.rivals ?? [];
  const final = !!m?.ref?.p?.final || !!result?.final;
  const format: string | undefined = m?.ref?.p?.format ?? result?.format;
  const F = format ? DEBATE_FORMATS[format] : undefined;
  const other = rivals.length === 1 ? s.players.find((o) => o.id !== pl.id && o.polId === rivals[0]) : undefined;
  const slot: any = other ? s.pvp?.[pvpKey(s, pol.id, other.polId)] : undefined;
  const pvpRes = slot?.results?.[pl.id];
  const waiting = !!other && !!slot?.[pl.id] && !pvpRes;
  // le résultat du débat entre joueurs arrive quand l'autre a joué
  useEffect(() => {
    if (pvpRes && !result) reveal({ ...pvpRes, rivals, final });
  }, [!!pvpRes]);
  const fightMsg = pl.inbox.find((x) => x.id === (fightId ?? (mOpen && !other ? mOpen.id : '')));
  if (fightMsg) {
    if (!fightId) setTimeout(() => setFightId(fightMsg.id), 0);
    return <DebateCombat key={fightMsg.id} m={fightMsg} />;
  }
  if (!mOpen && !result && !pvpRes) return <p className="muted">Aucun débat prévu pour l'instant.</p>;
  const plan = buildDebate(s, pl, rivals, final, format);
  const round = picks.length;
  const cur = plan.themes[round];
  const th = cur ? THEME_BY_ID[cur] : null;
  const needOpening = final && !opening;
  const needClosing = final && round >= plan.themes.length && !closing;

  function reveal(data: any) {
    setResult(data);
    setShown(0);
    const id = setInterval(() => setShown((x) => {
      if (x >= (data?.rounds?.length ?? 0)) clearInterval(id);
      return x + 1;
    }), 1100);
  }
  const submit = async (all: { stance: string; tactic: string }[], close: string | null) => {
    const r = await dispatch({ t: 'debate', rivalId: rivals.join(','), picks: all, themes: plan.themes, opening: opening ?? undefined, closing: close ?? undefined });
    if (r.data?.pending) return;
    reveal({ ...r.data, rivals, final, format });
  };
  const choose = async (st: string, tac: string) => {
    const next = [...picks, { stance: st, tactic: tac }];
    setPicks(next);
    if (next.length === plan.themes.length && !final) submit(next, null);
  };
  const shownRound = result ? result.rounds?.[Math.min(shown, (result.rounds?.length ?? 1)) - 1] : null;
  const speaking: 'a' | 'b' | null = result ? (shownRound ? (shownRound.win === false ? 'b' : 'a') : null) : th && !needOpening ? 'a' : null;
  const rp = rivals[0] ? s.pols[rivals[0]] : null;

  return (
    <div className="fadein" style={{ maxWidth: 940, margin: '0 auto' }}>
      {rp ? (
        <div style={{ marginBottom: 14 }}>
          <Suspense fallback={<div style={{ height: 300 }} />}>
            <DuelStudio a={pol.avatar} b={rp.avatar} colorA={visible(s.parties[pol.partyId ?? '']?.color ?? '#d4af37')} colorB={visible(s.parties[rp.partyId ?? '']?.color ?? '#64748b')} speaking={speaking} />
          </Suspense>
          <div className="row" style={{ marginTop: 8 }}>
            <b>{pol.name}</b>
            <span className="tiny gold" style={{ margin: '0 auto', textTransform: 'uppercase', letterSpacing: '.12em' }}>{final ? 'Le grand débat d\'entre-deux-tours · 17 millions de téléspectateurs' : F ? `${F.nom} · ${F.media} · ${F.audience}` : 'Débat télévisé · en direct'}</span>
            <b>{rp.name}{rivals.length > 1 ? ` et ${rivals.length - 1} autre${rivals.length > 2 ? 's' : ''}` : ''}</b>
          </div>
        </div>
      ) : (
        <div className="row" style={{ marginBottom: 18, gap: 14 }}>
          <PolPortrait s={s} p={pol} size={64} />
          <h1 style={{ fontSize: 26 }}>VS</h1>
          {rivals.map((r) => <PolPortrait key={r} s={s} p={s.pols[r]} size={64} />)}
          <div className="right">
            <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>Débat télévisé · en direct</div>
            <b>{rivals.map((r) => s.pols[r].name).join(', ')}</b>
          </div>
        </div>
      )}
      {other && !result && !waiting && <p className="small gold" style={{ marginBottom: 10 }}>🎮 Ton adversaire est l'autre joueur : ses vrais choix comptent. Le résultat tombe quand vous avez joué tous les deux.</p>}
      {waiting && !result && (
        <div className="card hl center">
          <h3>Tes réponses sont prêtes</h3>
          <p className="muted">On attend que {s.pols[other!.polId].name} ({other!.pseudo}) termine son débat. Le résultat s'affichera ici pour vous deux.</p>
        </div>
      )}
      {!result && !waiting && mOpen && picks.length === 0 && !opening && (
        <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 8 }}>
          <button className="btn sm ghost" data-confirm title="Double-clique pour confirmer" onClick={async () => { const r = await dispatch({ t: 'debate_skip' }); useGame.getState().notify(r.text); setTab('accueil'); }}>Ne pas y aller (chaise vide)</button>
        </div>
      )}
      {!result && !waiting && needOpening && (
        <PhasePicker title="Ouverture : tes premiers mots" sub="La première minute donne le ton du débat." items={OPENINGS} onPick={setOpening} />
      )}
      {!result && !waiting && !needOpening && th && (
        <RoundPicker key={round} round={round} total={plan.themes.length} themeId={cur} onPick={choose} />
      )}
      {!result && !waiting && needClosing && (
        <PhasePicker title="Conclusion : le dernier mot" sub="Ce que les téléspectateurs retiendront en éteignant la télé." items={CLOSINGS} onPick={(id) => { setClosing(id); submit(picks, id); }} />
      )}
      {!result && !waiting && !th && !needClosing && !needOpening && <p className="muted">Les caméras se rallument…</p>}
      {result && <LiveCurve rounds={result.rounds ?? []} shown={shown} />}
      {result && (
        <div>
          {result.opening && <div className="card fadein" style={{ marginBottom: 10 }}><b>Ouverture</b> <span className="small muted">· {result.opening}</span></div>}
          {result.rounds?.slice(0, shown).map((r: any, k: number) => (
            <div key={k} className="card fadein" style={{ marginBottom: 10, borderColor: r.win === true ? 'var(--green)' : r.win === false ? 'var(--red)' : 'var(--line)' }}>
              <div className="row"><b>{r.theme}</b><span className={'chip right ' + (r.win === true ? 'green' : r.win === false ? 'red' : '')}>{r.text}</span></div>
              <p className="small" style={{ marginTop: 6 }}>🎤 Toi : {r.me}</p>
              <p className="small muted">🎤 {r.rival}</p>
            </div>
          ))}
          {shown > (result.rounds?.length ?? 0) && (
            <div className="card hl fadein">
              {result.closing && <p className="small muted" style={{ marginBottom: 8 }}>Ta conclusion : <b>{result.closing}</b></p>}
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

function PhasePicker({ title, sub, items, onPick }: { title: string; sub: string; items: { id: string; label: string; desc: string }[]; onPick: (id: string) => void }) {
  return (
    <div className="fadein">
      <div className="card" style={{ marginBottom: 12 }}>
        <span className="chip gold">Grand duel</span>
        <h2 style={{ fontSize: 22, margin: '10px 0 4px' }}>{title}</h2>
        <p className="muted">{sub}</p>
      </div>
      <div className="grid g3">
        {items.map((t) => (
          <button key={t.id} className="choice" onClick={() => onPick(t.id)}>
            <div><div className="t">{t.label}</div><div className="tiny muted">{t.desc}</div></div>
          </button>
        ))}
      </div>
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

/** I-14 · la courbe des réactions du public, en direct pendant le débat. */
function LiveCurve({ rounds, shown }: { rounds: { win: boolean | null }[]; shown: number }) {
  const pts: number[] = [50];
  let v = 50;
  rounds.slice(0, shown).forEach((r, i) => {
    for (let k = 0; k < 6; k++) {
      v += (r.win === true ? 2.2 : r.win === false ? -2.2 : 0) + Math.sin(i * 7 + k * 3) * 2.5;
      v = Math.max(5, Math.min(95, v));
      pts.push(v);
    }
  });
  const W = 600;
  const H = 90;
  const n = Math.max(2, rounds.length * 6 + 1);
  const path = pts.map((p, i) => `${(i / (n - 1)) * W},${H - (p / 100) * H}`).join(' ');
  return (
    <div className="card" style={{ marginBottom: 10, padding: 8 }}>
      <div className="row tiny muted"><span>La courbe du public en direct</span><span className="right">{Math.round(v)} % d'avis favorables à toi</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 70 }} preserveAspectRatio="none">
        <line x1={0} x2={W} y1={H / 2} y2={H / 2} stroke="#334155" strokeDasharray="4 4" />
        <polyline points={path} fill="none" stroke={v >= 50 ? '#22c55e' : '#ef4444'} strokeWidth={2.5} />
      </svg>
    </div>
  );
}
