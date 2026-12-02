// Le débat comme un combat : barres de vie, l'adversaire attaque, tu choisis ta position et ton coup,
// tu le places (mini-jeu), les coups portent. Coupures de parole, phrase qui tue, K.O.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useGame, useMe } from '../store';
import type { Message } from '../engine/types';
import { DEBATE_TACTICS, BEATS, OPENINGS, CLOSINGS, deliveryOdds, lean } from '../engine/media';
import { combatSetup, newCombat, exchange, applyExchange, interruptOf, interruptResult, applyCut, combatVerdict, REACTIONS, GAUGE_MAX, HP_MAX, type Exchange, type InterruptResult } from '../engine/debatCombat';
import { DEBATE_FORMATS } from '../engine/debats';
import { THEME_BY_ID } from '../data/themes';
import { leanColor, visible, Bar, Safe } from './components';
import { MiniGame, gameFor } from './MiniGames';
import { tick, crowd } from './sound';

const DuelStudio = lazy(() => import('./three/Avatar3D').then((m) => ({ default: m.DuelStudio })));

type Phase = 'opening' | 'stance' | 'coup' | 'game' | 'hit' | 'cut' | 'cutres' | 'closing' | 'sending' | 'done';
const beatsLabel = (t: string) => DEBATE_TACTICS.find((x) => x.id === BEATS[t])?.label;

export default function DebateCombat({ m }: { m: Message }) {
  const { s, pl, pol } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const notify = useGame((x) => x.notify);
  const p = m.ref?.p ?? {};
  const rivals: string[] = p.rivals ?? [];
  const final = !!p.final;
  const format: string | undefined = p.format;
  const F = format ? DEBATE_FORMATS[format] : undefined;
  const setup = useMemo(() => combatSetup(s, pl, rivals, final, format), [m.id]);
  const seed = useMemo(() => Math.floor(Math.random() * 5), []);
  const [st, setSt] = useState(() => newCombat(setup));
  const [i, setI] = useState(0);
  const [phase, setPhase] = useState<Phase>(final ? 'opening' : 'stance');
  const [opening, setOpening] = useState<string | undefined>();
  const [picks, setPicks] = useState<{ stance: string; tactic: string }[]>([]);
  const [perf, setPerf] = useState<number[]>([]);
  const [cuts, setCuts] = useState<string[]>([]);
  const [punchRound, setPunchRound] = useState(-1);
  const [stance, setStance] = useState<string | null>(null);
  const [tactic, setTactic] = useState<string | null>(null);
  const [punch, setPunch] = useState(false);
  const [lastEx, setLastEx] = useState<Exchange | null>(null);
  const [lastCut, setLastCut] = useState<InterruptResult | null>(null);
  const [pop, setPop] = useState<{ me?: number; rv?: number; k: number } | null>(null);
  const [result, setResult] = useState<any>(null);

  const mv = setup.moves[Math.min(i, setup.moves.length - 1)];
  const rp = s.pols[mv.rv];
  const th = THEME_BY_ID[setup.themes[Math.min(i, setup.themes.length - 1)]];
  const verdict = combatVerdict(st, pol.id);
  const canPunch = st.gauge >= GAUGE_MAX && !st.punchUsed;
  const speaking: 'a' | 'b' | null = phase === 'stance' || phase === 'cut' ? 'b' : phase === 'hit' ? (lastEx?.win === false ? 'b' : 'a') : phase === 'game' ? 'a' : null;

  // les dégâts s'affichent un instant au-dessus des barres
  useEffect(() => {
    if (!pop) return;
    const id = setTimeout(() => setPop(null), 1300);
    return () => clearTimeout(id);
  }, [pop?.k]);

  const land = (score: number) => {
    const pick = { stance: stance!, tactic: tactic! };
    const usePunch = punch && canPunch;
    const ex = exchange(s, pl, setup, i, pick, score, usePunch, opening);
    const next = applyExchange(st, ex);
    setPicks([...picks, pick]);
    setPerf([...perf, score]);
    if (usePunch) setPunchRound(i);
    setSt(next);
    setLastEx(ex);
    setPop({ me: ex.dmgMe || undefined, rv: ex.dmgRv || undefined, k: Date.now() });
    if (ex.win === true) crowd(1.2, true);
    else tick();
    setPhase('hit');
  };
  const nextRound = (cur = st) => {
    setStance(null);
    setTactic(null);
    setPunch(false);
    setLastEx(null);
    setLastCut(null);
    if (cur.ko || i + 1 >= setup.themes.length) {
      if (final) setPhase('closing');
      else submit(cur, undefined);
      return;
    }
    setI(i + 1);
    setPhase('stance');
  };
  const afterHit = () => {
    if (!st.ko && setup.interrupts.includes(i)) setPhase('cut');
    else nextRound();
  };
  const react = (choice: string) => {
    const r = interruptResult(s, pl, setup, i, choice);
    const next = applyCut(st, mv.rv, r);
    setCuts([...cuts, choice]);
    setSt(next);
    setLastCut(r);
    setPop({ me: r.dmgMe || undefined, rv: r.dmgRv || undefined, k: Date.now() });
    setPhase('cutres');
  };
  const submit = async (cur: typeof st, closing: string | undefined) => {
    setPhase('sending');
    const r = await dispatch({ t: 'debate', rivalId: rivals.join(','), picks, themes: setup.themes, opening, closing, perf, punch: punchRound, interrupts: cuts });
    if (!r.ok) notify(r.text);
    setResult({ ...(r.data ?? {}), hpMe: cur.hpMe, hpRv: cur.hpRv, ko: cur.ko });
    setPhase('done');
  };

  const fighter = (side: 'me' | 'rv') => {
    const hp = side === 'me' ? st.hpMe : st.hpRv[mv.rv] ?? HP_MAX;
    const name = side === 'me' ? pol.name : rp.name;
    const hit = side === 'me' ? pop?.me : pop?.rv;
    return (
      <div className={'fighter ' + side + (hit ? ' shake' : '')} key={side + (hit ? pop!.k : '')}>
        <div className="row tiny" style={{ justifyContent: side === 'me' ? 'flex-start' : 'flex-end', gap: 6 }}><b>{name}</b></div>
        <div className="hp"><i style={{ width: (hp / HP_MAX) * 100 + '%', background: hp > 50 ? 'var(--green)' : hp > 25 ? 'var(--gold)' : 'var(--red)' }} /></div>
        <div className="tiny muted" style={{ textAlign: side === 'me' ? 'left' : 'right' }}>{hp} / {HP_MAX}</div>
        {hit ? <div className="dmg-pop">−{hit}</div> : null}
      </div>
    );
  };

  return (
    <div className="fadein" style={{ maxWidth: 940, margin: '0 auto' }}>
      <div className="fight-hud">
        {fighter('me')}
        <div className="fight-vs">
          <div className="tiny gold" style={{ letterSpacing: '.15em' }}>{final ? 'GRAND DUEL' : F ? F.media.toUpperCase() : 'DÉBAT'}</div>
          <b>VS</b>
          {phase !== 'done' && <div className="tiny muted">Manche {Math.min(i + 1, setup.themes.length)} / {setup.themes.length}</div>}
        </div>
        {fighter('rv')}
      </div>
      {rivals.length > 1 && (
        <div className="row wrap tiny" style={{ gap: 8, margin: '-4px 0 8px', justifyContent: 'flex-end' }}>
          {rivals.map((r) => <span key={r} className={'chip' + (r === mv.rv ? ' gold' : '')}>{s.pols[r].name.split(' ').slice(-1)[0]} {st.hpRv[r]} PV</span>)}
        </div>
      )}
      <Safe>
        <Suspense fallback={<div style={{ height: 230 }} />}>
          <DuelStudio a={pol.avatar} b={rp.avatar} colorA={visible(s.parties[pol.partyId ?? '']?.color ?? '#d4af37')} colorB={visible(s.parties[rp.partyId ?? '']?.color ?? '#64748b')} speaking={speaking} height={230} />
        </Suspense>
      </Safe>
      <div className="row tiny" style={{ margin: '8px 0 4px', gap: 10 }}>
        <span className="muted">Sondage en direct</span>
        <div style={{ flex: 1 }}><Bar v={verdict[pol.id]} color={verdict[pol.id] >= 50 ? 'var(--green)' : 'var(--red)'} h={8} /></div>
        <b>{verdict[pol.id]} % te trouvent plus convaincant·e</b>
      </div>
      <div className="row tiny" style={{ marginBottom: 12, gap: 6 }}>
        <span className="muted">⚡ La phrase qui tue :</span>
        {Array.from({ length: GAUGE_MAX }, (_, k) => <span key={k} className={'gauge-dot' + (k < st.gauge ? ' on' : '')} />)}
        <span className="muted">{st.punchUsed ? 'utilisée' : canPunch ? 'prête ! (gagne des manches pour la remplir)' : 'gagne des manches pour la remplir'}</span>
      </div>

      {phase === 'opening' && (
        <Picker title="Ouverture : tes premiers mots" sub="La première minute donne le ton du duel." items={OPENINGS} onPick={(id) => { setOpening(id); setPhase('stance'); }} />
      )}

      {(phase === 'stance' || phase === 'coup') && (
        <>
          <div className="card fadein" key={'atk' + i} style={{ marginBottom: 10, borderColor: 'var(--red)' }}>
            <div className="row"><span className="chip gold">{th.name}</span><span className="tiny muted right">{rp.name} attaque</span></div>
            <p style={{ fontSize: 17, margin: '8px 0 6px' }}>🗣️ {mv.line}</p>
            <p className="small" style={{ color: mv.sure ? 'var(--green)' : 'var(--gold2)' }}>{mv.tell}</p>
          </div>
          {i === 0 && phase === 'stance' && !picks.length && (
            <div className="row" style={{ justifyContent: 'flex-end', marginBottom: 6 }}>
              <button className="btn sm ghost" data-confirm title="Double-clique pour confirmer" onClick={async () => { const r = await dispatch({ t: 'debate_skip' }); notify(r.text); setTab('accueil'); }}>Ne pas y aller (chaise vide)</button>
            </div>
          )}
        </>
      )}

      {phase === 'stance' && (
        <div className="fadein">
          <p className="small muted" style={{ marginBottom: 6 }}>1. Ta position sur {th.name.toLowerCase()} :</p>
          {th.stances.slice().sort((a, b) => lean(a.ideo) - lean(b.ideo)).map((x) => (
            <button key={x.id} className="answer" onClick={() => { setStance(x.id); setPhase('coup'); }}>
              <span className="lean" style={{ background: leanColor(lean(x.ideo)) }} />
              <span className="body"><b>{x.label}</b><span className="small muted" style={{ display: 'block' }}>« {x.quote} »</span></span>
              <span />
            </button>
          ))}
        </div>
      )}

      {phase === 'coup' && (
        <div className="fadein">
          <p className="small muted" style={{ marginBottom: 6 }}>2. Ton coup (chaque coup en bat un autre) :</p>
          <div className="grid g2">
            {DEBATE_TACTICS.map((t) => {
              const counters = BEATS[t.id] === guessOf(mv.tell);
              return (
                <button key={t.id} className={'choice' + (tactic === t.id ? ' on' : '')} onClick={() => { setTactic(t.id); setPhase('game'); }}>
                  <div>
                    <div className="t">{t.label} {counters && <span className="chip good" style={{ marginLeft: 4 }}>{mv.sure ? '💡 Contre son coup' : '💡 Contre peut-être'}</span>}</div>
                    <div className="tiny muted">Bat « {beatsLabel(t.id)} »</div>
                  </div>
                </button>
              );
            })}
          </div>
          {canPunch && (
            <label className="card hl row" style={{ marginTop: 10, gap: 10, cursor: 'pointer' }}>
              <input type="checkbox" checked={punch} onChange={(e) => setPunch(e.target.checked)} />
              <div><b>⚡ Sortir LA phrase qui tue</b><div className="tiny muted">Dégâts doublés si tu la places bien… mais si tu la rates, elle se retourne contre toi.</div></div>
            </label>
          )}
          <button className="btn sm ghost" style={{ marginTop: 8 }} onClick={() => setPhase('stance')}>← Changer de position</button>
        </div>
      )}

      {phase === 'game' && stance && tactic && (
        <div className="card hl fadein" key={'g' + i}>
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.08em' }}>{punch && canPunch ? '⚡ La phrase qui tue' : 'Place ton coup'}</div>
          <p style={{ margin: '6px 0' }}><b>{DEBATE_TACTICS.find((t) => t.id === tactic)?.label}</b> · « {th.stances.find((x) => x.id === stance)?.quote} »</p>
          <MiniGame key={'mg' + i} kind={gameFor(seed, i)} ease={deliveryOdds(s, pl, pol, final ? 0.5 : 0.4)} pressure={punch ? 0.5 : 0.35} text={th.stances.find((x) => x.id === stance)?.quote ?? ''} label={punch && canPunch ? '⚡ Frapper !' : 'Frapper !'} onDone={land} />
        </div>
      )}

      {phase === 'hit' && lastEx && (
        <div className={'card fadein hit-card ' + (lastEx.win === true ? 'win' : lastEx.win === false ? 'lose' : '')}>
          <h3 style={{ fontSize: 20 }}>{lastEx.win === true ? '💥 ' : lastEx.win === false ? '😵 ' : '🤝 '}{lastEx.text}</h3>
          <p className="small" style={{ marginTop: 6 }}>🎤 Toi : {lastEx.me}</p>
          <p className="small muted">🎤 {lastEx.rival}</p>
          {st.ko && <div className="ko-banner">{st.ko === 'moi' ? 'K.O. !' : 'K.O.…'}</div>}
          <button className="btn primary" style={{ marginTop: 10 }} onClick={afterHit}>{st.ko || i + 1 >= setup.themes.length ? (final ? 'Le mot de la fin ▶' : 'Fin du débat ▶') : 'Manche suivante ▶'}</button>
        </div>
      )}

      {phase === 'cut' && (
        <div className="fadein">
          <div className="card" style={{ marginBottom: 10, borderColor: 'var(--gold)' }}>
            <h3>⚡ Coupure !</h3>
            <p style={{ fontSize: 16, marginTop: 6 }}>{interruptOf(s, setup, i).text}</p>
          </div>
          <div className="grid g3">
            {REACTIONS.map((r) => (
              <button key={r.id} className="choice" onClick={() => react(r.id)}>
                <div><div className="t">{r.label}</div><div className="tiny muted">{r.desc}</div></div>
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === 'cutres' && lastCut && (
        <div className={'card fadein hit-card ' + (lastCut.ok ? 'win' : 'lose')}>
          <h3 style={{ fontSize: 18 }}>{lastCut.ok ? '👏 ' : '😬 '}{lastCut.text}</h3>
          {st.ko && <div className="ko-banner">{st.ko === 'moi' ? 'K.O. !' : 'K.O.…'}</div>}
          <button className="btn primary" style={{ marginTop: 10 }} onClick={() => nextRound()}>{st.ko || i + 1 >= setup.themes.length ? 'Fin du débat ▶' : 'Manche suivante ▶'}</button>
        </div>
      )}

      {phase === 'closing' && (
        <Picker title="Conclusion : le dernier mot" sub="Ce que les téléspectateurs retiendront en éteignant la télé." items={CLOSINGS} onPick={(id) => submit(st, id)} />
      )}

      {phase === 'sending' && <p className="muted">Les instituts de sondage interrogent les téléspectateurs…</p>}

      {phase === 'done' && result && (
        <div className="card hl fadein">
          {result.ko ? <div className="ko-banner big">{result.ko === 'moi' ? 'K.O. ! Victoire écrasante' : 'K.O.… Tu as été mis·e au tapis'}</div> : <h2 style={{ fontSize: 22 }}>{(result.hpMe ?? 0) >= Math.min(...(Object.values(result.hpRv ?? { x: 0 }) as number[])) ? '🏆 Victoire aux points' : '🥊 Défaite aux points'}</h2>}
          <p className="muted" style={{ margin: '6px 0 10px' }}>{result.headline}</p>
          <h3>Sondage flash : qui a été le plus convaincant ?</h3>
          {Object.entries((result.verdict ?? {}) as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([id, v]) => (
            <div key={id} className="resbar" style={{ gridTemplateColumns: '200px 1fr 50px' }}>
              <b>{s.pols[id]?.name}</b>
              <Bar v={v} color={id === pol.id ? 'var(--gold)' : '#64748b'} h={16} />
              <b className="num">{v} %</b>
            </div>
          ))}
          <button className="btn primary" style={{ marginTop: 12 }} onClick={() => setTab('accueil')}>Quitter le plateau</button>
        </div>
      )}
    </div>
  );
}

/** Le coup que l'équipe devine (dans le texte de la lecture). */
function guessOf(tell: string) {
  const t = DEBATE_TACTICS.find((x) => tell.includes(`« ${x.label} »`));
  return t?.id;
}

function Picker({ title, sub, items, onPick }: { title: string; sub: string; items: { id: string; label: string; desc: string }[]; onPick: (id: string) => void }) {
  return (
    <div className="fadein">
      <div className="card" style={{ marginBottom: 10 }}>
        <span className="chip gold">Grand duel</span>
        <h2 style={{ fontSize: 20, margin: '8px 0 4px' }}>{title}</h2>
        <p className="muted small">{sub}</p>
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
