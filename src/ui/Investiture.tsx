// La cérémonie d'investiture : la bascule de la campagne vers l'Élysée, en neuf scènes et cinq choix,
// puis le Premier ministre, les trois premières signatures et la feuille de route des 100 jours.
// Rien n'est appliqué avant la fin : on peut quitter et reprendre la cérémonie plus tard.
import { lazy, useEffect, useMemo, useState } from 'react';
import { useGame, useMe } from '../store';
import { useUI } from './uiState';
import { StageOverlay } from './Stage3D';
import { MiniGame, gameFor } from './MiniGames';
import { deliveryOdds } from '../engine/media';
import { ELYSEE, DECRETS, PM_PROFILS, pmProfiles, titreOf, fill, type PmCard } from '../engine/elysee';
import { Paper, FxChips, PrioPicker } from './Elysee';
import { PolPortrait } from './components';

const ElyseeScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.ElyseeScene })));
const OfficeScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.OfficeScene })));
const PressRoomScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.PressRoomScene })));

const STEPS = ['arrivee', 'question', 'depart', 'proclamation', 'collier', 'discours', 'revue', 'champs', 'geste', 'pm', 'decrets', 'priorites', 'bascule'] as const;
type Step = (typeof STEPS)[number];
const SCENE_STEPS = 9;

function Bar({ label, v, hidden }: { label: string; v: number; hidden?: boolean }) {
  if (hidden) return <div className="pm-bar"><span>{label}</span><div className="bar ink hidden-bar"><i style={{ width: '100%' }} /></div><b>?</b></div>;
  return <div className="pm-bar"><span>{label}</span><div className="bar ink"><i style={{ width: Math.max(4, Math.min(100, v)) + '%' }} /></div><b>{Math.round(v / 10)}</b></div>;
}

/** La revue des troupes : marcher au bon tempo (pur plaisir, et une plus belle photo officielle). */
function Revue({ onDone }: { onDone: (score: number) => void }) {
  const BEATS = 8;
  const [beat, setBeat] = useState(-1);
  const [hits, setHits] = useState(0);
  const [tapped, setTapped] = useState<number>(-1);
  useEffect(() => {
    const t0 = Date.now() + 600;
    const id = setInterval(() => {
      const b = Math.floor((Date.now() - t0) / 650);
      if (b >= BEATS) { clearInterval(id); setBeat(BEATS); return; }
      setBeat(b);
    }, 50);
    return () => clearInterval(id);
  }, []);
  useEffect(() => { if (beat >= BEATS) onDone(hits / BEATS); }, [beat]);
  const tap = () => { if (beat >= 0 && beat < BEATS && tapped !== beat) { setTapped(beat); setHits((h) => h + 1); } };
  return (
    <div className="revue-game">
      <div className="revue-beats">{Array.from({ length: BEATS }, (_, k) => <i key={k} className={k < beat ? (k <= tapped ? 'hit' : 'past') : k === beat ? 'now' : ''} />)}</div>
      <button className="btn primary lg" disabled={beat >= BEATS} onClick={tap}>{beat < 0 ? 'Prêt·e…' : beat >= BEATS ? `Revue terminée : ${hits}/${BEATS} pas au tempo` : 'Un pas, au rythme du tambour'}</button>
      <p className="tiny muted">Appuie à chaque coup de tambour. Aucun effet sur la partie, sauf une plus belle photo officielle.</p>
    </div>
  );
}

export default function Investiture({ msgId, onClose }: { msgId: string; onClose: () => void }) {
  const { s, pl, pol, party } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setUI = useUI((x) => x.set);
  const e = pl.elysee!;
  const I = ELYSEE.investiture;
  const sortant = e.sortant ? s.pols[e.sortant] : undefined;
  const vars = { titre: titreOf(pol), sortant: sortant?.name ?? 'le président sortant', moi: pol.name };
  const T = (t: string) => fill(t, vars);
  const color = party?.color ?? '#c9a24a';
  const [i, setI] = useState(0);
  const step: Step = STEPS[i];
  const [d, setD] = useState<any>({ blocs: [], decrets: [], priorites: [] });
  const [shown, setShown] = useState<string | null>(null);
  const [canon, setCanon] = useState(0);
  const [phase, setPhase] = useState<'blocs' | 'finale' | 'dire'>('blocs');
  const [signed, setSigned] = useState(false);
  const [busy, setBusy] = useState(false);
  const cards: PmCard[] = useMemo(() => pmProfiles(s, pl), []);
  const seed = useMemo(() => Math.floor(Math.random() * 5), []);
  const next = () => { setShown(null); setI((x) => Math.min(STEPS.length - 1, x + 1)); };
  const set = (k: string, v: any) => setD((x: any) => ({ ...x, [k]: v }));
  // sans consultations secrètes pendant la transition, la vraie loyauté et la vraie ambition restent cachées
  const known = (id: string) => !pl.transition?.done || (pl.knowledge[id] ?? 0) >= 60 || s.pols[id]?.partyId === pol.partyId && (pl.knowledge[id] ?? 0) >= 40;

  // les 21 coups de canon, comptés un par un
  useEffect(() => {
    if (step !== 'collier') return;
    setCanon(0);
    const id = setInterval(() => setCanon((c) => (c >= 21 ? c : c + 1)), 320);
    return () => clearInterval(id);
  }, [step]);

  const finish = async () => {
    if (busy) return;
    setBusy(true);
    const r = await dispatch({ t: 'elysee', step: 'investiture', msgId, data: d });
    setBusy(false);
    if (!r.ok) { useGame.getState().notify(r.text); return; }
    setUI({ bascule: Date.now(), elyseeOpen: null });
    useGame.getState().setTab('accueil');
    onClose();
  };

  const choice = (key: string, list: any[]) => (
    <div className="col" style={{ gap: 6 }}>
      {list.map((c: any) => (
        <button key={c.id} className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => { set(key, c.id); setShown(T(c.effet)); }}>
          <div style={{ flex: 1 }}>
            <div className="t small">{T(c.label)}</div>
            <div className="tiny muted">{T(c.effet)}</div>
            <FxChips fx={c.fx} />
          </div>
        </button>
      ))}
    </div>
  );
  const after = (k: string) => d[k] && shown;

  // ---------------- les scènes 3D (étapes 1 à 9)
  if (STEPS.indexOf(step) < SCENE_STEPS) {
    const sc = step === 'question' || step === 'geste'
      ? <OfficeScene me={pol.avatar} color={color} focusY={0.3} />
      : step === 'proclamation' || step === 'discours'
        ? <PressRoomScene me={pol.avatar} color="#1f2f57" partyName={step === 'discours' ? 'Discours d\'investiture' : 'Proclamation des résultats'} title="ÉLYSÉE" focusY={0.3} />
        : <ElyseeScene phase={step === 'arrivee' ? 'arrivee' : step === 'depart' ? 'depart' : step === 'champs' ? 'champs' : step === 'revue' ? 'parc' : 'cour'} me={pol.avatar} meColor={color} other={sortant?.avatar} open={d.champs !== 'fermee'} />;
    const title: Record<string, string> = { arrivee: I.arrivee.titre, question: I.question.titre, depart: T(I.depart.titre), proclamation: I.proclamation.titre, collier: I.collier.titre, discours: I.discours.titre, revue: I.revue.titre, champs: I.champs.titre, geste: I.geste.titre };
    return (
      <StageOverlay
        scene={sc}
        hud={
          <>
            <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Investiture · {title[step]}</div>
            <div className="inv-steps">{Array.from({ length: SCENE_STEPS }, (_, k) => <i key={k} className={k < i ? 'done' : k === i ? 'on' : ''} />)}</div>
            {step === 'collier' && <div className="canon">{canon}<small> / 21 coups de canon</small></div>}
          </>
        }
        exitLabel="✕ Plus tard"
        onExit={onClose}
      >
        <div className="card fadein" key={step + (shown ? '1' : '0') + phase}>
          {step === 'arrivee' && <><p>{T(I.arrivee.texte)}</p><button className="btn primary" style={{ marginTop: 10 }} onClick={next}>Monter les marches</button></>}
          {step === 'question' && (after('question') ? <><p className="small">{shown}</p><button className="btn primary" style={{ marginTop: 10 }} onClick={next}>Continuer</button></> : <><p style={{ marginBottom: 10 }}>{T(I.question.texte)}</p>{choice('question', I.question.choix)}</>)}
          {step === 'depart' && (after('depart') ? <><p className="small">{shown}</p><button className="btn primary" style={{ marginTop: 10 }} onClick={next}>Continuer</button></> : <><p style={{ marginBottom: 10 }}>{T(I.depart.texte)}</p>{choice('depart', I.depart.choix)}</>)}
          {step === 'proclamation' && <><p>{I.proclamation.texte}</p><button className="btn primary" style={{ marginTop: 10 }} onClick={next}>Écouter la proclamation</button></>}
          {step === 'collier' && <><p>{I.collier.texte}</p><button className="btn primary" style={{ marginTop: 10 }} disabled={canon < 21} onClick={next}>{canon < 21 ? `${canon} / 21…` : 'Prononcer ton discours'}</button></>}
          {step === 'discours' && phase === 'blocs' && (
            <>
              <p style={{ marginBottom: 8 }}>{I.discours.texte} <b>({d.blocs.length}/3)</b></p>
              <div className="grid g2" style={{ gap: 6 }}>
                {I.discours.blocs.map((b: any) => {
                  const on = d.blocs.includes(b.id);
                  return (
                    <button key={b.id} data-noconfirm className={'choice' + (on ? ' on' : '')} disabled={!on && d.blocs.length >= 3} style={{ minHeight: 0, padding: '8px 10px' }} onClick={() => set('blocs', on ? d.blocs.filter((x: string) => x !== b.id) : [...d.blocs, b.id])}>
                      <div style={{ flex: 1 }}><div className="t small">{on ? '✓ ' : ''}{b.label}</div><div className="tiny muted">{b.effet}</div></div>
                    </button>
                  );
                })}
              </div>
              <button className="btn primary" style={{ marginTop: 10 }} disabled={d.blocs.length < 3} onClick={() => setPhase('finale')}>La phrase de fin →</button>
            </>
          )}
          {step === 'discours' && phase === 'finale' && (
            <>
              <p style={{ marginBottom: 8 }}>Et pour finir ?</p>
              {I.discours.finales.map((f: any) => (
                <button key={f.id} className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => { set('finale', f.id); setPhase('dire'); }}>
                  <div style={{ flex: 1 }}><div className="t small">{f.label}</div><div className="tiny muted">{f.effet}</div></div>
                </button>
              ))}
            </>
          )}
          {step === 'discours' && phase === 'dire' && (
            <>
              <p className="small" style={{ marginBottom: 8, fontStyle: 'italic' }}>« {d.blocs.map((id: string) => I.discours.blocs.find((b: any) => b.id === id)?.phrase).join(' ')} {I.discours.finales.find((f: any) => f.id === d.finale)?.label.replace(/[«»]/g, '').trim()} »</p>
              <MiniGame kind={gameFor(seed, 0)} ease={deliveryOdds(s, pl, pol, 0.4)} pressure={0.4} text={I.discours.blocs.find((b: any) => b.id === d.blocs[0])?.phrase ?? ''} label="Prononcer le discours" onDone={(sc) => { setD((x: any) => ({ ...x, perf: sc, speech: sc >= 0.6 ? 'Un grand discours : la salle se lève pour t\'applaudir.' : sc >= 0.35 ? 'Un discours correct. Applaudissements polis.' : 'Ta voix tremble un peu. La salle reste sur sa faim.' })); setPhase('blocs'); next(); }} />
            </>
          )}
          {step === 'revue' && <>{d.speech && <p className="small gold" style={{ marginBottom: 6 }}>🎤 {d.speech}</p>}<p>{I.revue.texte}</p>{d.revue === undefined ? <Revue onDone={(sc) => set('revue', sc)} /> : <button className="btn primary" style={{ marginTop: 10 }} onClick={next}>Direction les Champs-Élysées</button>}<button className="btn ghost sm" style={{ marginTop: 6 }} onClick={next}>Passer la revue</button></>}
          {step === 'champs' && (after('champs') ? <><p className="small">{shown}</p><button className="btn primary" style={{ marginTop: 10 }} onClick={next}>Raviver la flamme</button></> : <><p style={{ marginBottom: 10 }}>{I.champs.texte}</p>{choice('champs', I.champs.choix)}</>)}
          {step === 'geste' && (after('geste') ? <><p className="small">{shown}</p><button className="btn primary" style={{ marginTop: 10 }} onClick={next}>Nommer ton Premier ministre</button></> : <><p style={{ marginBottom: 10 }}>{I.geste.texte}</p>{choice('geste', I.geste.choix)}</>)}
        </div>
      </StageOverlay>
    );
  }

  // ---------------- la bascule : écran noir, l'horloge, puis l'Élysée
  if (step === 'bascule') {
    return (
      <div className="overlay bascule-screen">
        <div className="bascule-clock">🕰️</div>
        <p className="bascule-sound">Le bruit de la foule s'éteint. Une horloge. Des pas sur le parquet.</p>
        <h1 className="bascule-text">{T(I.bascule)}</h1>
        <button className="btn primary lg" disabled={busy} onClick={finish}>{busy ? '…' : 'Entrer dans le Bureau'}</button>
        <button className="btn ghost sm" style={{ marginTop: 10 }} onClick={() => setI(STEPS.indexOf('priorites'))}>← Revenir à la feuille de route</button>
      </div>
    );
  }

  // ---------------- les premières décisions, sur papier officiel
  const fem = pol.gender === 'F';
  return (
    <div className="overlay paper-overlay">
      {step === 'pm' && (
        <Paper from="Le Secrétaire général" objet="Le choix du Premier ministre" fem={fem} className="wide">
          <p style={{ margin: '8px 0 12px' }}>Six profils pour Matignon. Le chiffre le plus important : la <b>survie à une motion de censure</b>, calculée d'après les groupes de l'Assemblée.</p>
          <div className="pm-cards">
            {cards.map((c) => {
              const p = s.pols[c.polId];
              const pr = PM_PROFILS[c.profil];
              const on = d.pm === c.polId;
              return (
                <button key={c.polId} data-noconfirm className={'pm-card' + (on ? ' on' : '')} onClick={() => setD((x: any) => ({ ...x, pm: c.polId, profil: c.profil }))}>
                  <div className="row" style={{ gap: 10 }}>
                    <PolPortrait s={s} p={p} size={48} />
                    <div style={{ minWidth: 0, textAlign: 'left' }}>
                      <div className="caps-ink">{pr?.nom}</div>
                      <b className="ellipsis" style={{ display: 'block' }}>{p.name}</b>
                      <div className="tiny muted ellipsis">{p.partyId ? s.parties[p.partyId]?.short : 'Société civile'} · {p.role}</div>
                    </div>
                  </div>
                  <Bar label="Compétence" v={p.stats.competence} />
                  <Bar label="Loyauté" v={p.stats.loyaute} hidden={!known(p.id)} />
                  <Bar label="Ambition" v={p.stats.ambition} hidden={!known(p.id)} />
                  <Bar label="Notoriété" v={p.notoriete} />
                  <div className={'survie' + (c.survie < 35 ? ' bad' : c.survie > 60 ? ' good' : '')}>Survie à une censure : <b>{pl.transition?.groupes ? `${c.survie} %` : `${Math.max(5, c.survie - 10)} à ${Math.min(97, c.survie + 10)} %`}</b></div>
                  <div className="tiny muted">Soutiens : {c.groupes.join(', ') || 'aucun groupe'} · {c.seats} députés</div>
                  <div className="tiny plus">+ {pr?.plus}</div>
                  <div className="tiny moins">− {pr?.moins}</div>
                </button>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn ghost-ink" onClick={() => setI(STEPS.indexOf('geste'))}>← Retour</button>
            <button className="btn ink right" disabled={!d.pm} onClick={next}>Le nommer à Matignon</button>
          </div>
        </Paper>
      )}
      {step === 'decrets' && (
        <Paper from="Le Secrétaire général" objet="Vos trois premières signatures" fem={fem} className="wide" stamp={signed ? 'SIGNÉ' : null}>
          <p style={{ margin: '8px 0 12px' }}>Avant le premier Conseil des ministres, trois mesures rapides, sans vote du Parlement, pour montrer que ça bouge tout de suite. <b>({d.decrets.length}/3)</b></p>
          <div className="grid g3" style={{ gap: 8 }}>
            {DECRETS.map((dc) => {
              const on = d.decrets.includes(dc.id);
              return (
                <button key={dc.id} data-noconfirm disabled={signed || (!on && d.decrets.length >= 3)} className={'pick-card' + (on ? ' on' : '')} onClick={() => set('decrets', on ? d.decrets.filter((x: string) => x !== dc.id) : [...d.decrets, dc.id])}>
                  <b className="small">{on ? '✓ ' : ''}{dc.label}</b>
                  <span className="tiny muted">{dc.effet}</span>
                  <FxChips fx={dc.fx} />
                </button>
              );
            })}
          </div>
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn ghost-ink" disabled={signed} onClick={() => setI(STEPS.indexOf('pm'))}>← Retour</button>
            <button className="btn ink right" disabled={d.decrets.length < 3 || signed} onClick={() => { setSigned(true); setTimeout(() => { setSigned(false); next(); }, 1300); }}>✒ Signer les trois</button>
          </div>
        </Paper>
      )}
      {step === 'priorites' && (
        <Paper from="Le Secrétaire général" objet="Votre feuille de route des 100 jours" fem={fem} className="wide">
          <p style={{ margin: '8px 0 12px' }}>« {titreOf(pol)}, quelles sont vos trois priorités ? » Elles resteront affichées sur votre bureau. Chaque priorité tenue en entier au bout de 100 jours : capital politique +5, popularité +2.</p>
          <PrioPicker value={d.priorites} onChange={(v) => set('priorites', v)} />
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn ghost-ink" onClick={() => setI(STEPS.indexOf('decrets'))}>← Retour</button>
            <button className="btn ink right" disabled={d.priorites.length < 3} onClick={next}>Valider la feuille de route ({d.priorites.length}/3)</button>
          </div>
        </Paper>
      )}
    </div>
  );
}
