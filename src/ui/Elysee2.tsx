// Élysée 2 à l'écran : les grandes réformes, les rendez-vous de l'année, la cellule de crise,
// le choix du Premier ministre après des législatives, et les petits panneaux du Bureau.
import { useMemo, useState } from 'react';
import { useGame, useMe } from '../store';
import { useUI } from './uiState';
import { fmtDay } from '../engine/core';
import { elyseeOn, PM_PROFILS } from '../engine/elysee';
import { REFORMES, REF_BY_ID, ETAPES, CONCERTATION, MAX_REFORMES, reformRole, activeReformes, canLaunch, supportEstimate } from '../engine/reformes';
import { rdvDef, rdvUpcoming, type RdvStep } from '../engine/calendrier';
import { CRISE_BY_ID, NIVEAUX, type CriseNote } from '../engine/crises';
import { pmChoixCards } from '../engine/cohabitation';
import type { Message, Reforme } from '../engine/types';
import { Paper, FxChips } from './Elysee';
import { PolPortrait } from './components';
import { showFx } from './FloatFx';

const lc = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
/** Un ordre de présentation fixe pour un message, mais pas toujours le même : la meilleure réponse n'est pas toujours en premier. */
function shuffled<T>(arr: T[], seed: string): T[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return arr.map((x, i) => ({ x, k: Math.sin(h + i * 97.3) })).sort((a, b) => a.k - b.k).map((o) => o.x);
}
/** Sur papier à l'Élysée, en carte ailleurs (le Premier ministre joueur garde l'interface de campagne). */
function Sheet({ el, objet, children, className = '', fem, stamp }: { el: boolean; objet?: string; children: React.ReactNode; className?: string; fem?: boolean; stamp?: string | null }) {
  if (el) return <Paper objet={objet} fem={fem} className={className} stamp={stamp}>{children}</Paper>;
  return <div className={'card ' + className}>{objet && <h3 style={{ marginBottom: 8 }}>{objet}</h3>}{children}</div>;
}

// ============================================================ les grandes réformes
function Steps({ r }: { r: Reforme }) {
  return (
    <div className="ref-steps">
      {ETAPES.map((et, i) => (
        <div key={et.id} className={'ref-step' + (i < r.etape || r.status === 'faite' ? ' done' : i === r.etape ? ' now' : '')} title={`${et.nom} : ${et.desc}`}>
          <span className="rs-dot">{i < r.etape || r.status === 'faite' ? '✓' : et.ico}</span>
          <span className="rs-lbl">{et.court}</span>
        </div>
      ))}
    </div>
  );
}

function ReformeCard({ r, mine }: { r: Reforme; mine: boolean }) {
  const { s } = useMe()!;
  const setTab = useGame((x) => x.setTab);
  const setUI = useUI((x) => x.set);
  const def = REF_BY_ID[r.id];
  if (!def) return null;
  const by = r.by === 'ia' ? 'Matignon' : s.players.find((p) => p.id === r.by)?.pseudo ?? '';
  const status = r.status === 'faite' ? (r.reelDone ? 'Effets arrivés' : 'Promulguée') : r.status === 'encours' ? ETAPES[r.etape]?.nom : r.status === 'retiree' ? 'Retirée' : r.status === 'rejetee' ? 'Rejetée' : 'Censurée';
  return (
    <div className={'ref-card' + (r.wait && mine ? ' wait' : '')}>
      <div className="row" style={{ gap: 8, alignItems: 'baseline' }}>
        <b className="ref-name">{def.ico} {def.nom}</b>
        <span className="chip right">{status}</span>
      </div>
      <div className="tiny muted" style={{ marginBottom: 6 }}>Portée par {by} · lancée le {fmtDay(s, r.start)}{r.ordo ? ' · par ordonnances' : ''}{r.greve ? ' · grève' : ''}{r.reserves ? ' · réserves du président' : ''}</div>
      <Steps r={r} />
      {r.status === 'encours' && (
        <p className="small" style={{ margin: '8px 0 4px' }}>
          {r.wait ? <b className="red-ink">Une décision t'attend.</b> : <>Prochaine étape vers le <b>{fmtDay(s, r.until)}</b> ({Math.max(0, r.until - s.day)} j).</>}
          {r.wait && mine && <button className="btn sm ink" style={{ marginLeft: 8 }} onClick={() => { setUI({ selMsg: r.wait! }); setTab('inbox'); }}>Décider</button>}
        </p>
      )}
      <div className="ref-fx">
        <div><span className="tiny caps-ink">Tout de suite</span><FxChips fx={def.immediat} /></div>
        <div><span className="tiny caps-ink">Effet réel {r.reelDay ? (r.reelDone ? '(arrivé)' : `vers le ${fmtDay(s, r.reelDay)}`) : `(${def.delai[0]} à ${def.delai[1]} mois après la loi)`}</span><FxChips fx={def.reel} /></div>
      </div>
      {r.log.length > 0 && (
        <details className="ref-log">
          <summary className="tiny">Le journal de la réforme ({r.log.length})</summary>
          {r.log.slice().reverse().map((l, i) => <div key={i} className="tiny"><span className="muted">{fmtDay(s, l.day)}</span> · {l.text}</div>)}
        </details>
      )}
    </div>
  );
}

export function ReformesScreen() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const [sel, setSel] = useState<string | null>(null);
  const [conc, setConc] = useState(4);
  const [ordo, setOrdo] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ctx) return null;
  const { s, pl, pol } = ctx;
  const el = elyseeOn(s, pl);
  const fem = pol.gender === 'F';
  const role = reformRole(s, pl);
  const all = s.reformes ?? [];
  const actives = activeReformes(s);
  const mine = actives.filter((r) => r.by === pl.id);
  const waiting = all.filter((r) => r.status === 'faite' && !r.reelDone);
  const past = all.filter((r) => r.status !== 'encours' && !(r.status === 'faite' && !r.reelDone)).slice().reverse().slice(0, 12);
  const g = s.govs['250'];
  const catalogue = REFORMES.filter((d) => !actives.some((r) => r.id === d.id) && !g?.laws.some((l) => l.id === d.loi && l.status === 'adoptee'));
  const launch = async (id: string) => {
    if (busy) return;
    setBusy(true);
    const r = await dispatch({ t: 'reforme', id, conc, ordo });
    setBusy(false);
    useGame.getState().notify(r.text.split('\n')[0]);
    if (r.ok) { setSel(null); setOrdo(false); }
  };
  const cohab = pl.elysee?.cohab;
  return (
    <div className="fadein reformes">
      <Sheet el={el} fem={fem} objet={`Les grandes réformes · ${mine.length}/${MAX_REFORMES} en cours`}>
        <p className="small">Au pouvoir, une grande réforme prend des mois : annonce, concertation, Conseil d'État, Conseil des ministres, Assemblée, Sénat, commission mixte paritaire, Conseil constitutionnel… puis les vrais effets, bien plus tard. <b>Trois réformes à la fois au maximum.</b> Faire mal maintenant pour récolter plus tard, si possible avant la prochaine présidentielle.</p>
        {!role && <p className="small" style={{ marginTop: 8 }}><b>{cohab ? 'Cohabitation : c\'est Matignon qui mène les réformes.' : 'Seul celui qui gouverne peut lancer une grande réforme.'}</b>{cohab ? ' Tu peux exprimer des réserves quand ses textes passent en Conseil des ministres, et refuser de signer ses ordonnances.' : ''}</p>}
      </Sheet>
      {actives.length > 0 && <h3 className="ref-h">En chemin</h3>}
      <div className="ref-list">{actives.map((r) => <ReformeCard key={r.uid} r={r} mine={r.by === pl.id} />)}</div>
      {waiting.length > 0 && <><h3 className="ref-h">Votées, en attente de leurs effets</h3><div className="ref-list">{waiting.map((r) => <ReformeCard key={r.uid} r={r} mine={r.by === pl.id} />)}</div></>}
      {role && mine.length < MAX_REFORMES && (
        <>
          <h3 className="ref-h">Lancer une réforme</h3>
          <div className="ref-cat">
            {catalogue.map((d) => {
              const on = sel === d.id;
              const est = supportEstimate(s, d.id);
              const why = canLaunch(s, pl, d.id);
              const risk = Math.round(d.greve * 4);
              return (
                <div key={d.id} className={'pick-card ref-pick' + (on ? ' on' : '')}>
                  <button data-noconfirm className="ref-pick-head" onClick={() => setSel(on ? null : d.id)}>
                    <b>{d.ico} {d.nom}</b>
                    <span className="tiny muted">{d.resume}</span>
                  </button>
                  <div className="tiny"><span className="caps-ink">Tout de suite</span><FxChips fx={d.immediat} /></div>
                  <div className="tiny"><span className="caps-ink">Effet réel, {d.delai[0]} à {d.delai[1]} mois après le vote</span><FxChips fx={d.reel} /></div>
                  <div className="tiny muted">Risque de grève : {'●'.repeat(risk)}{'○'.repeat(4 - risk)} · À l'Assemblée aujourd'hui : ~{est.pour} pour, ~{est.contre} contre</div>
                  {on && (
                    <div className="ref-launch">
                      <div className="tiny caps-ink">La concertation</div>
                      <div className="col" style={{ gap: 4 }}>
                        {CONCERTATION.map((c) => (
                          <button key={c.sem} data-noconfirm className={'pick-card wide' + (conc === c.sem ? ' on' : '')} onClick={() => setConc(c.sem)}>
                            <b className="small">{c.label}</b><span className="tiny muted">{c.desc}</span>
                          </button>
                        ))}
                      </div>
                      <label className="row tiny" style={{ gap: 6, marginTop: 6 }}>
                        <input type="checkbox" checked={ordo} onChange={(e) => setOrdo(e.target.checked)} />
                        Par ordonnances : pas de long débat au Parlement{el ? ' (capital politique −8)' : ''}{s.countries['250'].leaderId !== pl.polId ? ', mais il faut la signature du président' : ''}
                      </label>
                      <button className="btn ink" style={{ marginTop: 8 }} disabled={busy || !!why} title={why ?? ''} onClick={() => launch(d.id)}>📣 Annoncer la réforme (1 rendez-vous)</button>
                      {why && <div className="tiny red-ink" style={{ marginTop: 4 }}>{why}</div>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
      {past.length > 0 && (
        <>
          <h3 className="ref-h">L'histoire des réformes</h3>
          <div className="ref-list">{past.map((r) => <ReformeCard key={r.uid} r={r} mine={false} />)}</div>
        </>
      )}
    </div>
  );
}

// ============================================================ les rendez-vous de l'année
export function RdvOverlay({ msg, onClose }: { msg: Message; onClose: () => void }) {
  const { s, pol } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const def = rdvDef(msg.ref!.p.id)!;
  const [i, setI] = useState(-1);
  const [picks, setPicks] = useState<any[]>([]);
  const [manche, setManche] = useState(0);
  const [res, setRes] = useState<string[] | null>(msg.resolved ? (msg.outcome ?? '').split('\n') : null);
  const [tot, setTot] = useState<Record<string, any> | null>(null);
  const [busy, setBusy] = useState(false);
  const fem = pol.gender === 'F';
  const st: RdvStep | undefined = def?.etapes[i];
  const setPick = (v: any) => setPicks((p) => { const n = p.slice(); n[i] = v; return n; });
  const finish = async (all: any[]) => {
    setBusy(true);
    const r = await dispatch({ t: 'elysee', step: 'rdv', msgId: msg.id, data: { picks: all } });
    setBusy(false);
    if (!r.ok) { useGame.getState().notify(r.text); return; }
    setRes(r.data?.lines ?? r.text.split('\n'));
    setTot(r.data?.fx ?? null);
    showFx(r.data?.fx);
  };
  const next = () => {
    if (i + 1 >= def.etapes.length) finish(picks);
    else { setI(i + 1); setManche(0); }
  };
  if (!def) return null;
  const head = (
    <div className="rdv-head">
      <div className="caps-ink">Le calendrier {fem ? 'de la présidente' : 'du président'} · {fmtDay(s, msg.day, true)}</div>
      <h2>{def.ico} {def.nom}</h2>
      <div className="tiny muted">{def.lieu}</div>
    </div>
  );
  let body: React.ReactNode;
  let canNext = false;
  if (res) {
    body = (
      <>
        <div className="recap">{res.map((l, k) => <p key={k} className={l.startsWith('   ') ? 'sub' : ''}>{l.trim()}</p>)}</div>
        {tot && <div style={{ marginTop: 8 }}><span className="tiny caps-ink">Ce que ça change</span><FxChips fx={tot} /></div>}
        <button className="btn ink" style={{ marginTop: 12 }} onClick={onClose}>Retour au Bureau</button>
      </>
    );
  } else if (i < 0) {
    body = (
      <>
        <p className="rdv-intro">{def.intro}</p>
        <div className="rdv-steps tiny muted">Au programme : {def.etapes.map((e, k) => `${k + 1}) ${e.titre}`).join('   ')}</div>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn ghost-ink" onClick={onClose}>Plus tard</button>
          <button className="btn ink right" onClick={() => setI(0)}>{def.etapes[0].type === 'nego' ? 'Entrer dans la salle' : 'Y aller'}</button>
        </div>
      </>
    );
  } else if (st) {
    const pk = picks[i];
    let inner: React.ReactNode = null;
    if (st.type === 'choix') {
      canNext = !!pk;
      inner = (st.choix ?? []).map((c) => (
        <button key={c.id} data-noconfirm className={'pick-card wide' + (pk === c.id ? ' on' : '')} onClick={() => setPick(c.id)}>
          <b>{c.label}</b>
          {c.desc && <span className="tiny muted">{c.desc}</span>}
          <FxChips fx={c.fx} />
          {c.risque && <span className="tiny red-ink">Risque ({Math.round(c.risque.chance * 100)} %) : ça peut mal tourner.</span>}
        </button>
      ));
    } else if (st.type === 'blocs') {
      const sel: string[] = Array.isArray(pk) ? pk : [];
      const n = st.n ?? 2;
      canNext = sel.length === n;
      inner = (
        <>
          <div className="tiny muted" style={{ marginBottom: 4 }}>Choisis-en {n} ({sel.length}/{n}).</div>
          <div className="grid g2" style={{ gap: 6 }}>
            {(st.choix ?? []).map((c) => {
              const on = sel.includes(c.id);
              return (
                <button key={c.id} data-noconfirm disabled={!on && sel.length >= n} className={'pick-card' + (on ? ' on' : '')} onClick={() => setPick(on ? sel.filter((x) => x !== c.id) : [...sel, c.id])}>
                  <b className="small">{on ? '✓ ' : ''}{c.label}</b>
                  <FxChips fx={c.fx} />
                </button>
              );
            })}
          </div>
        </>
      );
    } else {
      const sel: string[] = Array.isArray(pk) ? pk : [];
      const ma = st.manches?.[manche];
      canNext = sel.length === (st.manches?.length ?? 0);
      inner = (
        <>
          <div className="nego-objs">{(st.objectifs ?? []).map((o, k) => <span key={k} className="chip">🎯 {o}</span>)}</div>
          {ma && (
            <>
              <h4 className="nego-manche">{ma.titre}</h4>
              {ma.choix.map((c) => (
                <button key={c.id} data-noconfirm className={'pick-card wide' + (sel[manche] === c.id ? ' on' : '')} onClick={() => { const n = sel.slice(); n[manche] = c.id; setPick(n); if (manche + 1 < (st.manches?.length ?? 0)) setTimeout(() => setManche(manche + 1), 250); }}>
                  <b>{c.label}</b>
                  <span className="tiny muted">Vise : {st.objectifs?.[c.obj ?? 0]} · chances {(c.chance ?? 0.5) >= 0.6 ? 'bonnes' : (c.chance ?? 0.5) >= 0.5 ? 'moyennes' : 'faibles'}</span>
                  <FxChips fx={c.fx} />
                </button>
              ))}
              <div className="row tiny muted" style={{ marginTop: 6, gap: 6 }}>
                {(st.manches ?? []).map((m2, k) => <button key={k} data-noconfirm className={'chip' + (k === manche ? ' gold' : '')} onClick={() => setManche(k)}>{sel[k] ? '✓ ' : ''}Manche {k + 1}</button>)}
              </div>
            </>
          )}
        </>
      );
    }
    body = (
      <>
        <div className="rdv-progress">{def.etapes.map((_, k) => <i key={k} className={k < i ? 'done' : k === i ? 'on' : ''} />)}</div>
        <h3 className="rdv-step">{st.titre}</h3>
        <p className="small" style={{ marginBottom: 10 }}>{st.texte}</p>
        <div className="col" style={{ gap: 6 }}>{inner}</div>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn ghost-ink" disabled={busy} onClick={() => (i > 0 ? setI(i - 1) : setI(-1))}>← Retour</button>
          <button className="btn ink right" disabled={busy || !canNext} onClick={next}>{i + 1 >= def.etapes.length ? (busy ? '…' : 'Valider') : 'Suivant →'}</button>
        </div>
      </>
    );
  }
  return (
    <div className="overlay paper-overlay">
      <Paper className="rdv-paper" stamp={res ? 'FAIT' : null}>
        {head}
        {body}
      </Paper>
    </div>
  );
}

// ============================================================ la cellule de crise
const GRADE_COLOR: Record<string, string> = { A: '#1f9d55', B: '#6fae3a', C: '#c9a24a', D: '#d9772b', E: '#c0262d' };
export function CriseOverlay({ msg, onClose }: { msg: Message; onClose: () => void }) {
  const { pl } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const p = msg.ref!.p as { id: string; phases: number[]; vac?: boolean };
  const def = CRISE_BY_ID[p.id];
  const st = pl.elysee?.crise;
  const [vac, setVac] = useState<string | null>(p.vac ? null : 'non');
  const [k, setK] = useState(0);
  const [picks, setPicks] = useState<string[]>([]);
  const [res, setRes] = useState<{ lines: string[]; note?: CriseNote } | null>(msg.resolved ? { lines: (msg.outcome ?? '').split('\n') } : null);
  const [busy, setBusy] = useState(false);
  const orders = useMemo(() => p.phases.map((i) => shuffled(def?.phases[i]?.choix ?? [], msg.id + i)), [msg.id]);
  if (!def) return null;
  const niveau = st?.niveau ?? def.niveau;
  const vars = st?.vars ?? {};
  const fillV = (t: string) => t.replace(/\{(\w+)\}/g, (m, key) => vars[key] ?? m);
  const send = async (all: string[]) => {
    setBusy(true);
    const r = await dispatch({ t: 'elysee', step: 'crise', msgId: msg.id, data: { vac: vac === 'non' ? undefined : vac, choix: all } });
    setBusy(false);
    if (!r.ok) { useGame.getState().notify(r.text); return; }
    setRes({ lines: r.data?.lines ?? r.text.split('\n'), note: r.data?.note });
    if (r.data?.note?.fx) showFx(r.data.note.fx);
  };
  const choose = (id: string) => {
    const n = picks.slice();
    n[k] = id;
    setPicks(n);
    if (k + 1 < p.phases.length) setTimeout(() => setK(k + 1), 200);
    else send(n);
  };
  const ph = def.phases[p.phases[k]];
  return (
    <div className={'overlay crise-overlay niv' + niveau}>
      <div className="crise-room">
        <div className="crise-top">
          <span className="crise-sir">🚨 Cellule interministérielle de crise</span>
          <span className={'crise-niv niv' + niveau}>Niveau {niveau} · {NIVEAUX[niveau]}</span>
        </div>
        <h2 className="crise-title">{def.ico} {def.nom}</h2>
        {res ? (
          res.note ? (
            <div className="crise-note fadein">
              <div className="caps-red">La note de gestion</div>
              <div className="note-grid">
                {res.note.criteres.map((c) => <div key={c.k} className="note-cell"><span>{c.nom}</span><b style={{ color: GRADE_COLOR[c.v] }}>{c.v}</b></div>)}
                <div className="note-global"><span>Note globale</span><b style={{ color: GRADE_COLOR[res.note.global] }}>{res.note.global}</b></div>
              </div>
              <p className="crise-mot">« {res.note.mot} »</p>
              {Object.keys(res.note.fx ?? {}).length > 0 && <div style={{ textAlign: 'center', marginBottom: 8 }}><FxChips fx={res.note.fx} /></div>}
              <div className="crise-log">{res.lines.map((l, i) => <p key={i} className={l.startsWith('   ') ? 'sub' : ''}>{l.trim()}</p>)}</div>
              <button className="btn primary" style={{ marginTop: 12 }} onClick={onClose}>Quitter la cellule de crise</button>
            </div>
          ) : (
            <div className="fadein">
              <div className="crise-log">{res.lines.map((l, i) => <p key={i} className={l.startsWith('   ') ? 'sub' : ''}>{l.trim()}</p>)}</div>
              <button className="btn primary" style={{ marginTop: 12 }} onClick={onClose}>Retour au Bureau</button>
            </div>
          )
        ) : vac === null ? (
          <div className="fadein">
            <div className="crise-clock">🏖️ Brégançon</div>
            <p className="crise-text">Tu es en vacances au fort de Brégançon quand l'alerte tombe. Les caméras guettent ta réaction.</p>
            <div className="col" style={{ gap: 6 }}>
              <button data-noconfirm className="crise-choice" onClick={() => setVac('rentrer')}><b>Interrompre tes vacances et rentrer cette nuit</b><FxChips fx={{ fatigue: 10 }} /></button>
              <button data-noconfirm className="crise-choice" onClick={() => setVac('rester')}><b>Rester à Brégançon et suivre la crise à distance</b></button>
            </div>
          </div>
        ) : ph ? (
          <div className="fadein" key={k}>
            <div className="crise-clock">{ph.quand}{p.phases.length > 1 && <small> · décision {k + 1} sur {p.phases.length}</small>}</div>
            <p className="crise-text">{fillV(ph.texte)}</p>
            <div className="col" style={{ gap: 6 }}>
              {orders[k].map((c) => (
                <button key={c.id} data-noconfirm disabled={busy} className={'crise-choice' + (picks[k] === c.id ? ' on' : '')} onClick={() => choose(c.id)}>
                  <b>{c.label}</b>
                  <FxChips fx={c.fx} />
                  {c.risque && <span className="tiny" style={{ color: '#f59e8b' }}>Pari risqué ({Math.round(c.risque.chance * 100)} % que ça tourne mal)</span>}
                </button>
              ))}
            </div>
            <div className="row" style={{ marginTop: 12 }}>
              {k > 0 && <button className="btn ghost sm" disabled={busy} onClick={() => setK(k - 1)}>← Décision précédente</button>}
              <button className="btn ghost sm right" disabled={busy} onClick={onClose}>Plus tard</button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ============================================================ le Premier ministre après les législatives
function Bar({ label, v }: { label: string; v: number }) {
  return <div className="pm-bar"><span>{label}</span><div className="bar ink"><i style={{ width: v + '%' }} /></div><b>{v}</b></div>;
}
export function PmChoixOverlay({ msg, onClose }: { msg: Message; onClose: () => void }) {
  const { s, pl, pol } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const [pick, setPick] = useState<string | null>(null);
  const [res, setRes] = useState<string | null>(msg.resolved ? msg.outcome ?? '' : null);
  const [busy, setBusy] = useState(false);
  const { cur, cards, cohab } = pmChoixCards(s, pl);
  const fem = pol.gender === 'F';
  const go = async () => {
    setBusy(true);
    const r = await dispatch({ t: 'elysee', step: 'pmchoix', msgId: msg.id, data: { pm: pick } });
    setBusy(false);
    if (!r.ok) { useGame.getState().notify(r.text); return; }
    setRes(r.text);
  };
  const card = (key: string, polId: string, head: string, survie: number, extra: React.ReactNode, cls = '') => {
    const p = s.pols[polId];
    if (!p) return null;
    return (
      <button key={key} data-noconfirm className={'pm-card ' + cls + (pick === key ? ' on' : '')} onClick={() => setPick(key)}>
        <div className="row" style={{ gap: 10 }}>
          <PolPortrait s={s} p={p} size={48} />
          <div style={{ minWidth: 0, textAlign: 'left' }}>
            <div className="caps-ink">{head}</div>
            <b className="ellipsis" style={{ display: 'block' }}>{p.name}</b>
            <div className="tiny muted ellipsis">{p.partyId ? s.parties[p.partyId]?.short : 'Société civile'} · {p.role}</div>
          </div>
        </div>
        <Bar label="Compétence" v={p.stats.competence} />
        <Bar label="Notoriété" v={Math.round(p.notoriete)} />
        <div className={'survie' + (survie < 35 ? ' bad' : survie > 60 ? ' good' : '')}>Survie à une censure : <b>{survie} %</b></div>
        {extra}
      </button>
    );
  };
  return (
    <div className="overlay paper-overlay">
      <Paper from="Le Secrétaire général" objet="Qui nommes-tu à Matignon ?" fem={fem} className="wide" stamp={res ? 'NOMMÉ' : null}>
        {res ? (
          <>
            <p className="pre" style={{ margin: '10px 0' }}>{res}</p>
            <button className="btn ink" onClick={onClose}>Retour au Bureau</button>
          </>
        ) : (
          <>
            <p className="pre" style={{ margin: '8px 0 12px' }}>{msg.body}</p>
            <div className="pm-cards">
              {cur && card(cur.polId, cur.polId, 'Le garder', cur.survie, <div className="tiny muted">Ton Premier ministre actuel.</div>)}
              {cards.map((c) => card(c.polId, c.polId, PM_PROFILS[c.profil]?.nom ?? c.profil, c.survie, <><div className="tiny plus">+ {PM_PROFILS[c.profil]?.plus}</div><div className="tiny moins">− {PM_PROFILS[c.profil]?.moins}</div></>))}
              {cohab && card('cohab', cohab.polId, cohab.player ? 'Cohabitation · l\'autre joueur' : 'Cohabitation', cohab.survie, (
                <>
                  <div className="tiny muted">{s.parties[cohab.partyId]?.name} et ses alliés : {cohab.seats} députés.</div>
                  <div className="tiny plus">+ Un gouvernement solide à l'Assemblée. C'est Matignon qui s'use.</div>
                  <div className="tiny moins">− Tu perds la politique intérieure : lois, budget, réformes. Tu gardes la défense et le monde.</div>
                </>
              ), 'cohab')}
            </div>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn ghost-ink" onClick={onClose}>Plus tard</button>
              <button className="btn ink right" disabled={!pick || busy} onClick={go}>{pick === 'cohab' ? 'Accepter la cohabitation' : pick === cur?.polId ? 'Le garder à Matignon' : 'Le nommer à Matignon'}</button>
            </div>
          </>
        )}
      </Paper>
    </div>
  );
}

// ============================================================ les panneaux du Bureau
export function BureauExtras() {
  const ctx = useMe();
  const setTab = useGame((x) => x.setTab);
  const dispatch = useGame((x) => x.dispatch);
  if (!ctx?.pl.elysee) return null;
  const { s, pl, pol } = ctx;
  const e = pl.elysee!;
  const fem = pol.gender === 'F';
  const actives = activeReformes(s);
  const next = rdvUpcoming(s, pl, 60).slice(0, 4);
  const g = s.govs['250'];
  const pm = g?.pmId ? s.pols[g.pmId] : undefined;
  const canDissolve = s.day - (g?.lastDissolution ?? -9999) >= 365 && !(s.countries['250'].electionType === 'Législatives' && s.countries['250'].nextElection);
  return (
    <>
      <Paper objet={`Les grandes réformes · ${actives.filter((r) => r.by === pl.id).length}/${MAX_REFORMES}`} fem={fem}>
        {actives.length ? actives.slice(0, 4).map((r) => (
          <div key={r.uid} className="ref-mini">
            <div className="row small"><b className="ellipsis">{REF_BY_ID[r.id]?.ico} {REF_BY_ID[r.id]?.nom}</b><span className="right tiny">{r.wait ? '✒ à décider' : ETAPES[r.etape]?.court}</span></div>
            <div className="ref-mini-bar">{ETAPES.map((_, i) => <i key={i} className={i < r.etape ? 'done' : i === r.etape ? 'on' : ''} />)}</div>
          </div>
        )) : <p className="small muted">{e.cohab ? 'En cohabitation, c\'est Matignon qui réforme.' : 'Aucune réforme en route. Les grandes réformes prennent des mois : mieux vaut commencer tôt.'}</p>}
        <button className="btn sm ink" style={{ marginTop: 8 }} onClick={() => setTab('reformes')}>Les réformes</button>
      </Paper>
      <Paper objet="L'année du président" fem={fem}>
        {next.length ? next.map((u) => (
          <div key={u.def.id + u.day} className="date-line"><span className="tiny muted">{u.day === s.day ? "aujourd'hui" : fmtDay(s, u.day)}</span><span className="small">{u.def.ico} {u.def.nom}</span></div>
        )) : <p className="small muted">Pas de grand rendez-vous dans les deux mois.</p>}
        {e.capAn && e.capAn.until >= s.day && <p className="tiny muted" style={{ marginTop: 6 }}>Thème en cours : <b>{e.capAn.theme.replace('_', ' ')}</b>, jusqu'au {fmtDay(s, e.capAn.until)}.</p>}
        {(e.vacances ?? -1) >= s.day && <p className="tiny muted" style={{ marginTop: 4 }}>🏖️ En vacances à Brégançon jusqu'au {fmtDay(s, e.vacances!)}.</p>}
      </Paper>
      <Paper objet="Ta stature" fem={fem}>
        <div className="figs">
          <div className="fig"><span>Poids de la France</span><b>{Math.round(e.poids ?? 50)}/100</b></div>
          <div className="fig"><span>Relation avec le Sénat</span><b>{Math.round(e.senat ?? 50)}/100</b></div>
          <div className="fig"><span>Crises gérées</span><b>{(e.crises ?? []).length}</b></div>
          <div className="fig"><span>Meilleure note</span><b>{(e.crises ?? []).map((c) => c.note).sort()[0] ?? '—'}</b></div>
        </div>
        {e.etiquette && <p className="small" style={{ marginTop: 8 }}>Le mot qui te colle : <b>« {e.etiquette.texte} »</b></p>}
      </Paper>
      {e.cohab && pm && (
        <Paper objet="La cohabitation" fem={fem} className="span2 cohab-paper">
          <div className="row" style={{ gap: 12 }}>
            <PolPortrait s={s} p={pm} size={56} />
            <div style={{ minWidth: 0 }}>
              <div className="tiny caps-ink">Premier ministre de cohabitation{e.cohab.player ? ' · l\'autre joueur' : ''}</div>
              <b style={{ fontSize: 17 }}>{pm.name}</b>
              <div className="tiny muted">{pm.partyId ? s.parties[pm.partyId]?.name : ''} · depuis le {fmtDay(s, e.cohab.since)} · confiance {Math.round(e.pmTrust)}/100</div>
            </div>
          </div>
          <div className="grid g2" style={{ marginTop: 10, gap: 10 }}>
            <div className="small"><b>À Matignon</b> : les lois, le budget, les réformes, le 49.3, l'ordre du jour du Conseil.</div>
            <div className="small"><b>À toi</b> : la défense et le monde, les réserves au Conseil, la signature des ordonnances et des nominations, la dissolution.</div>
          </div>
          <div className="row" style={{ marginTop: 10, gap: 8 }}>
            <button className="btn sm ghost-ink" disabled={!canDissolve} title={canDissolve ? '' : 'Pas de dissolution dans l\'année qui suit la précédente'} onClick={async () => {
              if (!window.confirm('Dissoudre l\'Assemblée nationale ? Législatives dans cinq semaines. Si ton camp gagne, la cohabitation s\'arrête. S\'il perd, elle continue.')) return;
              const r = await dispatch({ t: 'elysee', step: 'dissoudre', msgId: '' });
              useGame.getState().notify(r.text);
            }}>Dissoudre l'Assemblée</button>
            <span className="tiny muted">En cohabitation, c'est Matignon qui s'use : ton usure redescend doucement.</span>
          </div>
        </Paper>
      )}
    </>
  );
}

/** La crise en cours, en haut du Bureau. */
export function CriseBar() {
  const ctx = useMe();
  const setUI = useUI((x) => x.set);
  const st = ctx?.pl.elysee?.crise;
  if (!ctx || !st) return null;
  const def = CRISE_BY_ID[st.id];
  const m = st.wait ? ctx.pl.inbox.find((x) => x.id === st.wait && !x.resolved) : undefined;
  if (!def) return null;
  return (
    <div className={'crise-bar niv' + st.niveau}>
      <span className="crise-pulse" />
      <b>{def.ico} {NIVEAUX[st.niveau]} : {def.nom}</b>
      <span className="tiny">{m ? 'La cellule de crise t\'attend.' : 'La crise suit son cours.'}</span>
      {m && <button className="btn sm right" onClick={() => setUI({ elyseeOpen: m.id })}>Ouvrir la cellule de crise</button>}
    </div>
  );
}
