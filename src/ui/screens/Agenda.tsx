import { useState, lazy } from 'react';
import { useGame, useMe } from '../../store';
import { ACTS, dailyOn, actedToday, isWeekend, type ActDef } from '../../engine/sim';
import { fmtDay } from '../../engine/core';
import { isHeadOfState, candidacyOf } from '../../engine/core';
import { THEMES } from '../../data/themes';
import { FR_CITIES, FR_REGIONS } from '../../data/france';
import { LAWS } from '../../data/laws';
import { PolPortrait, leanColor, Chev } from '../components';
import { lean } from '../../engine/media';
import { ideoLabel } from '../../engine/ideology';
import MeetingGame from '../MeetingGame';
import TerrainGame from '../TerrainGame';
import { SpeechWriter, PressConference } from '../SpeechGames';
import { StageOverlay } from '../Stage3D';
import PresInterview from '../PresInterview';
import { entretienPossible } from '../../engine/entretien';
const PressRoomScene = lazy(() => import('../three/Scenes3D').then((m) => ({ default: m.PressRoomScene })));
const OfficeScene = lazy(() => import('../three/Scenes3D').then((m) => ({ default: m.OfficeScene })));
import { LOBBIES, lobbyRel } from '../../engine/societe';
import { CHANTIERS } from '../../engine/extras';
import { CLAUSES } from '../../engine/v3';
import { ROLE_BY_ID } from '../../engine/roles2';
import { searchCommunes } from '../../engine/communes';
import { groupesMaj } from '../../engine/majorite';
import { elyseeOn } from '../../engine/elysee';
import { WeekStrip } from '../Elysee';

/** À l'Élysée : les actions du président, en cinq familles. */
const ACT_GROUPS_EL: typeof ACT_GROUPS = [
  { id: 'el_parole', ico: '🎙️', label: 'La parole présidentielle', ids: ['allocution', 'entretien_pres', 'conference_pres', 'tribune', 'discours_solennel', 'attaque_media'], open: true },
  { id: 'el_terrain', ico: '🚶', label: 'Le terrain', ids: ['deplacement', 'visite_site', 'bain_foule', 'outremer', 'marche', 'repos_week'], open: true },
  { id: 'el_pouvoir', ico: '🏛️', label: 'Le pouvoir', ids: ['syndicats', 'negocier_syndicats', 'recevoir_groupe', 'recevoir_corps', 'sonder', 'consulter', 'dejeuner', 'faveur', 'reconcilier', 'presenter', 'dossier', 'observer', 'remaniement_large', 'chantier'], open: true },
  { id: 'el_monde', ico: '🌍', label: 'Le monde et la défense', ids: ['visite', 'recevoir_dirigeant', 'appeler_dirigeant', 'conseil_defense', 'sanctions', 'sommet_joueurs'], open: true },
  { id: 'el_exception', ico: '⚖️', label: 'Les pouvoirs exceptionnels', ids: ['dissoudre', 'referendum', 'referendum_mandat', 'pleins_pouvoirs', 'preparer_succession'] },
];

/** Les rassemblements : ils attirent bien plus de monde le week-end. */
const GATHER = ['meeting', 'meeting_multi', 'marche', 'porte'];

/** Les actions rangées par familles, pour ne pas avoir trente cartes d'un coup. */
const ACT_GROUPS: { id: string; label: string; ico: string; ids: string[]; open?: boolean }[] = [
  { id: 'terrain', ico: '🚶', label: 'Sur le terrain', ids: ['meeting', 'maires', 'porte', 'deplacement', 'meeting_multi', 'marche'], open: true },
  { id: 'parole', ico: '🎙️', label: 'Prendre la parole', ids: ['conf', 'allocution', 'entretien_pres', 'attaque_media', 'prep_debat', 'defier', 'defier_cand', 'scoop', 'interview_pol', 'edito', 'factcheck'], open: true },
  { id: 'orga', ico: '🗂️', label: 'Préparer et s\'organiser', ids: ['dossier', 'sondage', 'fonds', 'observer', 'chantier'], open: true },
  { id: 'reseau', ico: '🤝', label: 'Réseau et alliances', ids: ['dejeuner', 'debaucher', 'faveur', 'reconcilier', 'presenter', 'negocier_syndicats', 'syndicats', 'consulter', 'sonder', 'p2_alliance', 'sommet_joueurs'] },
  { id: 'coups', ico: '🗡️', label: 'Coups durs', ids: ['attaque', 'denoncer', 'preparer_attaque', 'accuser', 'motion_censure', 'enqueter', 'p2_ia', 'p2_financer', 'p2_destab'] },
  { id: 'grand', ico: '🏛️', label: 'Grandes décisions', ids: ['declarer', 'retirer', 'dissoudre', 'referendum', 'pleins_pouvoirs', 'sanctions', 'visite', 'preparer_succession', 'transmettre_fief'] },
];

export default function Agenda() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, pol, country } = ctx;
  const chef = isHeadOfState(s, pl);
  const el = elyseeOn(s, pl);
  const GROUPS = el ? ACT_GROUPS_EL : ACT_GROUPS;
  const [open, setOpen] = useState<string | null>(null);
  const [results, setResults] = useState<{ label: string; text: string; ok: boolean }[]>([]);
  const [shut, setShut] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem('pouvoir_actfold') ?? 'null') ?? Object.fromEntries(ACT_GROUPS.map((g) => [g.id, !g.open])); } catch { return {}; }
  });
  const [onlyNow, setOnlyNow] = useState(false);
  // une activité par jour (pas tout le lundi), et les rassemblements valent plus le week-end
  const daily = dailyOn(s, pl);
  const done = daily && actedToday(s, pl);
  const weekend = isWeekend(s);
  const adviser = pl.staffV3?.find((m) => m.role === 'directeur') ?? pl.staffV3?.[0];
  const advName = adviser?.name ?? pl.staff?.conseiller ?? 'Ton conseiller';
  const advRole = adviser?.role === 'directeur' ? 'ton directeur de campagne' : 'de ton équipe';
  const setFold = (next: Record<string, boolean>) => { setShut(next); localStorage.setItem('pouvoir_actfold', JSON.stringify(next)); };
  const multi = s.players.length > 1;
  const cand = candidacyOf(s, pol.id);
  const journo = pl.role === 'journaliste';
  // 2B-03 à 2B-14 : un autre métier a ses propres actions (roles.json). « Se reposer » n'existe plus (fatigue retirée).
  const roleDef = pl.role && pl.role !== 'politique' && pl.role !== 'journaliste' ? ROLE_BY_ID[pl.role] : undefined;
  const roleActs: ActDef[] = roleDef ? roleDef.acts.map((x) => ({ id: x.id, label: x.label, cost: x.cost, who: 'any', desc: x.desc, target: x.target ?? undefined, role: true }) as ActDef) : [];
  const acts = roleDef ? roleActs : ACTS.filter((a) => {
    if (a.id === 'repos') return false;
    if ((a as any).el && !el) return false;
    if (journo) return a.who === 'journaliste' || a.id === 'dejeuner';
    if (a.who === 'journaliste') return false;
    if (a.who === 'chef' && !chef) return false;
    if (a.who === 'candidat' && chef) return false;
    if (a.target === 'player' && !multi) return false;
    if (a.id === 'declarer' && (country.id !== '250' || cand)) return false;
    if (a.id === 'retirer' && !cand) return false;
    if (a.id === 'defier_cand' && (!cand || cand.status === 'retire' || country.id !== '250' || !['campagne', 'parrainages', 'precampagne', 'entre2'].includes(s.fr.pres.phase) || (s.fr.pres.phase === 'entre2' && !s.fr.pres.finalists?.includes(pol.id)))) return false;
    if (a.id === 'dissoudre' && country.id !== '250' && country.regime === 'presidentiel') return false;
    return true;
  });

  const run = async (a: ActDef, target?: string, extra?: any) => {
    const r = await dispatch((a as any).role ? { t: 'role', act: a.id, target } : { t: 'act', act: a.id, target, extra });
    setResults((x) => [{ label: a.label, text: r.text, ok: r.ok }, ...x].slice(0, 12));
    if (!r.ok) useGame.getState().notify(r.text);
    setOpen(null);
  };

  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>{el ? 'L\'Agenda du président' : 'Agenda'}</h1>
          <div className="sub">{roleDef ? <>{roleDef.emoji} {roleDef.name} · </> : null}Il te reste <b className="gold">{pl.creneaux}</b> {el ? `rendez-vous libre${pl.creneaux > 1 ? 's' : ''}` : `créneau${pl.creneaux > 1 ? 'x' : ''}`} cette semaine. {el ? 'Un président parle peu : chaque rendez-vous pèse plus lourd.' : 'Ils se rechargent chaque lundi.'}</div>
          {daily && <div className="sub" style={{ marginTop: 4 }}>{fmtDay(s, s.day, true).split(' ')[0]} : {done ? <b className="good">✓ activité du jour faite, à demain !</b> : <b className="gold">une activité à choisir aujourd'hui</b>}{weekend ? ' · 🎉 c\'est le week-end : les rassemblements attirent bien plus de monde' : ''}</div>}
        </div>
      </div>
      {el && <div className="paper" style={{ marginBottom: 14 }}><WeekStrip /></div>}
      {results.length > 0 && (
        <div className="card hl" style={{ marginBottom: 14 }}>
          <h3>Comptes rendus</h3>
          {results.map((r, i) => (
            <div key={i} className="li small fadein">
              <b style={{ minWidth: 150 }}>{r.label}</b>
              <span className={r.ok ? '' : 'bad'}>{r.text}</span>
            </div>
          ))}
        </div>
      )}
      {(() => {
        const shown = onlyNow ? acts.filter((a) => pl.creneaux >= a.cost) : acts;
        const placed = new Set(GROUPS.flatMap((g) => g.ids));
        const groups = roleDef
          ? [{ id: 'metier', ico: roleDef.emoji, label: 'Ton métier', list: shown }]
          : [...GROUPS.map((g) => ({ ...g, list: shown.filter((a) => g.ids.includes(a.id)) })), { id: 'autres', ico: '✨', label: 'Autres actions', list: shown.filter((a) => !placed.has(a.id)) }].filter((g) => g.list.length);
        return (
          <>
            <div className="row wrap" style={{ gap: 6 }}>
              <button className={'btn sm ' + (onlyNow ? 'primary' : 'ghost')} onClick={() => setOnlyNow(!onlyNow)}>{onlyNow ? '✓ Seulement ce que je peux faire' : 'Seulement ce que je peux faire'}</button>
              {groups.length > 1 && <>
                <button className="btn sm ghost" onClick={() => setFold(Object.fromEntries(groups.map((g) => [g.id, true])))}>Tout replier</button>
                <button className="btn sm ghost" onClick={() => setFold({})}>Tout déplier</button>
              </>}
            </div>
            {!shown.length && <p className="muted small" style={{ marginTop: 14 }}>Plus assez de créneaux cette semaine. Ils reviennent lundi.</p>}
            {groups.map((g) => {
              const closed = groups.length > 1 && !!shut[g.id] && !g.list.some((a) => a.id === open);
              return (
                <div key={g.id} className={'act-group' + (closed ? ' closed' : '')}>
                  <button className="act-group-h" aria-expanded={!closed} onClick={() => setFold({ ...shut, [g.id]: !closed })}>
                    <span className="fold-chev" aria-hidden><Chev /></span>
                    <span aria-hidden>{g.ico}</span>
                    <b>{g.label}</b>
                    <span className="chip">{g.list.length}</span>
                  </button>
                  {!closed && <div className="grid g3">{g.list.map((a) => (
          <div key={a.id} className={'card' + (open === a.id ? ' hl' : '')}>
            <div className="row">
              <b style={{ fontSize: 16 }}>{a.label}</b>
              <div className="right row" style={{ gap: 4 }}>
                {a.cost > 0 && <span className="chip gold">{a.cost} ⏱</span>}
                {a.money && <span className="chip">{a.money} M€</span>}
              </div>
            </div>
            <p className="small muted" style={{ margin: '6px 0 10px' }}>{a.desc}</p>
            {GATHER.includes(a.id) && (weekend
              ? <p className="tiny good" style={{ margin: '-4px 0 10px' }}>🎉 C'est le week-end : il y aura bien plus de monde !</p>
              : <p className="tiny gold" style={{ margin: '-4px 0 10px' }}>💬 {advName}, {advRole} : « Garde ça pour le week-end, il y aura bien plus de monde. »</p>)}
            {a.id === 'entretien_pres' && !entretienPossible(s, pl).ok && open !== a.id && <p className="tiny muted" style={{ margin: '-4px 0 10px' }}>⏳ {entretienPossible(s, pl).text}</p>}
            {open === a.id ? (
              <Target a={a} onRun={(t, e) => run(a, t, e)} onCancel={() => setOpen(null)} />
            ) : (
              <button className="btn sm block" disabled={pl.creneaux < a.cost || (a.cost > 0 && done) || (a.id === 'entretien_pres' && !entretienPossible(s, pl).ok)} onClick={() => (a.target || a.id === 'marche' || a.id === 'porte' ? setOpen(a.id) : run(a))}>
                {a.cost > 0 && done ? 'Demain' : a.target ? 'Choisir…' : 'Lancer'}
              </button>
            )}
          </div>
        ))}</div>}
                </div>
              );
            })}
          </>
        );
      })()}
    </div>
  );
}

function Target({ a, onRun, onCancel }: { a: ActDef; onRun: (target?: string, extra?: any) => void; onCancel: () => void }) {
  const ctx = useMe()!;
  const { s, pl, pol, country } = ctx;
  const [theme, setTheme] = useState(THEMES[0].id);
  const [q, setQ] = useState('');
  const [text, setText] = useState('');
  const [game, setGame] = useState<'speech' | 'press' | null>(null);
  const fr = country.id === '250';
  if (a.target === 'entretien') return <PresInterview onClose={onCancel} />;
  if (a.target === 'chantier') {
    return (
      <div className="col">
        {CHANTIERS.map((c) => <button key={c.id} className="choice" style={{ minHeight: 0, padding: '8px 10px' }} onClick={() => onRun(c.id)}><div><div className="small t">{c.name}</div><div className="tiny muted">{c.cost} milliards prévus · {c.years} ans de travaux</div></div></button>)}
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'party') {
    const gs = groupesMaj(s, pl).filter((g) => !g.mine);
    return (
      <div className="col">
        {gs.length ? gs.map((g) => <div key={g.pid} className="li click" onClick={() => onRun(g.pid)}><b className="small">{g.nom}</b><span className="tiny right muted">{g.seats} députés · humeur {g.humeur}</span></div>) : <p className="small muted">Pas de groupe allié à recevoir.</p>}
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'lobby') {
    return (
      <div className="col">
        <div style={{ maxHeight: 240, overflowY: 'auto' }}>
          {LOBBIES.map((l) => <div key={l.id} className="li click" onClick={() => onRun(l.id)}><b className="small">{l.name}</b><span className={'tiny right ' + (lobbyRel(s, pl, l.id) < -20 ? 'bad' : 'muted')}>relation {Math.round(lobbyRel(s, pl, l.id))}</span></div>)}
        </div>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.id === 'meeting') return <MeetingTarget onRun={onRun} onCancel={onCancel} />;
  if (a.id === 'marche' || a.id === 'porte') return <TerrainTarget kind={a.id} onRun={onRun} onCancel={onCancel} />;
  if (a.target === 'media') {
    const list = country.medias.map((id) => s.medias[id]).filter(Boolean);
    return (
      <div className="col">
        <div style={{ maxHeight: 240, overflowY: 'auto' }}>
          {list.map((m) => (
            <div key={m.id} className="li click" onClick={() => onRun(m.id)}>
              <b className="small">{m.name}</b>
              <span className={'tiny right ' + ((pl.flags['rel_' + m.id] ?? 0) < 0 ? 'bad' : 'muted')}>relation {Math.round(pl.flags['rel_' + m.id] ?? 0)}</span>
            </div>
          ))}
        </div>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'city' || a.target === 'region') {
    const list = fr ? (a.target === 'city' ? FR_CITIES : FR_REGIONS) : ['la capitale', 'le nord', 'le sud', 'l\'est', 'l\'ouest', 'une zone rurale'];
    return (
      <div className="col">
        <select className="input" onChange={(e) => onRun(e.target.value)} defaultValue="">
          <option value="" disabled>Choisir…</option>
          {list.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'theme' || a.target === 'stance') {
    const th = THEMES.find((t) => t.id === theme)!;
    return (
      <div className="col">
        <select className="input" value={theme} onChange={(e) => setTheme(e.target.value)}>
          {THEMES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        {a.target === 'theme' ? (
          <button className="btn sm primary" onClick={() => onRun(theme)}>{(a as any).role ? 'Valider' : 'Travailler ce dossier'}</button>
        ) : (
          <>
          <div className="row wrap" style={{ gap: 6 }}>
            <button className="btn sm primary" onClick={() => setGame('speech')}>✍️ Écrire mon discours</button>
            {a.id === 'conf' && <button className="btn sm primary" onClick={() => setGame('press')}>🎤 Conférence en direct</button>}
          </div>
          {game && (
            // en 3D plein écran : la salle de presse, ou ton bureau pour l'allocution
            <StageOverlay
              scene={a.id === 'allocution' ? <OfficeScene me={pol.avatar} color={ctx.party?.color ?? '#d4af37'} focusY={0.3} /> : <PressRoomScene me={pol.avatar} color={ctx.party?.color ?? '#d4af37'} partyName={ctx.party?.name ?? pol.name} focusY={0.3} />}
              hud={<><div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.2em' }}>{a.id === 'allocution' ? 'Allocution télévisée' : game === 'press' ? 'Conférence de presse en direct' : 'Conférence de presse'}</div><div className="row small" style={{ marginTop: 6, gap: 8 }}><span className="live-dot" /> {a.id === 'allocution' ? 'Toutes les chaînes te retransmettent' : 'Les journalistes t\'attendent'}</div></>}
              exitLabel="✕ Annuler"
              onExit={() => setGame(null)}
            >
              {game === 'speech' && <SpeechWriter embedded s={s} pl={pl} me={pol} onCancel={() => setGame(null)} onDone={(t, st, score) => { setGame(null); onRun(t, { stance: st, score }); }} />}
              {game === 'press' && <PressConference embedded s={s} pl={pl} me={pol} onCancel={() => setGame(null)} onDone={(t, st, score, rel) => { setGame(null); onRun(t, { stance: st, score, rel }); }} />}
            </StageOverlay>
          )}
          <p className="tiny muted">Ou annonce simplement une position :</p>
          {th.stances.slice().sort((x, y) => lean(x.ideo) - lean(y.ideo)).map((st) => (
            <button key={st.id} className="choice" style={{ padding: '8px 10px', minHeight: 0 }} onClick={() => onRun(theme, st.id)}>
              <span className="dot" style={{ background: leanColor(lean(st.ideo)) }} />
              <div><div className="small t">{st.label}</div><div className="tiny muted">« {st.quote} »</div></div>
            </button>
          ))}
          </>
        )}
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'pol') {
    let pool = Object.values(s.pols).filter((p) => p.countryId === country.id && p.alive && p.id !== pol.id && !p.playerId);
    if (a.id === 'sonder') {
      const g = s.govs[country.id];
      const ids = new Set([g?.pmId, ...(g?.ministers.map((m) => m.polId) ?? [])]);
      pool = pool.filter((p) => ids.has(p.id));
    }
    if (a.id === 'debaucher') pool = pool.filter((p) => p.partyId !== pl.partyId);
    if (a.id === 'retirer') pool = s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== pol.id).map((c) => s.pols[c.polId]);
    // défier : les autres candidats encore en course (entre les deux tours, seulement ton adversaire)
    if (a.id === 'defier_cand') pool = (s.fr.pres.phase === 'entre2' ? (s.fr.pres.finalists ?? []).filter((id) => id !== pol.id) : s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== pol.id).map((c) => c.polId)).map((id) => s.pols[id]).filter((p) => p && !p.playerId);
    if ((a as any).role) {
      // les métiers peuvent viser l'autre joueur ; certains n'agissent que sur leurs clients ou leurs dossiers
      pool = Object.values(s.pols).filter((p) => p.countryId === '250' && p.alive && p.id !== pol.id);
      if (['co_mission', 'co_lacher', 'co_fuite'].includes(a.id)) pool = (pl.roleState?.clients ?? []).map((id) => s.pols[id]).filter(Boolean);
      if (['ju_perquisition', 'ju_auditionner', 'ju_mise_en_examen'].includes(a.id)) pool = Object.keys(pl.roleState?.cases ?? {}).map((id) => s.pols[id]).filter(Boolean);
      if (!pool.length) return <div className="col"><p className="small muted">{a.id.startsWith('co_') ? 'Tu n\'as pas encore de client : commence par « Signer un nouveau client ».' : 'Aucun dossier ouvert : commence par « Ouvrir une information judiciaire ».'}</p><button className="btn sm ghost" onClick={onCancel}>Annuler</button></div>;
    }
    pool = pool.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase())).sort((x, y) => y.notoriete - x.notoriete).slice(0, 40);
    return (
      <div className="col">
        <input className="input" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ maxHeight: 260, overflowY: 'auto' }}>
          {pool.map((p) => (
            <div key={p.id} className="li click" onClick={() => onRun(p.id)}>
              <PolPortrait s={s} p={p} size={32} />
              <div style={{ minWidth: 0 }}>
                <div className="small ellipsis"><b>{p.name}</b></div>
                <div className="tiny muted ellipsis">{p.partyId ? s.parties[p.partyId]?.short : 'SE'} · {p.role} · {ideoLabel(p.ideo)}</div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'country') {
    const list = Object.values(s.countries).filter((c) => c.id !== country.id && c.pop > 1 && (!q || c.name.toLowerCase().includes(q.toLowerCase()))).sort((x, y) => y.gdp - x.gdp).slice(0, 40);
    return (
      <div className="col">
        <input className="input" placeholder="Rechercher un pays…" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ maxHeight: 240, overflowY: 'auto' }}>
          {list.map((c) => {
            const key = c.id < country.id ? `${c.id}|${country.id}` : `${country.id}|${c.id}`;
            return (
              <div key={c.id} className="li click" onClick={() => onRun(c.id)}>
                <b className="small">{c.name}</b>
                <span className="tiny muted right">relations {Math.round(s.rel[key] ?? 0)}</span>
              </div>
            );
          })}
        </div>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'law') {
    return (
      <div className="col">
        <select className="input" defaultValue="" onChange={(e) => onRun(e.target.value)}>
          <option value="" disabled>{(a as any).role ? 'Quelle loi ?' : 'Quelle loi soumettre au peuple ?'}</option>
          {LAWS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  if (a.target === 'player' && a.id === 'p2_alliance') return <PactForm onCancel={onCancel} />;
  if (a.target === 'player') {
    return (
      <div className="col">
        {a.id === 'p2_alliance' && <textarea className="input" rows={3} placeholder="Ta proposition (facultatif)" value={text} onChange={(e) => setText(e.target.value)} />}
        <button className="btn sm primary" onClick={() => onRun(undefined, { text })}>Confirmer</button>
        <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      </div>
    );
  }
  return null;
}

function MeetingTarget({ onRun, onCancel }: { onRun: (target?: string, extra?: any) => void; onCancel: () => void }) {
  const ctx = useMe()!;
  const [city, setCity] = useState<string | null>(null);
  const [play, setPlay] = useState(false);
  const [q, setQ] = useState('');
  const fr = ctx.country.id === '250';
  const list = fr ? FR_CITIES : ['la capitale', 'le nord', 'le sud', 'l\'est', 'l\'ouest', 'une zone rurale'];
  const found = fr ? searchCommunes(q, 12) : [];
  return (
    <div className="col">
      <select className="input" onChange={(e) => setCity(e.target.value)} value={city && list.includes(city) ? city : ''}>
        <option value="" disabled>Dans quelle grande ville ?</option>
        {list.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      {fr && <input className="input" placeholder="…ou cherche n'importe quelle commune (plus de 2 000 habitants)" value={q} onChange={(e) => setQ(e.target.value)} />}
      {found.length > 0 && (
        <div style={{ maxHeight: 180, overflowY: 'auto' }}>
          {found.map((c) => <div key={c.insee} className={'li click' + (city === c.nom ? ' on' : '')} onClick={() => { setCity(c.nom); setQ(''); }}><b className="small">{c.nom}</b><span className="tiny muted right">{c.dept} · {c.pop.toLocaleString('fr-FR')} hab.</span></div>)}
        </div>
      )}
      {city && !list.includes(city) && <p className="small">Meeting à <b>{city}</b></p>}
      {city && (
        <div className="row" style={{ gap: 6 }}>
          <button className="btn sm primary" style={{ flex: 1 }} onClick={() => setPlay(true)}>Monter sur scène</button>
          <button className="btn sm" style={{ flex: 1 }} title="Sans mini-jeu : le résultat dépend de ton charisme" onClick={() => onRun(city)}>Laisser faire</button>
        </div>
      )}
      <button className="btn sm ghost" onClick={onCancel}>Annuler</button>
      {play && city && <MeetingGame s={ctx.s} me={ctx.pol} city={city} onCancel={() => setPlay(false)} onDone={(score, slogan) => { setPlay(false); onRun(city, { score, slogan }); }} />}
    </div>
  );
}

/** S-05 · le pacte écrit entre les deux joueurs : le jeu l'enregistre et détecte les trahisons. */
export function PactForm({ onCancel }: { onCancel?: () => void }) {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl } = ctx;
  const other = s.players.find((p) => p.id !== pl.id);
  const [cl, setCl] = useState<string[]>(['noattack']);
  const [days, setDays] = useState(180);
  const [secret, setSecret] = useState(false);
  if (!other) return null;
  const op = s.pols[other.polId];
  const mine = (s.pacts ?? []).filter((p) => p.from === pl.id || p.to === pl.id).slice(-4).reverse();
  const toggle = (id: string) => setCl(cl.includes(id) ? cl.filter((x) => x !== id) : [...cl, id]);
  const send = async () => {
    const r = await dispatch({ t: 'pacte', clauses: cl, days, secret });
    useGame.getState().notify(r.text);
    onCancel?.();
  };
  const st = { propose: 'en attente', actif: 'en vigueur', trahi: 'trahi', expire: 'expiré', refuse: 'refusé' } as Record<string, string>;
  return (
    <div className="col">
      <p className="tiny muted">Coche ce que vous vous promettez avec {op.name}. Le trahir coûte cher en crédibilité.</p>
      {CLAUSES.map((c) => (
        <label key={c.id} className="row small" style={{ gap: 8, cursor: 'pointer' }}>
          <input type="checkbox" checked={cl.includes(c.id)} onChange={() => toggle(c.id)} />
          <span>{c.label.replace('Tu retires', `${op.name} retire`).replace('Tes députés', `Les députés de ${op.name}`)}</span>
        </label>
      ))}
      <div className="row small" style={{ gap: 8 }}>
        <span>Durée</span>
        <select value={days} onChange={(e) => setDays(+e.target.value)}>
          <option value={90}>3 mois</option>
          <option value={180}>6 mois</option>
          <option value={365}>1 an</option>
          <option value={1825}>5 ans</option>
        </select>
      </div>
      <label className="row small" style={{ gap: 8, cursor: 'pointer' }}><input type="checkbox" checked={secret} onChange={(e) => setSecret(e.target.checked)} /> Pacte secret (pas de crédibilité gagnée, mais pas de critiques… sauf s'il fuite)</label>
      <button className="btn sm primary" disabled={!cl.length} onClick={send}>Envoyer le pacte</button>
      {onCancel && <button className="btn sm ghost" onClick={onCancel}>Annuler</button>}
      {mine.length > 0 && (
        <div style={{ marginTop: 6 }}>
          {mine.map((p) => <div key={p.id} className="tiny muted">• {p.clauses.length} clause(s) · {st[p.status]}{p.status === 'trahi' && p.breaker ? ` par ${s.pols[s.players.find((x) => x.id === p.breaker)!.polId].name}` : ''}</div>)}
        </div>
      )}
    </div>
  );
}

/** 2F-07 · le marché du dimanche : trois rencontres, il faut réagir vite. */
function TerrainTarget({ kind, onRun, onCancel }: { kind: 'marche' | 'porte'; onRun: (target?: string, extra?: any) => void; onCancel: () => void }) {
  const ctx = useMe()!;
  return <TerrainGame kind={kind} s={ctx.s} me={ctx.pol} onCancel={onCancel} onDone={(score) => onRun(undefined, { score })} />;
}
