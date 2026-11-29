import { useMemo, useState, lazy, Suspense } from 'react';
import countriesLib from 'i18n-iso-countries';
import frLocale from 'i18n-iso-countries/langs/fr.json';
import type { Avatar, Ideo, RoleId } from '../../engine/types';
import { ROLES, LOBBY_SECTORS, UNIONS, REGIONS, LOCAL_CITIES } from '../../engine/roles2';
import { LOBBIES } from '../../engine/societe';
import { DEPTS } from '../../data/departements';
import { randomAvatar, type PlayerSetup } from '../../engine/world';
import { Rng, hashStr } from '../../engine/rng';
import { WORLD, WORLD_PARTIES, EXTRA } from '../../data/world';
import { FR_MEDIAS, FR_PARTIES, FR_POLS, FR_CANDIDATES } from '../../data/france';
import { BACKGROUNDS, TRAITS, PROGRAM_MEASURES } from '../../data/backgrounds';
import { AXES, ideoLabel } from '../../engine/ideology';
import { Portrait, regimeLabel, leanColor } from '../components';
import StyleEditor from '../StyleEditor';
import { lean } from '../../engine/media';
import type { Purpose } from '../../App';

const Avatar3D = lazy(() => import('../three/Avatar3D'));
countriesLib.registerLocale(frLocale as any);

export function flag(a2: string) {
  if (!a2 || a2.length !== 2) return '🏳️';
  return String.fromCodePoint(...[...a2.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));
}
export function countryName(id: string) {
  if (EXTRA[id]) return EXTRA[id].name;
  try {
    const a2 = countriesLib.numericToAlpha2(id);
    return (a2 && (countriesLib.getName(a2, 'fr') as string)) || id;
  } catch {
    return id;
  }
}
const a2of = (id: string) => {
  try {
    return countriesLib.numericToAlpha2(id) ?? '';
  } catch {
    return '';
  }
};

const COLORS = ['#e11d48', '#f97316', '#eab308', '#22c55e', '#14b8a6', '#06b6d4', '#3b82f6', '#6366f1', '#8b5cf6', '#d946ef', '#ec4899', '#64748b', '#0f172a', '#a16207'];
const PRIORITY = ['250', '276', '826', '380', '724', '616', '528', '056', '840', '156', '643', '804', '376', '364', '682', '784', '634', '792', '076', '032', '484', '170', '012', '504', '566', '710', '686', '384', '818', '356', '392'];

export default function Setup({ purpose, onDone, onBack, label }: { purpose: Purpose; onDone: (s: PlayerSetup) => void; onBack: () => void; label?: string }) {
  const [step, setStep] = useState(0);
  const [pseudo, setPseudo] = useState('');
  const [mode, setMode] = useState<'carriere' | 'nation'>('carriere');
  const [country, setCountry] = useState('250');
  const [q, setQ] = useState('');
  const [who, setWho] = useState<'real' | 'custom'>('custom');
  const [realId, setRealId] = useState<string>('');
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'H' | 'F'>('H');
  const [age, setAge] = useState(38);
  const [bg, setBg] = useState('avocat');
  const [traits, setTraits] = useState<string[]>([]);
  const [ideo, setIdeo] = useState<Ideo>({ eco: 0, auth: 0, souv: 0, soc: 0, env: 0 });
  const [avatar, setAvatar] = useState<Avatar>({ skin: 1, hair: 1, hairColor: 1, face: 0, glasses: false, beard: false, suit: 0, hairStyle: 'court', glassesStyle: 'aucune', beardStyle: 'aucune', outfit: 'costume', tie: 0, pin: 'aucun', watch: 'classique' });
  const [partyMode, setPartyMode] = useState<'new' | 'join'>('new');
  const [joinParty, setJoinParty] = useState('');
  const [pName, setPName] = useState('');
  const [pShort, setPShort] = useState('');
  const [pColor, setPColor] = useState('#8b5cf6');
  const [slogan, setSlogan] = useState('');
  const [program, setProgram] = useState<string[]>([]);
  const [role, setRole] = useState<RoleId>('politique');
  const [roleTarget, setRoleTarget] = useState('');
  const [showRoles, setShowRoles] = useState(false);
  const [prologue, setPrologue] = useState(false);
  const newRole = role !== 'politique' && role !== 'journaliste';
  const [media, setMedia] = useState('monde');
  const [difficulty, setDifficulty] = useState('normal');
  const [random, setRandom] = useState(false);
  const [draft, setDraft] = useState(true);
  const [traitor, setTraitor] = useState(false);
  const [coop, setCoop] = useState(false);
  const [handicap, setHandicap] = useState<'' | 'p1' | 'p2'>('');
  // dans un salon, on ne sait pas encore qui arrivera le premier : les réglages de la partie comptent si c'est toi
  const salon = purpose === 'salon' || purpose === 'salonLocal';
  const firstPlayer = purpose === 'solo' || purpose === 'host' || salon || (purpose === 'hotseat' && !!label?.startsWith('Joueur 1'));
  const twoPlayers = purpose === 'host' || purpose === 'hotseat' || salon;

  const steps = ['Mode', 'Pays', 'Personnage', ...(who === 'custom' ? ['Création'] : []), ...(mode === 'carriere' && who === 'custom' && role === 'politique' ? ['Parti'] : []), 'C\'est parti'];
  const stepName = steps[step];
  const countries = useMemo(() => {
    const ids = [...Object.keys(WORLD).filter((id) => WORLD[id][0] > 0.05), ...Object.keys(EXTRA)];
    const list = ids.map((id) => ({ id, name: countryName(id), row: WORLD[id] ?? EXTRA[id].row, detailed: id === '250' || !!WORLD_PARTIES[id] }));
    list.sort((a, b) => {
      const pa = PRIORITY.indexOf(a.id);
      const pb = PRIORITY.indexOf(b.id);
      if (pa >= 0 || pb >= 0) return (pa < 0 ? 999 : pa) - (pb < 0 ? 999 : pb);
      return a.name.localeCompare(b.name, 'fr');
    });
    return list;
  }, []);
  const row = WORLD[country] ?? EXTRA[country]?.row;
  const parties = country === '250' ? FR_PARTIES.map((p) => ({ id: p.id, name: p.name, short: p.short, color: p.color })) : (WORLD_PARTIES[country] ?? []).map(([n, s, c]) => ({ id: `${country}_${s.toLowerCase().replace(/[^a-z0-9]/g, '')}`, name: n, short: s, color: c }));

  const canNext = () => {
    if (stepName === 'Personnage') return who === 'custom' || (mode === 'nation' ? true : !!realId);
    if (stepName === 'Création') return name.trim().length >= 3 && traits.length >= 1;
    if (stepName === 'Parti') return partyMode === 'join' ? !!joinParty && parties.length > 0 : pName.trim().length >= 2 && pShort.trim().length >= 1;
    return true;
  };

  const finish = () => {
    const setup: PlayerSetup = { pseudo: pseudo.trim() || (who === 'custom' ? name.trim() : ''), mode, countryId: country };
    if (who === 'real') {
      if (mode === 'nation') setup.realLeader = true;
      else setup.realPolId = realId;
    } else {
      setup.custom = { name: name.trim(), gender, age, background: bg, traits, ideo, avatar };
      if (mode === 'carriere' && role === 'politique') {
        if (partyMode === 'join' && joinParty) setup.joinParty = joinParty;
        else setup.newParty = { name: pName.trim(), short: pShort.trim().toUpperCase(), color: pColor, slogan: slogan.trim() };
        setup.program = program;
      }
    }
    if (role === 'journaliste') {
      setup.role = 'journaliste';
      setup.media = media;
    }
    if (newRole) {
      setup.role = role;
      setup.roleTarget = roleTarget || undefined;
    }
    if (who === 'custom' && prologue) setup.prologue = true;
    if (firstPlayer) setup.options = { difficulty, random, ...(twoPlayers ? { draft, traitor, coop, handicap } : {}) };
    onDone(setup);
  };

  const filtered = countries.filter((c) => !q || c.name.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="setup">
      {label && <div className="chip gold" style={{ marginBottom: 10 }}>{label}</div>}
      <div className="row">
        <button className="btn ghost" onClick={() => (step === 0 ? onBack() : setStep(step - 1))}>← {step === 0 ? 'Menu' : 'Retour'}</button>
        <div className="steps" style={{ margin: '0 0 0 12px' }}>
          {steps.map((s, i) => (
            <span key={s} className={'step' + (i === step ? ' on' : i < step ? ' done' : '')}>{i + 1}. {s}</span>
          ))}
        </div>
        <div className="right">
          {step < steps.length - 1 ? (
            <button className="btn primary" disabled={!canNext()} onClick={() => setStep(step + 1)}>Suivant →</button>
          ) : (
            <button className="btn primary lg" onClick={finish}>{purpose === 'join' ? 'Rejoindre la partie' : salon ? 'Entrer dans le salon' : purpose === 'hotseat' && label?.startsWith('Joueur 1') ? 'Au joueur 2 →' : 'Lancer la partie'}</button>
          )}
        </div>
      </div>

      {stepName === 'Mode' && (
        <div className="fadein" style={{ marginTop: 20 }}>
          <h1 style={{ fontSize: 30, marginBottom: 6 }}>Comment veux-tu jouer ?</h1>
          <p className="muted" style={{ marginBottom: 20 }}>{purpose === 'solo' ? 'Partie solo.' : purpose === 'hotseat' ? `${label} : deux joueurs sur le même appareil, chacun son tour. L'autre ne regarde pas !` : purpose === 'host' ? 'Tu crées une partie à deux : tu es l\'hôte.' : salon ? 'Partie à deux dans un salon : crée ton personnage, puis tu entres dans le salon.' : 'Tu rejoins une partie à deux.'}</p>
          <label className="lbl">Ton pseudo</label>
          <input className="input" style={{ maxWidth: 360, marginBottom: 22 }} value={pseudo} onChange={(e) => setPseudo(e.target.value)} placeholder="Ex : Paolo" />
          <div className="grid g2">
            <button className={'pick bigpick' + (mode === 'carriere' && role === 'politique' ? ' on' : '')} onClick={() => { setMode('carriere'); setRole('politique'); }}>
              <span style={{ fontSize: 34 }}>🗳️</span>
              <h2>Carrière politique</h2>
              <p className="muted">Tu incarnes un·e politique (réel·le ou créé·e). Interviews, réseaux, parti, parrainages, débats, élections : tu dois arriver au pouvoir. Ensuite, tu gouvernes.</p>
            </button>
            <button className={'pick bigpick' + (mode === 'carriere' && role === 'journaliste' ? ' on' : '')} onClick={() => { setMode('carriere'); setRole('journaliste'); setWho('custom'); setCountry('250'); }}>
              <span style={{ fontSize: 34 }}>📰</span>
              <h2>Journaliste politique</h2>
              <p className="muted">Tu enquêtes, tu décroches des interviews, tu sors des scoops. À deux : l'autre fait campagne et toi, tu cherches ses secrets.</p>
            </button>
            <button className={'pick bigpick' + (mode === 'nation' ? ' on' : '')} onClick={() => { setMode('nation'); setRole('politique'); }}>
              <span style={{ fontSize: 34 }}>🏛️</span>
              <h2>Chef d'État</h2>
              <p className="muted">Tu diriges directement un pays : gouvernement, Parlement, budget, crises, diplomatie, guerres… et un curseur entre démocratie et dictature.</p>
            </button>
            <button className={'pick bigpick' + (newRole || showRoles ? ' on' : '')} onClick={() => setShowRoles(!showRoles)}>
              <span style={{ fontSize: 34 }}>🎭</span>
              <h2>Un autre métier</h2>
              <p className="muted">Directeur·rice de campagne, chef·fe syndical·e, patron·ne de presse, lobbyiste, juge, maire, préfet·e, leader d'un mouvement, Commission européenne… La politique vue d'ailleurs.</p>
            </button>
          </div>
          {(showRoles || newRole) && (
            <div className="grid g3 fadein" style={{ marginTop: 14 }}>
              {ROLES.map((r) => (
                <button key={r.id} className={'pick' + (role === r.id ? ' on' : '')} onClick={() => { setMode('carriere'); setRole(r.id); setRoleTarget(''); setWho('custom'); setCountry('250'); }}>
                  <span style={{ fontSize: 26 }}>{r.emoji}</span>
                  <div style={{ minWidth: 0 }}>
                    <b>{r.name}</b>
                    <div className="tiny muted">{r.desc}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {stepName === 'Pays' && (
        <div className="fadein">
          <div className="row" style={{ marginBottom: 14 }}>
            <h1 style={{ fontSize: 26 }}>Choisis ton pays</h1>
            <input className="input right" style={{ maxWidth: 280 }} placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {mode === 'carriere' && <p className="muted small" style={{ marginBottom: 12 }}>La France est entièrement détaillée (présidentielle 2027, parrainages, Assemblée, Sénat, médias). Les pays marqués ★ ont leurs vrais partis. Les autres ont un système politique simplifié.</p>}
          <div className="grid g3">
            {filtered.map((c) => (
              <button key={c.id} className={'pick' + (country === c.id ? ' on' : '')} onClick={() => setCountry(c.id)}>
                <span style={{ fontSize: 28 }}>{flag(a2of(c.id))}</span>
                <div style={{ minWidth: 0 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <b className="ellipsis">{c.name}</b>
                    {c.detailed && <span className="gold small">★</span>}
                  </div>
                  <div className="tiny muted ellipsis">{c.row[4]} · {regimeLabel(c.row[2])}</div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {stepName === 'Personnage' && (
        <div className="fadein">
          <h1 style={{ fontSize: 26, marginBottom: 14 }}>Qui es-tu ?</h1>
          <div className="tabs">
            <button className={'tab' + (who === 'custom' ? ' on' : '')} onClick={() => setWho('custom')}>Créer mon perso</button>
            {(mode === 'nation' || country === '250') && <button className={'tab' + (who === 'real' ? ' on' : '')} onClick={() => setWho('real')}>Incarner une personnalité réelle</button>}
          </div>
          {who === 'custom' && <p className="muted">Tu vas créer ton personnage{mode === 'carriere' ? ' et ton parti (ou rejoindre un parti existant)' : ', qui prend la tête du pays'}. Partir de zéro est plus long et plus dur… mais plus gratifiant.</p>}
          {who === 'real' && mode === 'nation' && (
            <div className="card hl" style={{ maxWidth: 520 }}>
              <b style={{ fontSize: 18 }}>{row?.[4]}</b>
              <p className="muted">{row?.[5]} de {countryName(country)}</p>
              {country === '250' && <p className="small" style={{ marginTop: 8 }}>⚠️ Emmanuel Macron ne peut pas se représenter en 2027. À toi de préparer ta succession… ou de changer la Constitution.</p>}
              {row?.[11] && <p className="small muted" style={{ marginTop: 8 }}>{row[11]}</p>}
            </div>
          )}
          {who === 'real' && mode === 'carriere' && (
            <div className="grid g3">
              {FR_POLS.filter((p) => p.id !== 'macron').map((p) => {
                const party = FR_PARTIES.find((x) => x.id === p.party);
                const cand = FR_CANDIDATES.find((c) => c.pol === p.id);
                return (
                  <button key={p.id} className={'pick' + (realId === p.id ? ' on' : '')} onClick={() => setRealId(p.id)}>
                    <Portrait a={randomAvatar(new Rng(hashStr(p.id + 'av')), p.g)} bg={party?.color ?? '#333'} size={44} />
                    <div style={{ minWidth: 0 }}>
                      <b className="ellipsis" style={{ display: 'block' }}>{p.name}</b>
                      <div className="tiny muted ellipsis">{party?.short ?? 'DVD'} · {p.role}</div>
                      {cand && <span className="chip gold" style={{ marginTop: 4 }}>{cand.poll} % au 1er tour</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {stepName === 'Création' && (
        <div className="fadein grid" style={{ gridTemplateColumns: 'minmax(0,1fr) 320px', alignItems: 'start' }}>
          <div className="col" style={{ gap: 16 }}>
            <div className="card">
              <div className="grid g3">
                <div>
                  <label className="lbl">Prénom et nom</label>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Ex : Léo Martin" />
                </div>
                <div>
                  <label className="lbl">Genre</label>
                  <div className="row">
                    <button className={'btn ' + (gender === 'H' ? 'blue' : '')} onClick={() => { setGender('H'); setAvatar({ ...avatar, hairStyle: ['carre', 'mi_long', 'long', 'chignon', 'queue'].includes(avatar.hairStyle ?? '') ? 'court' : avatar.hairStyle, outfit: avatar.outfit === 'tailleur' ? 'costume' : avatar.outfit }); }}>Homme</button>
                    <button className={'btn ' + (gender === 'F' ? 'blue' : '')} onClick={() => { setGender('F'); setAvatar({ ...avatar, hairStyle: ['court', 'raie', 'degrade', 'degarni', 'chauve'].includes(avatar.hairStyle ?? '') ? 'carre' : avatar.hairStyle, beard: false, beardStyle: 'aucune', outfit: avatar.outfit === 'costume' ? 'tailleur' : avatar.outfit, tie: -1 }); }}>Femme</button>
                  </div>
                </div>
                <div>
                  <label className="lbl">Âge : {age} ans</label>
                  <input type="range" min={18} max={80} value={age} onChange={(e) => setAge(+e.target.value)} />
                </div>
              </div>
            </div>
            <div className="card">
              <h3>Ton métier d'avant</h3>
              <p className="muted small" style={{ marginBottom: 10 }}>Il change tes stats, ton image auprès des électeurs… et les questions que les journalistes te poseront.</p>
              <div className="grid g3">
                {BACKGROUNDS.map((b) => (
                  <button key={b.id} className={'pick' + (bg === b.id ? ' on' : '')} style={{ minHeight: 0, flexDirection: 'column', alignItems: 'flex-start', gap: 4 }} onClick={() => setBg(b.id)}>
                    <b>{b.name}</b>
                    <span className="tiny muted">{b.desc}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="card">
              <h3>Traits de caractère (2 maximum)</h3>
              <div className="row wrap" style={{ gap: 8 }}>
                {TRAITS.map((t) => {
                  const on = traits.includes(t.id);
                  return (
                    <button key={t.id} title={t.desc} className={'btn sm ' + (on ? 'primary' : '')} onClick={() => setTraits(on ? traits.filter((x) => x !== t.id) : traits.length < 2 ? [...traits, t.id] : [traits[1], t.id])}>
                      {t.name}
                    </button>
                  );
                })}
              </div>
              {traits.length > 0 && <p className="small muted" style={{ marginTop: 10 }}>{traits.map((t) => TRAITS.find((x) => x.id === t)!.desc).join(' · ')}</p>}
            </div>
            <div className="card">
              <div className="row" style={{ marginBottom: 10 }}>
                <h3 style={{ margin: 0 }}>Tes idées</h3>
                <span className="chip gold right">{ideoLabel(ideo)}</span>
              </div>
              {AXES.map((ax) => (
                <div key={ax.key} style={{ marginBottom: 8 }}>
                  <div className="row tiny muted"><span>{ax.neg}</span><b className="right" style={{ color: 'var(--text)' }}>{ax.name}</b><span className="right">{ax.pos}</span></div>
                  <input type="range" min={-100} max={100} value={ideo[ax.key]} onChange={(e) => setIdeo({ ...ideo, [ax.key]: +e.target.value })} />
                </div>
              ))}
            </div>
          </div>
          <div className="col" style={{ position: 'sticky', top: 10 }}>
            <Suspense fallback={<div style={{ height: 280 }} />}>
              <Avatar3D a={avatar} color={pColor} height={280} />
            </Suspense>
            <div className="card">
              <h3>Apparence et style</h3>
              <StyleEditor value={avatar} onChange={setAvatar} />
            </div>
          </div>
        </div>
      )}

      {stepName === 'Parti' && (
        <div className="fadein">
          <h1 style={{ fontSize: 26, marginBottom: 14 }}>Ton parti</h1>
          <div className="tabs">
            <button className={'tab' + (partyMode === 'new' ? ' on' : '')} onClick={() => setPartyMode('new')}>Créer mon parti</button>
            {parties.length > 0 && <button className={'tab' + (partyMode === 'join' ? ' on' : '')} onClick={() => setPartyMode('join')}>Rejoindre un parti existant</button>}
          </div>
          {partyMode === 'join' ? (
            <div className="grid g3">
              {parties.map((p) => (
                <button key={p.id} className={'pick' + (joinParty === p.id ? ' on' : '')} onClick={() => setJoinParty(p.id)}>
                  <span className="dot" style={{ background: p.color, width: 18, height: 18 }} />
                  <div><b>{p.short}</b><div className="tiny muted">{p.name}</div></div>
                </button>
              ))}
              <p className="muted small" style={{ gridColumn: '1 / -1' }}>Dans un parti existant, tu profites de son réseau… mais tu devras t'imposer face à ses chefs (primaire, guerre des chefs).</p>
            </div>
          ) : (
            <div className="grid" style={{ gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', alignItems: 'start' }}>
              <div className="card col">
                <label className="lbl">Nom du parti</label>
                <input className="input" value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Ex : Le Mouvement" />
                <label className="lbl">Sigle</label>
                <input className="input" maxLength={6} value={pShort} onChange={(e) => setPShort(e.target.value.toUpperCase())} placeholder="LM" />
                <label className="lbl">Slogan</label>
                <input className="input" value={slogan} onChange={(e) => setSlogan(e.target.value)} placeholder="Ex : La France qui ose" />
                <label className="lbl">Couleur</label>
                <div className="row wrap">
                  {COLORS.map((c) => (
                    <button key={c} onClick={() => setPColor(c)} style={{ width: 34, height: 34, borderRadius: 8, background: c, border: pColor === c ? '3px solid #fff' : '1px solid #333' }} />
                  ))}
                </div>
              </div>
              <div className="card">
                <h3>Programme ({program.length}/6 mesures phares)</h3>
                <div className="col" style={{ gap: 6 }}>
                  {PROGRAM_MEASURES.map((m) => {
                    const on = program.includes(m.id);
                    return (
                      <button key={m.id} className={'pick' + (on ? ' on' : '')} style={{ minHeight: 40, padding: '8px 12px' }} onClick={() => setProgram(on ? program.filter((x) => x !== m.id) : program.length < 6 ? [...program, m.id] : program)}>
                        <span className="dot" style={{ background: leanColor(lean(m.ideo)) }} />
                        <span className="small">{m.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {stepName === 'C\'est parti' && (
        <div className="fadein card hl" style={{ marginTop: 20, maxWidth: 700 }}>
          <h1 style={{ fontSize: 26, marginBottom: 10 }}>Récapitulatif</h1>
          <p>Mode : <b>{mode === 'nation' ? 'Chef d\'État' : newRole ? ROLES.find((r) => r.id === role)?.name : role === 'journaliste' ? 'Journaliste politique' : 'Carrière politique'}</b></p>
          <p>Pays : <b>{flag(a2of(country))} {countryName(country)}</b></p>
          <p>Personnage : <b>{who === 'real' ? (mode === 'nation' ? row?.[4] : FR_POLS.find((p) => p.id === realId)?.name) : `${name} (${BACKGROUNDS.find((b) => b.id === bg)?.name})`}</b></p>
          {mode === 'carriere' && who === 'custom' && role === 'politique' && <p>Parti : <b>{partyMode === 'join' ? parties.find((p) => p.id === joinParty)?.name : `${pName} (${pShort})`}</b></p>}
          {role === 'journaliste' && (
            <div style={{ marginTop: 10 }}>
              <label className="lbl">Ton média</label>
              <select className="input" value={media} onChange={(e) => setMedia(e.target.value)} style={{ maxWidth: 320 }}>
                {FR_MEDIAS.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          )}
          {newRole && <RoleTargetPicker role={role} value={roleTarget} onChange={setRoleTarget} />}
          {who === 'custom' && (
            <label className="row small" style={{ gap: 8, marginTop: 12, cursor: 'pointer' }}>
              <input type="checkbox" checked={prologue} onChange={(e) => setPrologue(e.target.checked)} /> Jouer d'abord le prologue : une année dans ton ancien métier ({BACKGROUNDS.find((b) => b.id === bg)?.name}), avec des choix qui façonnent ton personnage
            </label>
          )}
          {firstPlayer && (
            <div style={{ marginTop: 14 }}>
              <label className="lbl">Difficulté</label>
              <div className="row wrap" style={{ gap: 6 }}>
                {[['facile', 'Facile'], ['normal', 'Normal'], ['difficile', 'Difficile'], ['realiste', 'Réaliste']].map(([id, l]) => <button key={id} className={'btn sm ' + (difficulty === id ? 'primary' : '')} onClick={() => setDifficulty(id)}>{l}</button>)}
              </div>
              <p className="tiny muted">Réaliste : médias plus durs, plus de crises, taux d'emprunt plus élevés, adversaires plus agressifs.</p>
              <label className="row small" style={{ gap: 8, marginTop: 10, cursor: 'pointer' }}><input type="checkbox" checked={random} onChange={(e) => setRandom(e.target.checked)} /> Mélanger la situation de départ (sondages, personnalités, une crise surprise)</label>
              {twoPlayers && (
                <>
                  <label className="lbl" style={{ marginTop: 12 }}>Options à deux</label>
                  <label className="row small" style={{ gap: 8, cursor: 'pointer' }}><input type="checkbox" checked={draft} onChange={(e) => setDraft(e.target.checked)} /> Sélection de départ : choisir à tour de rôle conseillers, alliés et régions</label>
                  <label className="row small" style={{ gap: 8, cursor: 'pointer' }}><input type="checkbox" checked={traitor} onChange={(e) => setTraitor(e.target.checked)} /> Le traître caché : l'un de vous reçoit en secret l'ordre de trahir l'autre</label>
                  <label className="row small" style={{ gap: 8, cursor: 'pointer' }}><input type="checkbox" checked={coop} onChange={(e) => setCoop(e.target.checked)} /> Coopération : vous êtes dans le même camp contre l'ordinateur</label>
                  <div className="row small" style={{ gap: 6, marginTop: 6 }}>Handicap pour équilibrer :
                    {[['', 'Aucun'], ['p1', 'Aider le joueur 1'], ['p2', 'Aider le joueur 2']].map(([id, l]) => <button key={id} className={'btn sm ' + (handicap === id ? 'primary' : '')} onClick={() => setHandicap(id as any)}>{l}</button>)}
                  </div>
                </>
              )}
            </div>
          )}
          <p className="muted small" style={{ marginTop: 12 }}>La partie commence le dimanche 29 novembre 2026. Appuie sur « Continuer » en haut à droite pour faire avancer le temps : le jeu s'arrête dès qu'une décision t'attend.</p>
        </div>
      )}
    </div>
  );
}

/** 2B : ce que le métier choisi doit cibler (candidat, syndicat, média, secteur, territoire, département…). */
function RoleTargetPicker({ role, value, onChange }: { role: RoleId; value: string; onChange: (v: string) => void }) {
  const sel = (label: string, opts: [string, string][], hint?: string) => (
    <div style={{ marginTop: 10 }}>
      <label className="lbl">{label}</label>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)} style={{ maxWidth: 360 }}>
        <option value="">Au choix du jeu</option>
        {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
      {hint && <p className="tiny muted" style={{ marginTop: 4 }}>{hint}</p>}
    </div>
  );
  if (role === 'directeur') return sel('Le candidat que tu fais élire', FR_CANDIDATES.map((c) => [c.pol, FR_POLS.find((p) => p.id === c.pol)?.name ?? c.pol]), 'Il est géré par l\'ordinateur : il suit tes conseils… s\'il te fait confiance.');
  if (role === 'syndicaliste') return sel('Ton syndicat', UNIONS.map((id) => [id, LOBBIES.find((l) => l.id === id)?.name ?? id]), 'L\'organisation existe ; tout ce qui t\'arrive dans le jeu est fictif.');
  if (role === 'patron_presse') return sel('Le média que tu diriges', FR_MEDIAS.map((m) => [m.id, m.name]));
  if (role === 'lobbyiste') return sel('Le secteur que tu défends', LOBBY_SECTORS.map((x) => [x.id, x.name.charAt(0).toUpperCase() + x.name.slice(1)]));
  if (role === 'elu_local') return sel('Ta ville ou ta région', [...LOCAL_CITIES.map((c) => ['ville:' + c, 'Mairie de ' + c] as [string, string]), ...REGIONS.map((r) => ['region:' + r, 'Région ' + r] as [string, string])]);
  if (role === 'prefet') return sel('Ton département', DEPTS.map((d) => [d.code, `${d.name} (${d.code})`]));
  if (role === 'mouvement') return (
    <div style={{ marginTop: 10 }}>
      <label className="lbl">Le nom de ton mouvement</label>
      <input className="input" style={{ maxWidth: 360 }} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Ex : Colère commune" />
    </div>
  );
  return null;
}
