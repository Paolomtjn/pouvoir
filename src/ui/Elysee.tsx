// L'interface du mode Élysée : Le Bureau (l'accueil du président), le Conseil des ministres du mercredi,
// la semaine présidentielle, la feuille de route, le bilan des 100 jours, et la carte de transition du président élu.
import { lazy, Suspense, useEffect, useState } from 'react';
import { stamp as stampSound, plume } from './sound';
import { useGame, useMe } from '../store';
import { useUI } from './uiState';
import { fmtDay, weekday } from '../engine/core';
import { blockers } from '../engine/sim';
import { upcoming } from '../engine/rythme';
import { LAW_BY_ID } from '../data/laws';
import {
  mandateDay, mandateYear, ROMAN, morningNote, prioProgress, PRIORITES, DIL_BY_ID, fxLabels, ministerOf, grumpiest, titreOf,
  type ConseilP, type Fx, type Priorite,
} from '../engine/elysee';
import type { Message, Politician } from '../engine/types';
import { PolPortrait, LineChart, Safe } from './components';
import { BureauExtras, CriseBar } from './Elysee2';
import { BureauObjets } from './Elysee3';
import { showFx } from './FloatFx';
import { rdvUpcoming } from '../engine/calendrier';

const OfficeScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.OfficeScene })));
const ConseilScene = lazy(() => import('./three/Scenes3D').then((m) => ({ default: m.ConseilScene })));

const num1 = (v: number) => v.toFixed(1).replace('.', ',');
export const dots = (n: number) => '●'.repeat(Math.max(0, Math.min(5, n))) + '○'.repeat(Math.max(0, 5 - Math.min(5, n)));

/** Une feuille de papier officiel : en-tête « République française », expéditeur, date, objet. */
export function Paper({ from, date, objet, fem, children, className = '', stamp, style }: { from?: string; date?: string; objet?: string; fem?: boolean; children?: React.ReactNode; className?: string; stamp?: string | null; style?: React.CSSProperties }) {
  useEffect(() => { if (stamp) { plume(); setTimeout(stampSound, 220); } }, [stamp]);
  return (
    <div className={'paper ' + className} style={style}>
      <div className="paper-head"><span>République française</span><i /><span>Présidence de la République</span></div>
      {(from || date) && <div className="paper-from"><span>{from}</span><span>{date}</span></div>}
      {objet && (
        <>
          <div className="paper-note">Note pour {fem ? 'la Présidente' : 'le Président'} de la République</div>
          <div className="paper-obj">Objet : {objet}</div>
        </>
      )}
      {children}
      {stamp && <div className="stamp" key={stamp}>{stamp}</div>}
    </div>
  );
}

/** Les effets d'un choix, en petites étiquettes vertes ou rouges. */
export function FxChips({ fx, capital, extra }: { fx?: Fx; capital?: number; extra?: { t: string; good: boolean }[] }) {
  const l = [...fxLabels(fx, capital), ...(extra ?? [])];
  if (!l.length) return null;
  return <div className="fx-chips">{l.map((x, i) => <span key={i} className={'fx ' + (x.good ? 'up' : 'down')}>{x.t}</span>)}</div>;
}

/** La semaine du président : les rendez-vous fixes et les rendez-vous libres. */
export function WeekStrip({ compact }: { compact?: boolean }) {
  const { s, pl } = useMe()!;
  const setTab = useGame((x) => x.setTab);
  const setUI = useUI((x) => x.set);
  const monday = s.day - ((weekday(s) + 6) % 7);
  const NAMES = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
  const cohab = !!pl.elysee?.cohab;
  const FIXED: Record<number, { tpl: string; label: string }> = cohab
    ? { 2: { tpl: '_cohabconseil', label: 'Conseil des ministres (Matignon)' }, 4: { tpl: '_pmtete', label: 'Entretien avec Matignon' } }
    : { 0: { tpl: '_cabinet', label: 'Réunion de cabinet' }, 2: { tpl: '_conseil', label: 'Conseil des ministres' }, 4: { tpl: '_pmtete', label: 'Tête-à-tête avec Matignon' } };
  const rdvs = rdvUpcoming(s, pl, 7);
  return (
    <div className={'week' + (compact ? ' compact' : '')}>
      {NAMES.map((n, i) => {
        const day = monday + i;
        const f = FIXED[i];
        const msg = f ? pl.inbox.find((m) => m.ref?.tpl === f.tpl && m.day === day) : undefined;
        const today = day === s.day;
        const rdv = !f ? rdvs.find((u) => u.day === day) : undefined;
        const st = msg ? (msg.resolved ? (msg.resolved === 'pm' || msg.outcome?.startsWith('(') ? '↺' : '✓') : today ? '◀' : '') : '';
        const open = () => {
          if (!f) { setTab('agenda'); return; }
          if (!msg) return;
          if (f.tpl === '_conseil' || f.tpl === '_cohabconseil') setTab('conseil');
          else { setUI({ selMsg: msg.id }); setTab('inbox'); }
        };
        return (
          <button key={i} className={'week-day' + (today ? ' today' : '') + (day < s.day ? ' past' : '') + (f ? ' fixed' : '')} onClick={open}>
            <span className="wd">{compact ? n.slice(0, 3) : n}</span>
            <span className="wl">{f ? f.label : rdv ? `${rdv.def.ico} ${rdv.def.nom}` : 'Rendez-vous libre'}</span>
            {st && <span className="ws">{st}</span>}
            {!f && !rdv && day >= s.day && <span className="ws plus">+</span>}
          </button>
        );
      })}
      <div className="week-foot tiny">Rendez-vous libres : <b>{pl.creneaux}</b> / {pl.creneauxMax} · ils reviennent chaque lundi</div>
    </div>
  );
}

function Figure({ k, v, bad }: { k: string; v: string; bad?: boolean }) {
  return <div className="fig"><span>{k}</span><b className={bad ? 'bad' : ''}>{v}</b></div>;
}

/** Le Bureau : l'écran d'accueil du président. */
export function Bureau() {
  const ctx = useMe();
  const setTab = useGame((x) => x.setTab);
  const setUI = useUI((x) => x.set);
  if (!ctx?.pl.elysee) return null;
  const { s, pl, pol, country, party } = ctx;
  const e = pl.elysee!;
  const g = s.govs['250'];
  const pm = g?.pmId ? s.pols[g.pmId] : undefined;
  const block = blockers(s, pl);
  const day = mandateDay(s, pl);
  const fem = pol.gender === 'F';
  const todo = pl.inbox.filter((m) => !m.resolved && (m.choices?.length || m.kind === 'elysee'));
  const prio = prioProgress(pl);
  const hist = (pl.hist ?? []).filter((h) => h.approval !== undefined && h.day >= e.since - 7);
  const pts: [number, number][] = [...hist.map((h) => [h.day, h.approval!] as [number, number]), [s.day, Math.round(country.approval)]];
  const up = [...rdvUpcoming(s, pl, 90).map((u) => ({ day: u.day, label: `${u.def.ico} ${u.def.nom}` })), ...upcoming(s, pl).filter((u) => !/tour de la présidentielle|parrainages|Débat|réunion d'équipe/.test(u.label))].sort((a, b) => a.day - b.day);
  const une = s.news.find((n) => n.countryId === '250');
  const low = grumpiest(s);
  const tension = Math.round(g?.mods?.tension ?? 30);
  const openMsg = (m: Message) => {
    if (m.ref?.tpl === '_conseil') setTab('conseil');
    else if (m.kind === 'elysee') setUI({ elyseeOpen: m.id });
    else { setUI({ selMsg: m.id }); setTab(m.kind === 'debate' ? 'debat' : 'inbox'); }
  };
  return (
    <div className="fadein bureau">
      <div className="bureau-hero">
        <Safe fallback={null}>
          <Suspense fallback={null}>
            <OfficeScene me={pol.avatar} color={party?.color ?? '#c9a24a'} height={240} focusY={0.55} />
          </Suspense>
        </Safe>
        <BureauObjets />
        <div className="bureau-hero-txt">
          <div className="caps">Le Bureau</div>
          <h1>{titreOf(pol)}</h1>
          <div className="small">{fmtDay(s, s.day, true)} · Jour {day} du mandat · An {ROMAN[mandateYear(s, pl)]}</div>
        </div>
      </div>

      <CriseBar />
      {block.length > 0 && (
        <div className="paper urgent-bar">
          <b>Sur ton bureau, ça ne peut pas attendre</b>
          {block.slice(0, 4).map((m) => (
            <button key={m.id} className="todo-line" onClick={() => openMsg(m)}><span className="dot-red" />{m.subject}<span className="right tiny">{m.from}</span></button>
          ))}
        </div>
      )}

      <div className="bureau-grid">
        <Paper from={`Le Secrétaire général`} date={fmtDay(s, s.day)} objet="La note du matin" fem={fem}>
          <ol className="note-list">{morningNote(s, pl).map((l, i) => <li key={i}>{l}</li>)}</ol>
        </Paper>
        <Paper objet={`Le Parapheur · ${todo.length} en attente`} fem={fem}>
          {todo.slice(0, 5).map((m) => (
            <button key={m.id} className="todo-line" onClick={() => openMsg(m)}>
              <span className={m.urgent ? 'dot-red' : 'dot-ink'} />
              <span className="ellipsis">{m.subject}</span>
            </button>
          ))}
          {!todo.length && <p className="small muted">Rien à signer pour le moment.</p>}
          <button className="btn sm ink" style={{ marginTop: 8 }} onClick={() => setTab('inbox')}>Ouvrir le Parapheur</button>
        </Paper>
        <Paper objet="Cette semaine" fem={fem}><WeekStrip compact /></Paper>

        <Paper objet="Le pays en six chiffres" fem={fem}>
          <div className="figs">
            <Figure k="Chômage" v={num1(country.unemployment) + ' %'} bad={country.unemployment > 8} />
            <Figure k="Inflation" v={num1(country.inflation) + ' %'} bad={country.inflation > 3} />
            <Figure k="Croissance" v={num1(country.growth) + ' %'} bad={country.growth < 0.8} />
            <Figure k="Déficit" v={num1(country.deficit) + ' %'} bad={country.deficit > 3} />
            <Figure k="Dette" v={Math.round(country.debt) + ' %'} bad={country.debt > 110} />
            <Figure k="Tension sociale" v={tension + '/100'} bad={tension > 55} />
          </div>
        </Paper>
        <Paper objet={`Feuille de route des 100 jours · ${e.bilan100 ? 'bilan fait' : `Jour ${Math.min(day, 100)}/100`}`} fem={fem} className="span2">
          <div className="prio-rows">
            {prio.map(({ p, done, n }) => (
              <div key={p.id} className="prio-row">
                <div className="row"><b>{p.ico} {p.nom}</b><span className="right tiny">{n}/3</span></div>
                <div className="bar ink"><i style={{ width: (n / 3) * 100 + '%' }} /></div>
                <ul>{p.objectifs.map((o, i) => <li key={i} className={done[i] ? 'ok' : ''}>{done[i] ? '✓' : '○'} {o.label}</li>)}</ul>
              </div>
            ))}
          </div>
        </Paper>

        <Paper objet="Ta popularité depuis l'investiture" fem={fem} className="span2">
          {pts.length > 2 ? <LineChart series={[{ id: 'pop', name: 'Popularité', color: '#a8812f', pts }]} days={[pts[0][0], Math.max(pts[0][0] + 1, s.day)]} fmtX={(d) => fmtDay(s, d).split(' ').slice(0, 2).join(' ')} height={170} /> : <p className="small muted">La courbe se dessinera au fil des semaines. Aujourd'hui : <b>{Math.round(country.approval)} %</b>.</p>}
        </Paper>
        {!e.cohab && <Paper objet="Matignon et le Conseil" fem={fem}>
          {pm && (
            <div className="row" style={{ gap: 10, marginBottom: 8 }}>
              <PolPortrait s={s} p={pm} size={46} />
              <div style={{ minWidth: 0 }}>
                <div className="tiny caps-ink">Premier ministre</div>
                <b className="ellipsis" style={{ display: 'block' }}>{pm.name}</b>
                <div className="tiny muted">Confiance Élysée–Matignon : {Math.round(e.pmTrust)}/100</div>
              </div>
            </div>
          )}
          <div className="small">Ambiance au Conseil : <b className="gold-ink">{dots(e.ambiance)}</b></div>
          {low && <div className="tiny muted" style={{ marginTop: 4 }}>Le plus mécontent : {low.p.name} ({low.pf}), loyauté {low.p.stats.loyaute}</div>}
          <button className="btn sm ink" style={{ marginTop: 8 }} onClick={() => setTab('conseil')}>Le Conseil des ministres</button>
        </Paper>}
        <BureauExtras />

        <Paper objet="La une du jour" fem={fem}>
          {une ? <><div className="tiny caps-ink">{une.media ?? 'AFP'}</div><h3 className="une">« {une.title} »</h3></> : <p className="small muted">Rien à la une.</p>}
          <button className="btn sm ink" style={{ marginTop: 8 }} onClick={() => setTab('presse')}>Revue de presse</button>
        </Paper>
        <Paper objet="Les grandes dates du mandat" fem={fem}>
          {e.dates.slice().reverse().slice(0, 6).map((d, i) => <div key={i} className="date-line"><span className="tiny muted">{fmtDay(s, d.day)}</span><span className="small">{d.text}</span></div>)}
        </Paper>
        <Paper objet="Ton capital politique" fem={fem}>
          <div className="big-num">{Math.round(e.capital)}<small>/100</small></div>
          <div className="bar ink"><i style={{ width: e.capital + '%' }} /></div>
          <p className="tiny muted" style={{ marginTop: 6 }}>C'est ta capacité à imposer des choses difficiles. Un 49.3 en coûte 15, un compromis au Conseil 3 à 5, changer de Premier ministre 20. Tu en regagnes avec les lois votées, les objectifs tenus et une bonne popularité.</p>
        </Paper>
      </div>
      <Exceptionnels />
      {up[0] && (
        <div className="paper next-bar">
          <span className="caps-ink">Prochain grand rendez-vous</span>
          <b>{up[0].label}</b>
          <span className="right small">{up[0].day === s.day ? "aujourd'hui" : `dans ${up[0].day - s.day} jour${up[0].day - s.day > 1 ? 's' : ''}`}</span>
        </div>
      )}
    </div>
  );
}

/** Les pouvoirs exceptionnels : la dissolution, le référendum, la démission. */
function Exceptionnels() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  if (!ctx?.pl.elysee) return null;
  const quit = async () => {
    if (!window.confirm('Démissionner de la présidence de la République ? Le président du Sénat assurera l\'intérim et une présidentielle anticipée aura lieu dans un mois. C\'est définitif.')) return;
    const r = await dispatch({ t: 'elysee', step: 'demission', msgId: '' });
    useGame.getState().notify(r.text);
  };
  return (
    <div className="paper exceptionnels">
      <span className="caps-ink">Les pouvoirs exceptionnels</span>
      <button className="btn sm ghost-ink" onClick={() => setTab('agenda')}>Dissolution, référendum, article 16…</button>
      <button className="btn sm ghost-ink right" onClick={quit}>Démissionner</button>
    </div>
  );
}

/** Le Conseil des ministres du mercredi : textes, nominations, l'arbitrage du jour, la communication. */
export function ConseilScreen() {
  const ctx = useMe();
  const dispatch = useGame((x) => x.dispatch);
  const setTab = useGame((x) => x.setTab);
  const [pick, setPick] = useState<string | null>(null);
  const [nom, setNom] = useState<string | null>(null);
  const [res, setRes] = useState<string[] | null>(null);
  const [reporter, setReporter] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [premier, setPremier] = useState(false);
  if (!ctx) return null;
  const { s, pl, pol, party } = ctx;
  // le Premier ministre joueur (cohabitation) prépare et tranche le Conseil ; le président préside
  const mat = !pl.elysee && !!pl.matignon;
  const e = pl.elysee ?? (mat ? s.players.find((x) => x.id === pl.matignon!.presId)?.elysee : undefined);
  const m = pl.inbox.find((x) => !x.resolved && x.ref?.tpl === '_conseil');
  if (!e) return <p className="muted">Le Conseil des ministres est réservé au président.</p>;
  const g = s.govs['250'];
  const fem = pol.gender === 'F';
  const p = m?.ref?.p as ConseilP | undefined;
  const d = p ? DIL_BY_ID[p.dil] : undefined;
  const A = d ? ministerOf(s, d.a) : undefined;
  const B = d ? ministerOf(s, d.b) : undefined;
  // autour de la table : d'abord les deux ministres qui s'opposent
  const mins = (g?.ministers ?? []).map((x) => s.pols[x.polId]).filter((x): x is Politician => !!x);
  const order = [A, B, ...mins.filter((x) => x !== A && x !== B)].filter((x): x is Politician => !!x).slice(0, 8);
  const seat = (x: Politician) => ({ a: x.avatar, color: (x.partyId && s.parties[x.partyId]?.color) || '#4a5568', name: x.name });
  const pm = g?.pmId ? s.pols[g.pmId] : undefined;
  const scene = (
    <Safe fallback={null}>
      <Suspense fallback={<div style={{ height: 250 }} />}>
        <ConseilScene me={pol.avatar} meColor={party?.color ?? '#c9a24a'} pm={pm ? seat(pm) : undefined} ministers={order.map(seat)} speaking={d && !pick ? 0 : pick === 'B' ? 1 : pick ? 'me' : null} height={250} />
      </Suspense>
    </Safe>
  );
  const close = async (byPM = false) => {
    if (!m || busy) return;
    setBusy(true);
    const wasFirst = !mat && (e?.conseils ?? 1) === 0;
    const r = mat ? await dispatch({ t: 'matignon', step: 'conseil', msgId: m.id, data: { pick, nom } }) : byPM ? await dispatch({ t: 'elysee', step: 'renvoi', msgId: m.id }) : await dispatch({ t: 'elysee', step: 'conseil', msgId: m.id, data: { pick, nom, reporter } });
    setBusy(false);
    if (!r.ok) { useGame.getState().notify(r.text); return; }
    const ch = d?.choix.find((x) => x.id === pick);
    if (ch && !byPM) showFx(ch.fx, mat ? undefined : ch.capital);
    setPremier(wasFirst);
    setReporter([]);
    setRes(r.data?.lines ?? r.text.split('\n'));
    setPick(null);
    setNom(null);
  };
  if (res) {
    return (
      <div className="fadein conseil">
        {scene}
        <Paper objet={mat ? undefined : `Fin du Conseil — ${fmtDay(s, s.day, true)}`} from={mat ? `Matignon · fin du Conseil` : undefined} date={mat ? fmtDay(s, s.day, true) : undefined} fem={fem} stamp="CONSEIL CLOS">
          <div className="recap">{res.map((l, i) => <p key={i} className={l.startsWith('   ') ? 'sub' : ''}>{l.trim()}</p>)}</div>
          {premier && (
            <div className="photo-gouv fadein">
              <div className="tiny caps-ink">📸 La photo officielle du gouvernement, sur le perron de l'Élysée</div>
              <div className="photo-row">{[...(pm ? [pm] : []), ...mins].slice(0, 14).map((x) => <span key={x.id} title={x.name}><PolPortrait s={s} p={x} size={34} /></span>)}</div>
            </div>
          )}
          <button className="btn ink" style={{ marginTop: 12 }} onClick={() => { setRes(null); setTab('accueil'); }}>Retour au Bureau</button>
        </Paper>
      </div>
    );
  }
  if (!m || !p || !d) {
    const nextWed = s.day + ((3 - weekday(s) + 7) % 7 || 7);
    return (
      <div className="fadein conseil">
        {scene}
        <Paper objet={e.cohab ? 'Le Conseil des ministres · cohabitation' : 'Le Conseil des ministres'} fem={fem}>
          {e.cohab && <p style={{ marginBottom: 8 }}>{mat ? 'Chaque mercredi, c\'est toi qui prépares l\'ordre du jour et qui tranches. Le président préside, et peut exprimer des réserves.' : 'Cohabitation : c\'est Matignon qui prépare l\'ordre du jour et qui tranche. Tu présides. Après chaque Conseil, une note arrive dans le Parapheur : tu peux exprimer des réserves, ou refuser de signer une nomination.'}</p>}
          <p>Pas de Conseil aujourd'hui. Le prochain se tiendra le <b>{fmtDay(s, nextWed, true)}</b>, à 10 heures, salon Murat.</p>
          <p className="small" style={{ marginTop: 8 }}>Ambiance autour de la table : <b className="gold-ink">{dots(e.ambiance)}</b> · {e.conseils} Conseil{e.conseils > 1 ? 's' : ''} depuis l'investiture</p>
          {e.gagnes && Object.keys(e.gagnes).length > 0 && <p className="tiny muted" style={{ marginTop: 4 }}>Qui gagne le plus souvent tes arbitrages : {Object.entries(e.gagnes).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} (${v})`).join(', ')}. Un ministre qui perd trois fois de suite menace de partir.</p>}
          {e.lastConseil && (
            <div className="recap" style={{ marginTop: 10 }}>
              <div className="tiny caps-ink">Le dernier Conseil ({fmtDay(s, e.lastConseil.day)})</div>
              {e.lastConseil.lines.map((l, i) => <p key={i} className={l.startsWith('   ') ? 'sub' : ''}>{l.trim()}</p>)}
            </div>
          )}
        </Paper>
        <Paper objet="Autour de la table : la loyauté de tes ministres" fem={fem} style={{ marginTop: 12 }}>
          <div className="loy-list">
            {(g?.ministers ?? []).map((x) => { const mm = s.pols[x.polId]; if (!mm) return null; return (
              <div key={x.portfolio} className="loy-row"><span className="small ellipsis">{x.portfolio} · <b>{mm.name}</b></span><div className="bar ink"><i style={{ width: mm.stats.loyaute + '%', background: mm.stats.loyaute < 30 ? '#b5121b' : undefined }} /></div><span className="tiny">{mm.stats.loyaute}</span></div>
            ); })}
          </div>
        </Paper>
      </div>
    );
  }
  const capOf = (c: (typeof d.choix)[number]) => c.capital;
  return (
    <div className="fadein conseil">
      {scene}
      <Paper from="Secrétariat général du gouvernement" date={`${fmtDay(s, s.day, true)}, 10 h · Salon Murat`} fem={fem}>
        <h2 className="paper-title">Conseil des ministres{mat ? ' · Matignon prépare' : ''}</h2>
        <div className="odj">
          <section>
            <h4>A. Les textes</h4>
            {(p.reformes ?? []).map((rf) => (
              <div key={rf.uid} className="row small" style={{ gap: 8, marginBottom: 4 }}>
                <span>📜 Projet de loi « {rf.nom} » : à adopter, puis direction le Parlement.</span>
                <label className="right tiny row" style={{ gap: 4 }}><input type="checkbox" checked={reporter.includes(rf.uid)} onChange={(ev) => setReporter((x) => (ev.target.checked ? [...x, rf.uid] : x.filter((y) => y !== rf.uid)))} />Reporter d'une semaine</label>
              </div>
            ))}
            {p.textes.length ? p.textes.map((id) => (
              <div key={id} className="row small" style={{ gap: 8, marginBottom: 4 }}><span>Projet de loi « {LAW_BY_ID[id]?.name ?? id} » : prêt pour le Parlement.</span><button className="btn sm ink right" onClick={() => setTab('gouv')}>Le présenter →</button></div>
            )) : <p className="small muted">Aucun texte prêt cette semaine.</p>}
          </section>
          {p.nom && (
            <section>
              <h4>B. Les nominations · {p.nom.poste}</h4>
              <div className="grid g2">
                {p.nom.cands.map((c) => (
                  <button key={c.id} data-noconfirm className={'pick-card' + (nom === c.id ? ' on' : '')} onClick={() => setNom(c.id)}>
                    <b>{c.name}</b>
                    <span className="tiny">Compétence {c.comp} · Loyauté envers toi {c.loy}</span>
                    <span className="tiny muted">{c.desc}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          <section>
            <h4>{p.nom ? 'C' : 'B'}. L'arbitrage du jour · {d.titre}{p.retour ? ' (le dossier revient)' : ''}</h4>
            <p className="small" style={{ marginBottom: 10 }}>{d.contexte}</p>
            <div className="duel">
              {[{ who: A, pf: d.a, phrase: d.phraseA }, { who: B, pf: d.b, phrase: d.phraseB }].map((x, i) => (
                <div key={i} className={'duel-side' + (i ? ' right' : '')}>
                  {x.who && <PolPortrait s={s} p={x.who} size={52} />}
                  <div>
                    <div className="tiny caps-ink">{x.pf}</div>
                    <b className="small">{x.who?.name}</b>
                    <div className="bubble">« {x.phrase} »</div>
                  </div>
                </div>
              ))}
              <div className="duel-vs">⚔</div>
            </div>
            <div className="col" style={{ gap: 6, marginTop: 10 }}>
              {d.choix.map((c) => {
                const loy = [c.loy?.a ? { t: `${A?.name ?? d.a} ${c.loy.a > 0 ? '+' : '−'}${Math.abs(c.loy.a)} loyauté`, good: c.loy.a > 0 } : null, c.loy?.b ? { t: `${B?.name ?? d.b} ${c.loy.b > 0 ? '+' : '−'}${Math.abs(c.loy.b)} loyauté`, good: c.loy.b > 0 } : null].filter(Boolean) as { t: string; good: boolean }[];
                const tooPoor = !mat && !!capOf(c) && e.capital + (capOf(c) ?? 0) < 0;
                return (
                  <button key={c.id} data-noconfirm disabled={tooPoor} className={'pick-card wide' + (pick === c.id ? ' on' : '')} onClick={() => setPick(c.id)}>
                    <span className="row" style={{ gap: 8 }}><b>{c.label}</b><span className="tiny caps-ink right">{c.id === 'A' ? `raison à : ${d.a}` : c.id === 'B' ? `raison à : ${d.b}` : 'compromis'}</span></span>
                    <FxChips fx={c.fx} capital={mat ? undefined : c.capital} extra={loy} />
                    {c.risque && <span className="tiny muted">Risque ({Math.round(c.risque.chance * 100)} %) : {c.risque.texte}</span>}
                  </button>
                );
              })}
              <button data-noconfirm className={'pick-card wide' + (pick === 'D' ? ' on' : '')} onClick={() => setPick('D')}>
                <b>Renvoyer le dossier</b>
                <FxChips extra={[{ t: 'Il revient dans 3 semaines, plus urgent', good: false }, { t: 'Les deux ministres −3 loyauté', good: false }]} />
              </button>
            </div>
          </section>
          {p.comm && (
            <section>
              <h4>{p.nom ? 'D' : 'C'}. La communication · {p.comm.ministre}</h4>
              <p className="small">{ministerOf(s, p.comm.ministre)?.name ?? 'Le ministre'} : « {p.comm.texte} »</p>
            </section>
          )}
        </div>
        <div className="row wrap" style={{ gap: 8, marginTop: 14, alignItems: 'center' }}>
          <span className="small">Ambiance : <b className="gold-ink">{dots(e.ambiance)}</b>{mat ? ' · Matignon tranche, le président peut exprimer des réserves' : <> · Capital politique : <b>{Math.round(e.capital)}</b></>}</span>
          {!mat && <button className="btn ghost-ink right" disabled={busy} onClick={() => close(true)}>Laisser le Premier ministre présider</button>}
          <button className="btn ink" disabled={busy || !pick || (!!p.nom && !nom)} onClick={() => close(false)}>{!pick ? 'Tranche l\'arbitrage' : p.nom && !nom ? 'Choisis la nomination' : 'Clore le Conseil'}</button>
        </div>
      </Paper>
    </div>
  );
}

/** Les cartes des 8 priorités : on en choisit trois. */
export function PrioPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="grid g4 prio-pick">
      {PRIORITES.map((p: Priorite) => {
        const on = value.includes(p.id);
        return (
          <button key={p.id} data-noconfirm className={'pick-card' + (on ? ' on' : '')} disabled={!on && value.length >= 3} onClick={() => onChange(on ? value.filter((x) => x !== p.id) : [...value, p.id])}>
            <b style={{ fontSize: 16 }}>{p.ico} {p.nom}</b>
            <ul className="tiny">{p.objectifs.map((o, i) => <li key={i}>{o.label}</li>)}</ul>
          </button>
        );
      })}
    </div>
  );
}

/** La feuille de route, pour un président qui n'a pas eu de cérémonie (partie lancée en chef d'État). */
export function FeuilleOverlay({ msgId, onClose }: { msgId: string; onClose: () => void }) {
  const { pol } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setUI = useUI((x) => x.set);
  const [v, setV] = useState<string[]>([]);
  return (
    <div className="overlay paper-overlay">
      <Paper from="Le Secrétaire général" objet="Votre feuille de route des 100 jours" fem={pol.gender === 'F'} className="wide">
        <p style={{ margin: '8px 0 12px' }}>{titreOf(pol)}, quelles sont vos trois priorités ? Elles s'afficheront en permanence sur votre bureau. Chaque priorité tenue en entier au bout de 100 jours rapporte du capital politique et de la popularité.</p>
        <PrioPicker value={v} onChange={setV} />
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn ghost-ink" onClick={onClose}>Plus tard</button>
          <button className="btn ink right" disabled={v.length < 3} onClick={async () => { const r = await dispatch({ t: 'elysee', step: 'feuille', msgId, data: { priorites: v } }); if (r.ok) { setUI({ bascule: Date.now() }); onClose(); } else useGame.getState().notify(r.text); }}>✒ Signer la feuille de route ({v.length}/3)</button>
        </div>
      </Paper>
    </div>
  );
}

/** Le bulletin des 100 jours, comme une édition spéciale. */
export function Bilan100Overlay({ msg, onClose }: { msg: Message; onClose: () => void }) {
  const dispatch = useGame((x) => x.dispatch);
  const b = msg.ref!.p as { notes: { k: string; v: number }[]; mot: string; full: number; satisfaits: number; avg: number };
  return (
    <div className="overlay paper-overlay">
      <div className="paper journal">
        <div className="journal-top">Édition spéciale</div>
        <h1>Les 100 jours du président</h1>
        <div className="journal-rule" />
        {b.notes.map((n) => (
          <div key={n.k} className="journal-note"><span>{n.k}</span><div className="bar ink"><i style={{ width: (n.v / 20) * 100 + '%' }} /></div><b>{n.v}/20</b></div>
        ))}
        <div className="journal-rule" />
        <p className="small"><b>Sondage</b> : « Êtes-vous satisfait du président ? » Oui {b.satisfaits} % · Non {100 - b.satisfaits} %</p>
        <p className="small" style={{ marginTop: 6 }}>Priorités tenues en entier : <b>{b.full} sur 3</b>{b.full ? ` · capital politique +${b.full * 5}, popularité +${b.full * 2}` : ''}. L'état de grâce est terminé.</p>
        <h2 className="journal-mot">{b.mot}</h2>
        <button className="btn ink" onClick={async () => { await dispatch({ t: 'elysee', step: 'lu', msgId: msg.id }); onClose(); }}>Fermer le journal</button>
      </div>
    </div>
  );
}

/** Entre la victoire et la passation : la carte du président élu, sur l'accueil. */
export function TransitionCard() {
  const { s } = useMe()!;
  const P = s.fr.pres;
  const left = Math.max(0, (P.passation ?? s.day) - s.day);
  const role = useGame((x) => x.role);
  return (
    <div className="paper transition-card" style={{ marginBottom: 14 }}>
      <div className="caps-ink">Président·e élu·e de la République</div>
      <h2 style={{ margin: '4px 0 6px' }}>Passation de pouvoir le {fmtDay(s, P.passation ?? s.day, true)}{left ? ` · J-${left}` : ''}</h2>
      <p className="small">La campagne est finie : les sondages, les meetings et les parrainages, c'est terminé. À la passation, tout change : la cérémonie à l'Élysée, ton Premier ministre, tes premières signatures, ta feuille de route des 100 jours… puis Le Bureau, le Parapheur et le Conseil des ministres chaque mercredi.</p>
      {(role === 'solo' || role === 'hotseat') && left > 0 && <button className="btn ink" style={{ marginTop: 10 }} onClick={() => useGame.getState().fastForward(left)}>⏩ Aller jusqu'à la passation</button>}
    </div>
  );
}
