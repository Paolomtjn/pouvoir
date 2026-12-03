import { lazy, Suspense } from 'react';
import { useGame, useMe } from '../../store';
import { blockers } from '../../engine/sim';
import { fmtDay, isHeadOfState, pollOf, candidacyOf } from '../../engine/core';
import { money, Fold, Chev, PolPortrait } from '../components';
import SaveCenter from '../SaveCenter';
import Dashboard from './Dashboard';
import Inbox from './Inbox';
import Agenda from './Agenda';
import Media from './Media';
import Debate from './Debate';
import Polls from './Polls';
import Campaign from './Campaign';
import Party from './Party';
import Character from './Character';
import News, { Chat } from './News';
import ElectionNight from './ElectionNight';
import Presse from './Presse';
import Secrets from './Secrets';
import Team from './Team';
import Reseau from './Reseau';
import Groupes from './Groupes';
import Francais from './Francais';
import Histoire from './Histoire';
import Primaire from './Primaire';
import International from './International';
import Duo, { PingLayer, PresenceSync, presenceOf } from './Duo';
import { Bureau, ConseilScreen, FeuilleOverlay, Bilan100Overlay } from '../Elysee';
import Investiture from '../Investiture';
import { ReformesScreen, RdvOverlay, CriseOverlay, PmChoixOverlay } from '../Elysee2';
import { TransitionOverlay, VoteOverlay, BarometreOverlay, WhyKpi, ParlementPanel, PaysPanel, MondePanel, PressePanel, CabinetPanel, GouvPanel, HistoirePanel, OppositionPanel, DuoPanel } from '../Elysee3';
import { FloatFx } from '../FloatFx';
import { reformRole } from '../../engine/reformes';
import { CRISE_BY_ID, NIVEAUX } from '../../engine/crises';
import { elyseeOn, isPresidentElu, mandateDay, mandateYear, ROMAN } from '../../engine/elysee';
import { campSeats } from '../../engine/politics';
import { useUI } from '../uiState';
import { primaireOf, primairePossible } from '../../engine/primaire';
import { Previously, FirstVisit, Tutorial, PendingDecisions, DraftOverlay, FFSummary, PrologueOverlay } from '../Overlays';
import { LANGS, currentLang, setLang } from '../../i18n';
import { seasonOf } from '../../engine/rythme';
import { ceremony } from '../../engine/multi2';
import { idbGet } from '../../idb';
import { schedule } from '../../engine/events';
import { advanceDay } from '../../engine/sim';
import { listSlots, saveToSlot, loadSlot, deleteSlot, exportSave, importSave, shareSave, type SlotMeta } from '../../store';
import { soundOn, setSoundOn } from '../sound';
import { useEffect, useState } from 'react';

const Government = lazy(() => import('./Government'));
const Parliament = lazy(() => import('./Parliament'));
const World = lazy(() => import('./World'));

export default function Game() {
  const ctx = useMe();
  const tab = useGame((x) => x.tab);
  const setTab = useGame((x) => x.setTab);
  const running = useGame((x) => x.running);
  const ffBusy = useGame((x) => !!(x as any).ffBusy);
  const toggleRun = useGame((x) => x.toggleRun);
  const role = useGame((x) => x.role);
  const netStatus = useGame((x) => x.netStatus);
  const overlay = useGame((x) => x.overlay);
  const handoff = useGame((x) => x.handoff);
  const takeHandoff = useGame((x) => x.takeHandoff);
  const speed = useGame((x) => x.speed);
  const focusMode = useGame((x) => x.focus);
  const setSpeed = useGame((x) => x.setSpeed);
  const elyseeOpen = useUI((x) => x.elyseeOpen);
  const bascule = useUI((x) => x.bascule ?? 0);
  const setUI = useUI((x) => x.set);
  // la cérémonie d'investiture s'ouvre d'elle-même, une fois par session
  const invMsg = ctx?.pl.inbox.find((m) => !m.resolved && (m.ref?.tpl === '_ceremonie' || m.ref?.tpl === '_feuille'));
  useEffect(() => {
    if (invMsg && !AUTO_OPENED.has(invMsg.id) && !useGame.getState().overlay) {
      AUTO_OPENED.add(invMsg.id);
      setUI({ elyseeOpen: invMsg.id });
    }
  }, [invMsg?.id]);
  // la cellule de crise s'ouvre d'elle-même (une fois), quand l'écran est libre
  const criseMsg = ctx?.pl.inbox.find((m) => !m.resolved && (m.ref?.tpl === '_crise' || m.ref?.tpl === '_vote'));
  const ffSummary = useGame((x) => x.ffSummary);
  useEffect(() => {
    if (criseMsg && !AUTO_OPENED.has(criseMsg.id) && !useGame.getState().overlay && !ffSummary) {
      AUTO_OPENED.add(criseMsg.id);
      setUI({ elyseeOpen: criseMsg.id });
    }
  }, [criseMsg?.id, !!ffSummary]);
  if (!ctx) return null;
  const { s, pl, pol, country, party } = ctx;
  const chef = isHeadOfState(s, pl);
  const el = elyseeOn(s, pl);
  const elu = isPresidentElu(s, pl);
  // une scène reste ouverte après la décision, le temps de lire le résultat (elle se ferme avec son bouton)
  const openEl = pl.inbox.find((m) => m.id === elyseeOpen && (!m.resolved || ['_rdv', '_crise', '_pmchoix', '_transition'].includes(m.ref?.tpl ?? '')));
  const myBlock = blockers(s, pl);
  const other = s.players.find((p) => p.id !== pl.id);
  const otherBlock = other ? blockers(s, other).length : 0;
  const unread = pl.inbox.filter((m) => !m.read).length;
  const debatePending = pl.inbox.some((m) => m.kind === 'debate' && !m.resolved);
  const fr = country.id === '250';
  const cand = candidacyOf(s, pol.id);
  const multi = s.players.length > 1;
  const hotseat = role === 'hotseat';
  const clientRunning = role === 'client' && multi && s.players.every((p) => p.ready);
  const isRunning = running || clientRunning;

  let label = 'Continuer ▶';
  let action = toggleRun;
  if (myBlock.length) {
    label = `Répondre (${myBlock.length})`;
    const elMsg = myBlock.find((m) => m.kind === 'elysee');
    action = () => {
      if (elMsg?.ref?.tpl === '_conseil') setTab('conseil');
      else if (elMsg) setUI({ elyseeOpen: elMsg.id });
      else setTab(myBlock.some((m) => m.kind === 'debate') ? 'debat' : 'inbox');
    };
  } else if (isRunning) label = '⏸ Pause';
  else if (el && (role === 'solo' || (hotseat && (!other || other.ready)))) {
    // à l'Élysée, le temps avance semaine par semaine (il s'arrête sur les rendez-vous et les urgences)
    label = ffBusy ? '⏳ La semaine passe…' : 'Semaine suivante ▶';
    action = () => { if (!ffBusy) useGame.getState().fastForward(7); };
  } else if (el && hotseat && other) {
    // à deux sur le même appareil : le président finit sa semaine, puis l'autre joueur joue la sienne
    label = `Au tour de ${other.pseudo} ▶`;
  }
  else if (multi && pl.ready) label = otherBlock ? `${other!.pseudo} doit répondre…` : `En attente de ${other!.pseudo}…`;

  const reelection = el && s.day >= s.fr.pres.round1 - 400;
  const conseilPending = pl.inbox.some((m) => !m.resolved && m.ref?.tpl === '_conseil');
  const refRole = fr ? reformRole(s, pl) : null;
  const refWait = (s.reformes ?? []).filter((r) => r.status === 'encours' && r.by === pl.id && r.wait).length;
  const crise = el ? pl.elysee!.crise : undefined;
  const todoEl = pl.inbox.filter((m) => !m.resolved && (m.choices?.length || m.kind === 'elysee')).length;
  const navCampagne: { id: string; ico: string; label: string; badge?: number; show?: boolean }[] = [
    { id: 'accueil', ico: '🏠', label: 'Accueil' },
    { id: 'duo', ico: '👀', label: other ? `${other.pseudo} (l'autre joueur)` : "L'autre joueur", show: multi },
    { id: 'inbox', ico: '✉️', label: 'Boîte de réception', badge: unread },
    { id: 'agenda', ico: '📅', label: 'Agenda et actions' },
    { id: 'medias', ico: '🎙️', label: 'Médias et réseaux' },
    { id: 'debat', ico: '📺', label: 'Débat télévisé', show: debatePending, badge: debatePending ? 1 : 0 },
    { id: 'sondages', ico: '📊', label: el ? 'Sondages de la réélection' : 'Sondages', show: fr && !elu && (!el || reelection) },
    { id: 'campagne', ico: '🗳️', label: el ? `Réélection ${s.fr.pres.year}` : `Présidentielle ${s.fr.pres.year ?? 2027}`, show: fr && !elu && (!el || reelection) },
    { id: 'primaire', ico: '⚖️', label: 'Primaire droite et centre', show: fr && !elu && !el && (!!primaireOf(s) || primairePossible(s, pl).ok) },
    { id: 'parti', ico: '🏳️', label: 'Mon parti', show: !!party },
    { id: 'equipe', ico: '👥', label: 'Mon équipe', show: (pl.role ?? 'politique') === 'politique' },
    { id: 'reseau', ico: '🕸️', label: 'Mon réseau', badge: (pl.sms ?? []).filter((m) => m.day >= s.day - 2).length },
    { id: 'groupes', ico: '🤝', label: 'Groupes et la rue', show: !['journaliste', 'juge', 'commission', 'prefet'].includes(pl.role ?? 'politique') },
    { id: 'francais', ico: '🧑‍🤝‍🧑', label: 'Les Français' },
    { id: 'histoire', ico: '📖', label: 'Mon histoire' },
    { id: 'gouv', ico: '🏛️', label: 'Gouvernement', show: chef },
    { id: 'reformes', ico: '📜', label: 'Les réformes', show: refRole === 'pm', badge: refWait },
    { id: 'conseil', ico: '🪑', label: 'Le Conseil des ministres', show: !!pl.matignon, badge: conseilPending ? 1 : 0 },
    { id: 'parlement', ico: '🪑', label: 'Parlement' },
    { id: 'monde', ico: '🌍', label: 'Monde' },
    { id: 'inter', ico: '🌐', label: 'Alliés à l\'étranger', show: (pl.role ?? 'politique') === 'politique' },
    { id: 'perso', ico: '👤', label: 'Personnage' },
    { id: 'actu', ico: '📰', label: 'Actualités' },
    { id: 'presse', ico: '🗞️', label: 'Revue de presse' },
    { id: 'secrets', ico: '🤫', label: 'Mes secrets', badge: (pl.secrets ?? []).filter((k) => k.stage === 'article' || k.stage === 'enquete').length },
    { id: 'chat', ico: '☎️', label: 'Téléphone rouge', show: multi && !hotseat },
    { id: 'options', ico: '⚙️', label: 'Partie' },
  ];
  // à l'Élysée, le menu change de peau : mêmes écrans, nouveaux noms, et la campagne disparaît
  const EL_NAMES: Record<string, [string, string]> = {
    accueil: ['🏛️', 'Le Bureau'], inbox: ['✒️', 'Le Parapheur'], agenda: ['📅', "L'Agenda du président"], gouv: ['🇫🇷', 'Le Gouvernement'],
    parlement: ['🪑', 'Le Parlement'], francais: ['🧑‍🤝‍🧑', 'Le Pays'], groupes: ['📣', 'La rue et les groupes'], monde: ['🌍', 'Le Monde'],
    inter: ['🌐', 'La diplomatie'], medias: ['🎙️', 'La parole présidentielle'], presse: ['🗞️', 'La Presse'], equipe: ['👥', 'Le Cabinet'],
    parti: ['🏳️', 'La Majorité'], secrets: ['🗂️', 'Les Dossiers'], histoire: ['📖', "L'Histoire"],
  };
  const nav = el
    ? [
        ...navCampagne.slice(0, 2),
        { id: 'conseil', ico: '🪑', label: 'Le Conseil des ministres', badge: conseilPending ? 1 : 0 },
        { id: 'reformes', ico: '📜', label: 'Les grandes réformes', badge: refWait },
        ...navCampagne.slice(2).filter((n) => n.id !== 'reformes' && n.id !== 'conseil'),
      ].map((n) => (EL_NAMES[n.id] ? { ...n, ico: EL_NAMES[n.id][0], label: EL_NAMES[n.id][1], badge: n.id === 'inbox' ? todoEl : n.badge } : n))
    : navCampagne;

  const full = tab === 'monde' || tab === 'inbox';
  return (
    <div className={'game' + (el ? ' elysee' : '') + (elu ? ' transition-mode' : '') + (el && (crise?.niveau ?? 0) >= 3 ? ' crise-grave' : '') + (el && Date.now() - bascule < 4000 ? ' bascule-in' : '')} style={el ? ({ '--age': Math.min(1, (pl.elysee!.usure ?? 0) / 80) } as React.CSSProperties) : undefined}>
      <div className="topbar">
        {el ? (
          <div className="brand el-brand"><span className="seal">RF</span><span>ÉLYSÉE<small>{hotseat ? '🎮 ' : ''}{pl.pseudo} · {pol.name}</small></span></div>
        ) : (
          <div className="brand">POUVOIR<small>{hotseat ? '🎮 ' : ''}{pl.pseudo} · {pol.name}</small></div>
        )}
        <div className="date">
          <b>{fmtDay(s, s.day, true)}</b>
          {el && <span>Jour {mandateDay(s, pl)} du mandat · An {ROMAN[mandateYear(s, pl)]}</span>}
          {elu && <span>Président·e élu·e</span>}
          {/* rien de politique en haut de l'écran : ta fonction est dans « Mon histoire » */}
        </div>
        <div className="slots" title="Créneaux d'agenda cette semaine">
          {Array.from({ length: pl.creneauxMax }, (_, i) => (
            <div key={i} className={'slot' + (i < pl.creneaux ? '' : ' off')} />
          ))}
        </div>
        {el && (() => {
          const g = s.govs['250'];
          const seats = g ? campSeats(s, country, g) : 0;
          const grace = g?.graceUntil ? g.graceUntil - s.day : 0;
          return (
            <>
              <WhyKpi k="pop"><div className="kpi" title="Popularité · toucher pour savoir pourquoi"><b className={country.approval >= 40 ? 'good' : 'bad'}>{Math.round(country.approval)} %</b><span>Popularité</span></div></WhyKpi>
              <WhyKpi k="capital"><div className="kpi" title="Ta capacité à imposer des choses difficiles · toucher pour savoir pourquoi"><b className="gold">{Math.round(pl.elysee!.capital)}</b><span>Capital politique</span></div></WhyKpi>
              <WhyKpi k="maj"><div className="kpi hide-md" title={pl.elysee!.cohab ? 'Les sièges qui soutiennent le gouvernement de Matignon (majorité absolue : 289)' : "Les sièges de ton camp à l'Assemblée (majorité absolue : 289)"}><b className={seats >= 289 ? 'good' : 'bad'}>{seats}/577</b><span>{pl.elysee!.cohab ? 'Majorité de Matignon' : 'Majorité'}</span></div></WhyKpi>
              <WhyKpi k="grace"><div className="kpi hide-md" title={grace > 0 ? 'Les lois passent plus facilement au début du mandat' : "L'usure du pouvoir abaisse le plafond de ta popularité"}>{grace > 0 ? <><b>{grace} j</b><span>État de grâce</span></> : <><b className={pl.elysee!.usure > 40 ? 'bad' : ''}>{Math.round(pl.elysee!.usure)}</b><span>Usure</span></>}</div></WhyKpi>
            </>
          );
        })()}
        {!el && party && (
          <div className="kpi">
            <b>{money(party.treasury)}</b>
            <span>Trésorerie</span>
          </div>
        )}
        {el ? null : chef ? (
          <div className="kpi">
            <b className={country.approval >= 40 ? 'good' : 'bad'}>{Math.round(country.approval)} %</b>
            <span>Popularité</span>
          </div>
        ) : fr && cand && !elu ? (
          <div className="kpi">
            <b className="gold">{pollOf(s, pol.id)} %</b>
            <span>Sondage</span>
          </div>
        ) : null}
        {!el && <div className="kpi hide-md">
          <b>{Math.round(pol.notoriete)}</b>
          <span>Notoriété</span>
        </div>}
        {crise && CRISE_BY_ID[crise.id] && (
          <button className={'crise-chip niv' + crise.niveau} title={CRISE_BY_ID[crise.id].nom} onClick={() => { const m = crise.wait ? pl.inbox.find((x) => x.id === crise.wait && !x.resolved) : undefined; if (m) setUI({ elyseeOpen: m.id }); else setTab('accueil'); }}>
            🚨 <span className="hide-md">{NIVEAUX[crise.niveau]}</span>
          </button>
        )}
        {el && pl.elysee!.cohab && <span className="chip cohab-chip hide-md" title="Cohabitation : Matignon gouverne la politique intérieure">Cohabitation</span>}
        {!el && pl.matignon && <span className="chip cohab-chip hide-md" title="Tu es Premier ministre de cohabitation">Matignon</span>}
        <div className="spacer" />
        {multi && other && (() => {
          // l'autre joueur, toujours visible : sa tête, ce qu'il fait en ce moment ; un clic ouvre sa fiche
          const pr = presenceOf(s, other, role, netStatus);
          return (
            <button className={'duo-chip' + (tab === 'duo' ? ' on' : '')} title={`${other.pseudo} : ${pr.text}`} onClick={() => setTab('duo')}>
              <span className="pp"><PolPortrait s={s} p={s.pols[other.polId]} size={30} /></span>
              <span className="duo-dot" style={{ background: pr.dot }} />
              <span className="txt"><b>{other.pseudo}</b><small>{pr.text}</small></span>
            </button>
          );
        })()}
        {!el && <span className="chip hide-md" title={seasonOf(s).desc}>{seasonOf(s).name}</span>}
        <PendingDecisions />
        {role !== 'client' && (
          <button className="btn sm ghost" title="Vitesse" aria-label={speed > 100 ? 'Revenir à la vitesse normale' : 'Accélérer le temps'} onClick={() => setSpeed(speed > 100 ? 45 : 140)}>{speed > 100 ? '1×' : '3×'}</button>
        )}
        {(role === 'solo' || role === 'hotseat') && !myBlock.length && <button className="btn sm ghost" disabled={ffBusy} title="Avancer jusqu'au prochain moment important" aria-label="Avancer jusqu'au prochain moment important" onClick={() => useGame.getState().fastForward()}>{ffBusy ? '⏳' : '⏩'}</button>}
        {!el && (role === 'solo' || role === 'hotseat') && !myBlock.length && <button className="btn sm ghost hide-md" title="Session courte : jouer une semaine puis sauvegarder" disabled={ffBusy} onClick={() => useGame.getState().fastForward(7)}>7 j</button>}
        {el && (role === 'solo' || role === 'hotseat') && !myBlock.length && <button className="btn sm ghost hide-md" title="Avancer jour par jour" onClick={toggleRun}>{isRunning ? '⏸' : '▶ Jour'}</button>}
        <button className={'btn continue ' + (isRunning ? 'running' : 'primary')} onClick={action}>{label}</button>
        <GearMenu />
      </div>
      <SideNav groupsDef={el ? NAV_GROUPS_EL : NAV_GROUPS} items={nav.filter((n) => n.show !== false && (!focusMode || ['accueil', 'duo', 'inbox', 'agenda', 'debat', 'gouv', 'campagne', 'conseil', 'reformes', 'options'].includes(n.id)))} tab={tab} setTab={setTab} />
      {multi && <PresenceSync label={overlay?.kind === 'election' ? 'La soirée électorale' : tab === 'duo' ? 'Ta fiche 👀' : nav.find((n) => n.id === tab)?.label ?? tab} />}
      {multi && <PingLayer />}
      <div className={'main' + (full ? ' full' : '')}>
        <Suspense fallback={<div className="muted">Chargement…</div>}>
          {role === 'client' && netStatus !== 'connecté' && <div className="card hl" style={{ marginBottom: 12 }}>🔌 Connexion perdue avec l'autre appareil : reconnexion automatique en cours… Ta partie est gardée par l'hôte, rien n'est perdu.</div>}
          <FirstVisit tab={tab} />
          {tab === 'accueil' && (el ? <Bureau /> : <><OppositionPanel /><DuoPanel /><Dashboard /></>)}
          {tab === 'conseil' && <ConseilScreen />}
          {tab === 'reformes' && <ReformesScreen />}
          {tab === 'duo' && <Duo />}
          {tab === 'inbox' && <Inbox />}
          {tab === 'agenda' && <Agenda />}
          {tab === 'medias' && <Media />}
          {tab === 'debat' && <Debate />}
          {tab === 'sondages' && <Polls />}
          {tab === 'campagne' && <Campaign />}
          {tab === 'parti' && <Party />}
          {tab === 'gouv' && <><GouvPanel /><Government /></>}
          {tab === 'parlement' && <><ParlementPanel /><Parliament /></>}
          {tab === 'monde' && <World />}
          {tab === 'perso' && <Character />}
          {tab === 'actu' && <News />}
          {tab === 'chat' && <Chat />}
          {tab === 'presse' && <><PressePanel /><Presse /></>}
          {tab === 'secrets' && <Secrets />}
          {tab === 'equipe' && <><CabinetPanel /><Team /></>}
          {tab === 'reseau' && <Reseau />}
          {tab === 'groupes' && <Groupes />}
          {tab === 'francais' && <><PaysPanel /><Francais /></>}
          {tab === 'histoire' && <><HistoirePanel /><Histoire /></>}
          {tab === 'primaire' && <Primaire />}
          {tab === 'inter' && <><MondePanel /><International /></>}
          {tab === 'options' && <Options />}
        </Suspense>
      </div>
      {overlay?.kind === 'election' && <ElectionNight idx={overlay.idx} />}
      {!overlay && openEl?.ref?.tpl === '_ceremonie' && <Investiture msgId={openEl.id} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_feuille' && <FeuilleOverlay msgId={openEl.id} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_bilan100' && <Bilan100Overlay msg={openEl} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_rdv' && <RdvOverlay key={openEl.id} msg={openEl} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_crise' && <CriseOverlay key={openEl.id} msg={openEl} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_pmchoix' && <PmChoixOverlay key={openEl.id} msg={openEl} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_transition' && <TransitionOverlay key={openEl.id} msg={openEl} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_vote' && <VoteOverlay key={openEl.id} msg={openEl} onClose={() => setUI({ elyseeOpen: null })} />}
      {!overlay && openEl?.ref?.tpl === '_barometre' && <BarometreOverlay key={openEl.id} msg={openEl} onClose={() => setUI({ elyseeOpen: null })} />}
      <FloatFx />
      <Previously />
      <Tutorial />
      <DraftOverlay />
      <PrologueOverlay />
      <FFSummary />
      {handoff && (() => {
        const nxt = s.players.find((p) => p.id === handoff)!;
        const np = s.pols[nxt.polId];
        const nb = blockers(s, nxt).length;
        return (
          <div className="overlay" style={{ background: '#04070e' }}>
            <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>Deux joueurs, un seul appareil</div>
            <h1 style={{ fontSize: 34, margin: '14px 0 6px' }}>Passe l'appareil à {nxt.pseudo}</h1>
            <p className="muted" style={{ marginBottom: 24 }}>{np.name} · {nb ? `${nb} décision${nb > 1 ? 's' : ''} t'attend${nb > 1 ? 'ent' : ''}` : 'à toi de jouer ta semaine, puis appuie sur Continuer'}</p>
            <button className="btn primary lg" onClick={takeHandoff}>C'est moi, je joue</button>
            <p className="tiny dim" style={{ marginTop: 18 }}>{pl.pseudo}, ne regarde pas l'écran de l'autre 👀</p>
          </div>
        );
      })()}
    </div>
  );
}

type NavItem = { id: string; ico: string; label: string; badge?: number; show?: boolean };
/** Le menu de gauche, rangé en groupes qui se déroulent. Sur iPad (menu en icônes), ☰ le déplie en entier. */
/** Les messages de cérémonie déjà ouverts automatiquement pendant cette session. */
const AUTO_OPENED = new Set<string>();
const NAV_GROUPS_EL: { id: string; label: string; items: string[] }[] = [
  { id: 'el_base', label: "L'Élysée", items: ['accueil', 'duo', 'inbox', 'agenda', 'conseil', 'debat'] },
  { id: 'el_gouv', label: 'Gouverner', items: ['reformes', 'gouv', 'parlement'] },
  { id: 'el_pays', label: 'Le pays', items: ['francais', 'groupes', 'medias', 'presse', 'actu'] },
  { id: 'el_monde', label: 'Le monde', items: ['monde', 'inter', 'chat'] },
  { id: 'el_camp', label: 'Mon camp', items: ['parti', 'equipe', 'reseau', 'secrets', 'histoire', 'perso', 'campagne', 'sondages'] },
];
const NAV_GROUPS: { id: string; label: string; items: string[] }[] = [
  { id: 'base', label: "L'essentiel", items: ['accueil', 'duo', 'inbox', 'agenda', 'medias', 'debat'] },
  { id: 'course', label: 'La course', items: ['sondages', 'campagne', 'primaire', 'parti', 'equipe'] },
  { id: 'moi', label: 'Ma vie politique', items: ['reseau', 'groupes', 'perso', 'secrets', 'histoire'] },
  { id: 'pays', label: 'Le pays et le monde', items: ['francais', 'gouv', 'reformes', 'conseil', 'parlement', 'monde', 'inter', 'actu', 'presse', 'chat'] },
];
function SideNav({ items, tab, setTab, groupsDef = NAV_GROUPS }: { items: NavItem[]; tab: string; setTab: (t: string) => void; groupsDef?: { id: string; label: string; items: string[] }[] }) {
  const [closed, setClosed] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('pouvoir_navfold') ?? '{}'); } catch { return {}; }
  });
  const [wide, setWide] = useState(false);
  const toggle = (id: string, v = !closed[id]) => {
    const next = { ...closed, [id]: v };
    setClosed(next);
    localStorage.setItem('pouvoir_navfold', JSON.stringify(next));
  };
  // si on arrive sur un onglet rangé dans un groupe fermé (lien depuis l'accueil…), le groupe s'ouvre
  useEffect(() => {
    const g = groupsDef.find((x) => x.items.includes(tab));
    if (g && closed[g.id]) toggle(g.id, false);
  }, [tab]);
  const byId = Object.fromEntries(items.map((n) => [n.id, n]));
  const placed = new Set(groupsDef.flatMap((g) => g.items));
  const go = (id: string) => { setTab(id); setWide(false); };
  const btn = (n: NavItem) => (
    <button key={n.id} className={'nav' + (tab === n.id ? ' on' : '')} title={n.label} aria-current={tab === n.id ? 'page' : undefined} onClick={() => go(n.id)}>
      <span className="ico" aria-hidden>{n.ico}</span>
      <span className="lbl">{n.label}</span>
      {n.badge ? <span className="badge">{n.badge}</span> : null}
    </button>
  );
  const groups = groupsDef.map((g) => ({ ...g, list: g.items.map((id) => byId[id]).filter(Boolean) })).filter((g) => g.list.length);
  const rest = items.filter((n) => !placed.has(n.id));
  return (
    <>
      <div className={'nav-veil' + (wide ? ' on' : '')} onClick={() => setWide(false)} />
      <nav className={'sidebar' + (wide ? ' wide' : '')} aria-label="Menu du jeu">
        <button className="nav nav-burger" aria-expanded={wide} onClick={() => setWide(!wide)}>
          <span className="ico" aria-hidden>{wide ? '✕' : '☰'}</span>
          <span className="lbl">Fermer le menu</span>
        </button>
        {groups.map((g) => {
          const shut = !!closed[g.id] && groups.length > 1;
          const badges = g.list.reduce((a, n) => a + (n.badge ?? 0), 0);
          return (
            <div key={g.id} className={'nav-group' + (shut ? ' closed' : '')}>
              <button className="nav-group-h" aria-expanded={!shut} onClick={() => toggle(g.id)}>
                <span>{g.label}</span>
                {shut && badges > 0 && <span className="badge">{badges}</span>}
                <span className="chev" aria-hidden><Chev /></span>
              </button>
              <div className="nav-items">{g.list.map(btn)}</div>
            </div>
          );
        })}
        {rest.length > 0 && <div className="nav-group"><div className="nav-group-h" style={{ cursor: 'default' }}><span>Partie</span></div><div className="nav-items">{rest.map(btn)}</div></div>}
      </nav>
    </>
  );
}

/** La roue crantée, comme dans Football Manager : sauvegarder, options, retour à l'accueil, quitter le jeu. Échap l'ouvre aussi. */
function GearMenu() {
  const [open, setOpen] = useState(false);
  const role = useGame((x) => x.role);
  const setTab = useGame((x) => x.setTab);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (e.key !== 'Escape' || (el && /INPUT|TEXTAREA|SELECT/.test(el.tagName))) return;
      if (document.querySelector('.overlay')) return; // une fenêtre est déjà ouverte
      setOpen((o) => !o);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const st = () => useGame.getState();
  const close = () => setOpen(false);
  const mac = (window as any).webkit?.messageHandlers?.quit;
  const items: { ico: string; label: string; hint?: string; danger?: boolean; run: () => void }[] = [
    ...(role !== 'client' ? [{ ico: '💾', label: 'Sauvegarder', hint: 'Sauvegarde rapide sur cet appareil', run: () => { st().save(); st().notify('Partie sauvegardée.'); } }] : []),
    ...(role !== 'client' ? [{ ico: '🗂️', label: 'Sauvegarder sous… / Charger', hint: 'Emplacements, export, iCloud', run: () => setTab('options') }] : []),
    { ico: '⚙️', label: 'Options de la partie', hint: 'Confort, langue, style, rythme', run: () => setTab('options') },
    { ico: '🏠', label: 'Retour à l\'écran d\'accueil', hint: role === 'client' ? 'Tu quittes la partie à deux' : 'La partie est sauvegardée', run: () => st().quit() },
    { ico: '⏻', label: 'Quitter le jeu', hint: mac ? 'Sauvegarde puis ferme l\'application' : 'Sauvegarde, puis tu peux fermer l\'onglet', danger: true, run: () => {
      if (role !== 'client') st().save();
      if (mac) { setTimeout(() => mac.postMessage(null), 300); return; }
      st().quit();
      window.close();
      st().notify('Partie sauvegardée : tu peux fermer cet onglet.');
    } },
  ];
  return (
    <div className="gear">
      <button className={'btn sm ghost gear-btn' + (open ? ' on' : '')} title="Menu (Échap)" aria-label="Menu" onClick={() => setOpen(!open)}>⚙️</button>
      {open && (
        <>
          <div className="gear-veil" onClick={close} />
          <div className="gear-menu fadein">
            {items.map((it) => (
              <button key={it.label} className={'gear-item' + (it.danger ? ' danger' : '')} onClick={() => { close(); it.run(); }}>
                <span className="gear-ico">{it.ico}</span>
                <span><span className="gear-l">{it.label}</span>{it.hint && <span className="gear-h">{it.hint}</span>}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Options() {
  const { quit, save, role, code, netStatus, dispatch, notify } = useGame();
  const ctx = useMe()!;
  const [slots, setSlots] = useState<(SlotMeta | null)[]>([]);
  useEffect(() => {
    listSlots().then(setSlots);
  }, []);
  const [snd, setSnd] = useState(soundOn());
  const al = ctx.pl.alerts ?? { polls: false, infos: false, unes: false };
  const setAl = (k: 'polls' | 'infos' | 'unes') => dispatch({ t: 'alerts', alerts: { ...al, [k]: !al[k] } });
  const dailyNow = al.daily ?? ctx.s.players.length === 1;
  return (
    <div style={{ maxWidth: 760 }}>
      <div className="page-title"><h1>Partie</h1></div>
      <div className="card col">
        <p>Mode : <b>{role === 'solo' ? 'Solo' : role === 'hotseat' ? 'Deux joueurs sur le même appareil' : role === 'host' ? 'Hôte de la partie à deux' : 'Invité'}</b></p>
        {(role === 'host' || role === 'client') && <p>Code : <b className="gold">{code}</b> · Connexion : {netStatus}</p>}
        <p className="muted small">Sauvegarde automatique chaque semaine de jeu et à chaque pause, sur cet appareil{role === 'client' ? ' de l\'hôte' : ''} : tu peux éteindre, au prochain lancement « Continuer la partie » reprend où tu en étais. Pour la mettre à l'abri ou la passer sur un autre appareil, exporte-la ou envoie-la (iCloud Drive, AirDrop).</p>
        <div className="row wrap" style={{ marginTop: 6 }}>
          {role !== 'client' && <button className="btn" onClick={() => { save(); notify('Partie sauvegardée.'); }}>💾 Sauvegarde rapide</button>}
          <button className="btn" onClick={exportSave}>⬇️ Exporter dans un fichier</button>
          <button className="btn" onClick={shareSave}>☁️ Envoyer (AirDrop, iCloud, Messages)</button>
          <label className="btn">⬆️ Importer un fichier<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { await importSave(f); notify('Partie importée.'); } catch { notify('Fichier invalide.'); } }} /></label>
          <button className="btn danger" onClick={quit}>Quitter vers le menu</button>
        </div>
      </div>
      {role !== 'client' && (
        <Fold id="opt_slots" title="Mes parties" style={{ marginTop: 14 }}>
          <SaveCenter inGame />
        </Fold>
      )}
      <Fold id="opt_temps" title="Ce qui arrête le temps" defaultOpen={false} style={{ marginTop: 14 }}>
        <p className="tiny muted" style={{ marginBottom: 8 }}>Les décisions, les débats et les soirées électorales arrêtent toujours le temps. Tu peux ajouter :</p>
        <div className="row wrap">
          <button className={'btn sm ' + (al.polls ? 'primary' : '')} onClick={() => setAl('polls')}>Chaque sondage</button>
          <button className={'btn sm ' + (al.unes ? 'primary' : '')} onClick={() => setAl('unes')}>La revue de presse du matin</button>
          <button className={'btn sm ' + (al.infos ? 'primary' : '')} onClick={() => setAl('infos')}>Tous les messages d'information</button>
        </div>
        <div className="row wrap" style={{ marginTop: 6 }}>
          <button className={'btn sm ' + (dailyNow ? 'primary' : '')} title="Une seule activité par jour (pas tout le lundi), et le temps s'arrête chaque matin pour la choisir" onClick={() => dispatch({ t: 'alerts', alerts: { ...al, daily: !dailyNow } })}>{dailyNow ? '✓ ' : ''}☀️ Chaque matin, une activité à choisir</button>
        </div>
        <div className="sep" />
        <button className={'btn sm ' + (snd ? 'primary' : '')} onClick={() => { setSoundOn(!snd); setSnd(!snd); }}>{snd ? '🔊 Son activé' : '🔇 Son coupé'}</button>
      </Fold>
      {role !== 'client' && (
        <Fold id="opt_packs" title="Packs d'actualité" defaultOpen={false} style={{ marginTop: 14 }}>
          <p className="tiny muted" style={{ marginBottom: 8 }}>Un pack est un petit fichier qui met le jeu à jour sans rien installer : nouveaux sondages, nouvelles personnalités, nouveaux événements. Tout reste fictif et marche hors ligne. Modèle : docs/pack-exemple.json.</p>
          {(ctx.s.packs ?? []).length > 0 && <p className="small" style={{ marginBottom: 8 }}>Déjà chargés : {(ctx.s.packs ?? []).join(', ')}</p>}
          <label className="btn">📦 Importer un pack<input type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const pack = JSON.parse(await f.text()); notify((await dispatch({ t: 'pack', pack })).text); } catch { notify('Fichier invalide.'); } }} /></label>
        </Fold>
      )}
      {role !== 'client' && (
        <Fold id="opt_rythme" title="Le rythme des événements" defaultOpen={false} style={{ marginTop: 14 }}>
          <p className="tiny muted" style={{ marginBottom: 8 }}>Difficulté : {ctx.s.difficulty ?? 'normal'}. Tu peux demander plus ou moins de décisions.</p>
          <div className="row wrap">
            {[[0.6, 'Je veux souffler'], [1, 'Normal'], [1.4, 'Plus de décisions']].map(([v, l]) => <button key={String(v)} className={'btn sm ' + ((ctx.s.pace ?? 1) === v ? 'primary' : '')} onClick={() => dispatch({ t: 'pace', pace: v as number })}>{l}</button>)}
          </div>
        </Fold>
      )}
      {ctx.s.players.length > 1 && <Ceremony />}
      <Comfort />
      {(localStorage.getItem('pouvoir_debug') || location.search.includes('debug')) && role !== 'client' && <DebugConsole />}
      <Fold id="opt_joueurs" title="Joueurs" defaultOpen={false} style={{ marginTop: 14 }}>
        {ctx.s.players.map((p) => (
          <div key={p.id} className="li">
            <b>{p.pseudo}</b>
            <span className="muted">{ctx.s.pols[p.polId].name} · {ctx.s.countries[p.countryId].name}</span>
            <span className="right chip gold">{p.score} pts</span>
          </div>
        ))}
      </Fold>
    </div>
  );
}

/** 2P-10 : la cérémonie de fin d'une partie à deux. */
function Ceremony() {
  const ctx = useMe()!;
  const [open, setOpen] = useState(false);
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <div className="row"><h3 style={{ margin: 0 }}>La cérémonie des prix</h3><button className="btn sm right" onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Ouvrir l\'enveloppe'}</button></div>
      {open && ceremony(ctx.s).map((c) => <div key={c.prix} className="li small"><b style={{ width: 210 }}>🏅 {c.prix}</b><span>{c.gagnant}</span><span className="tiny muted right">{c.detail}</span></div>)}
    </div>
  );
}

/** 2Q-09 animations, 2Q-11 concentration, 2Q-07 points de retour, 2R-04 statistiques locales. */
function Comfort() {
  const ctx = useMe()!;
  const focus = useGame((x) => x.focus);
  const undoSnap = useGame((x) => x.undoSnap);
  const [noanim, setNoanim] = useState(!!localStorage.getItem('pouvoir_noanim'));
  const [epoque, setEpoque] = useState(localStorage.getItem('pouvoir_style') ?? '');
  const [txt, setTxt] = useState(localStorage.getItem('pouvoir_txt') ?? '');
  const [contrast, setContrast] = useState(!!localStorage.getItem('pouvoir_contrast'));
  const [easy, setEasy] = useState(!!localStorage.getItem('pouvoir_easygames'));
  const [onlyT, setOnlyT] = useState(!!localStorage.getItem('pouvoir_onlytiming'));
  const [confirm2, setConfirm2] = useState(!localStorage.getItem('pouvoir_noconfirm'));
  const setText = (id: string) => {
    document.body.classList.remove('txt-l', 'txt-xl');
    if (id) { document.body.classList.add('txt-' + id); localStorage.setItem('pouvoir_txt', id); } else localStorage.removeItem('pouvoir_txt');
    setTxt(id);
  };
  const [points, setPoints] = useState<{ day: number; json: string }[]>([]);
  useEffect(() => {
    idbGet<{ day: number; json: string }[]>('retours').then((l) => setPoints(l ?? []));
  }, []);
  const stats = Object.entries(JSON.parse(localStorage.getItem('pouvoir_stats') ?? '{}') as Record<string, number>).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <Fold id="opt_confort" title="Confort et lisibilité" style={{ marginTop: 14 }}>
      <div className="row wrap" style={{ gap: 6, marginBottom: 8 }}>
        <span className="small muted">Taille du texte :</span>
        {([['', 'Normale'], ['l', 'Grande'], ['xl', 'Très grande']] as const).map(([id, l]) => <button key={id} className={'btn sm ' + (txt === id ? 'primary' : '')} onClick={() => setText(id)}>{l}</button>)}
        <button className={'btn sm ' + (contrast ? 'primary' : '')} onClick={() => { const v = !contrast; setContrast(v); document.body.classList.toggle('contrast', v); if (v) localStorage.setItem('pouvoir_contrast', '1'); else localStorage.removeItem('pouvoir_contrast'); }}>{contrast ? '✓ Contraste renforcé' : 'Contraste renforcé'}</button>
        <button className={'btn sm ' + (easy ? 'primary' : '')} title="Zone dorée plus large et curseur plus lent dans les meetings et les interviews" onClick={() => { const v = !easy; setEasy(v); if (v) localStorage.setItem('pouvoir_easygames', '1'); else localStorage.removeItem('pouvoir_easygames'); }}>{easy ? '✓ Mini-jeux plus faciles' : 'Mini-jeux plus faciles'}</button>
        <button className={'btn sm ' + (onlyT ? 'primary' : '')} title="Au lieu de varier les mini-jeux, garder seulement celui du curseur à arrêter dans la zone dorée" onClick={() => { const v = !onlyT; setOnlyT(v); if (v) localStorage.setItem('pouvoir_onlytiming', '1'); else localStorage.removeItem('pouvoir_onlytiming'); }}>{onlyT ? '✓ Seulement « le bon moment »' : 'Seulement « le bon moment »'}</button>
        <button className={'btn sm ' + (confirm2 ? 'primary' : '')} title="Le premier clic sélectionne ta réponse, le second la valide" onClick={() => { const v = !confirm2; setConfirm2(v); if (v) localStorage.removeItem('pouvoir_noconfirm'); else localStorage.setItem('pouvoir_noconfirm', '1'); }}>{confirm2 ? '✓ Double clic pour confirmer mes réponses' : 'Double clic pour confirmer mes réponses'}</button>
      </div>
      <div className="row wrap" style={{ gap: 6 }}>
        <button className={'btn sm ' + (noanim ? 'primary' : '')} onClick={() => { const v = !noanim; setNoanim(v); if (v) { localStorage.setItem('pouvoir_noanim', '1'); document.body.classList.add('noanim'); } else { localStorage.removeItem('pouvoir_noanim'); document.body.classList.remove('noanim'); } }}>{noanim ? 'Animations coupées' : 'Couper les animations'}</button>
        <button className={'btn sm ' + (focus ? 'primary' : '')} onClick={() => useGame.setState({ focus: !focus })}>{focus ? 'Mode concentration activé' : 'Mode concentration'}</button>
        {undoSnap && <button className="btn sm" onClick={() => useGame.getState().undo()}>↩️ Annuler la dernière décision</button>}
      </div>
      <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
        <span className="small muted">Langue :</span>
        {LANGS.map((l) => <button key={l.id} className={'btn sm ' + (currentLang() === l.id ? 'primary' : '')} onClick={() => { if (currentLang() !== l.id) { useGame.getState().save(); setLang(l.id); } }}>{l.label}</button>)}
      </div>
      <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
        <span className="small muted">Style d'époque :</span>
        {([['', 'Moderne'], ['80', 'Années 80'], ['2000', 'Années 2000']] as const).map(([id, l]) => (
          <button key={id} className={'btn sm ' + (epoque === id ? 'primary' : '')} onClick={() => { document.body.classList.remove('style-80', 'style-2000'); if (id) { document.body.classList.add('style-' + id); localStorage.setItem('pouvoir_style', id); } else localStorage.removeItem('pouvoir_style'); setEpoque(id); }}>{l}</button>
        ))}
      </div>
      {ctx.s.difficulty === 'facile' && <p className="tiny muted" style={{ marginTop: 6 }}>En mode facile, tu peux annuler ta dernière décision.</p>}
      {points.length > 0 && (
        <>
          <div className="sep" />
          <b className="small">Points de retour (sauvegardes automatiques des dernières semaines)</b>
          {points.map((p) => <div key={p.day} className="li small"><span style={{ flex: 1 }}>{fmtDay(ctx.s, p.day, true)}</span><button className="btn sm" onClick={() => useGame.getState().restorePoint(p.json)}>Revenir à cette date</button></div>)}
        </>
      )}
      {stats.length > 0 && (
        <>
          <div className="sep" />
          <b className="small">Tes habitudes de jeu (restent sur cet appareil)</b>
          {stats.map(([k, v]) => <div key={k} className="tiny" style={{ marginTop: 2 }}>{k.replace('act:', 'Action : ').replace('choix:', 'Choix : ')} — {v} fois</div>)}
        </>
      )}
    </Fold>
  );
}

/** 2P-09 le carnet partagé, 2P-05 la guerre des médias. */
/** 2R-05 · la console de test (mode débogage). */
function DebugConsole() {
  const ctx = useMe()!;
  const [cmd, setCmd] = useState('');
  const [out, setOut] = useState<string[]>([]);
  const run = () => {
    const s = ctx.s;
    const pl = ctx.pl;
    const [c, ...args] = cmd.trim().split(/\s+/);
    let r = 'Commande inconnue. Essaie : event <id> · noto <v> · symp <v> · argent <M€> · date +<jours> · tension <v>';
    if (c === 'event' && args[0]) { schedule(s, pl, args[0], 0, {}); advanceDay(s); r = `Événement ${args[0]} déclenché.`; }
    if (c === 'noto' || c === 'symp') { (s.pols[pl.polId] as any)[c === 'noto' ? 'notoriete' : 'sympathie'] = +args[0]; r = 'OK.'; }
    if (c === 'argent' && pl.partyId) { s.parties[pl.partyId].treasury = +args[0]; r = 'OK.'; }
    if (c === 'tension' && s.govs[pl.countryId]?.mods) { s.govs[pl.countryId]!.mods!.tension = +args[0]; r = 'OK.'; }
    if (c === 'date' && args[0]?.startsWith('+')) { for (let i = 0; i < +args[0].slice(1); i++) advanceDay(s); r = `Avancé de ${args[0].slice(1)} jours.`; }
    setOut((o) => [`> ${cmd}`, r, ...o].slice(0, 12));
    setCmd('');
    useGame.setState({});
  };
  return (
    <div className="card" style={{ marginTop: 14 }}>
      <h3>Console de test</h3>
      <div className="row" style={{ gap: 6 }}><input className="input" value={cmd} onChange={(e) => setCmd(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} placeholder="event cr_agri1" /><button className="btn sm" onClick={run}>OK</button></div>
      {out.map((l, i) => <p key={i} className="tiny" style={{ fontFamily: 'monospace' }}>{l}</p>)}
    </div>
  );
}
