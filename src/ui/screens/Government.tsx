import { useState, lazy, Suspense } from 'react';
import { useGame, useMe } from '../../store';
import { LAWS } from '../../data/laws';
import { PORTFOLIOS } from '../../data/france';
import { PolPortrait, Stat, Tabs, democracyLabel, knownRange, leanColor, reliability } from '../components';
import { lean } from '../../engine/media';
import { majorityParties, campSeats, voteChamber, can493 } from '../../engine/politics';
import { indicators } from '../../engine/v2';
import { dist } from '../../engine/ideology';
import type { Budget } from '../../engine/types';
import { useUI } from '../uiState';

const Hemicycle = lazy(() => import('../three/Hemicycle'));

export default function Government() {
  const ctx = useMe()!;
  const { s, country } = ctx;
  const g = s.govs[country.id];
  const [tab, setTab] = useState<'equipe' | 'lois' | 'budget' | 'regime'>('equipe');
  if (!g) return <p className="muted">Tu ne diriges pas de gouvernement.</p>;
  const demo = democracyLabel(country.democracy);
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Gouvernement</h1>
          <div className="sub">Popularité {Math.round(country.approval)} % · Ton camp : {campSeats(s, country, g)} sièges sur {country.chambers[0]?.seats} · Solidité {indicators(s, ctx.pl).solidite}/100{indicators(s, ctx.pl).grace > 0 ? ` · État de grâce : encore ${indicators(s, ctx.pl).grace} jours` : ''} · <span style={{ color: demo.c }}>{demo.t}</span></div>
        </div>
      </div>
      <Tabs value={tab} onChange={setTab} items={[{ id: 'equipe', label: 'Mon équipe' }, { id: 'lois', label: 'Lois' }, { id: 'budget', label: 'Budget' }, { id: 'regime', label: 'Démocratie ↔ dictature' }]} />
      {tab === 'equipe' && <Team />}
      {tab === 'lois' && <Laws />}
      {tab === 'budget' && <BudgetView />}
      {tab === 'regime' && <Regime />}
    </div>
  );
}

function Team() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, pol, country } = ctx;
  const g = s.govs[country.id]!;
  const [pick, setPick] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const team = [...(g.pmId ? [{ portfolio: 'Premier ministre', polId: g.pmId }] : []), ...g.ministers];
  const maj = majorityParties(s, g);
  const pool = Object.values(s.pols)
    .filter((p) => p.countryId === country.id && p.alive && !p.playerId && p.id !== pol.id && !team.some((t) => t.polId === p.id))
    .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => (maj.has(b.partyId ?? '') ? 1 : 0) - (maj.has(a.partyId ?? '') ? 1 : 0) || b.stats.competence - a.stats.competence)
    .slice(0, 40);
  const portfolios = PORTFOLIOS.filter((pf) => pf === 'Premier ministre' || !team.some((t) => t.portfolio === pf) || true);
  return (
    <>
      {!g.pmId && country.regime !== 'presidentiel' && (
        <div className="card hl" style={{ marginBottom: 12 }}><b>⚠️ Tu n'as pas de Premier ministre.</b> <button className="btn sm primary" onClick={() => setPick('Premier ministre')}>En nommer un</button></div>
      )}
      <div className="grid g3">
        {team.map((m) => {
          const p = s.pols[m.polId];
          if (!p) return null;
          const k = pl.knowledge[p.id] ?? 20;
          return (
            <div key={m.portfolio} className="card">
              <div className="row">
                <PolPortrait s={s} p={p} size={46} />
                <div style={{ minWidth: 0 }}>
                  <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.06em' }}>{m.portfolio}</div>
                  <b className="ellipsis" style={{ display: 'block' }}>{p.name}</b>
                  <div className="tiny muted">{p.partyId ? s.parties[p.partyId]?.short : 'Sans étiquette'}</div>
                </div>
              </div>
              <div style={{ marginTop: 8 }}>
                <Stat label="Compétence" v={p.stats.competence} />
                <Stat label="Loyauté" v={p.stats.loyaute} range={knownRange(p.stats.loyaute, k)} />
                <Stat label="Ambition" v={p.stats.ambition} color="var(--orange)" range={knownRange(p.stats.ambition, k)} />
                <Stat label="Imprévisibilité" v={p.stats.imprevisibilite} color="var(--blue)" range={knownRange(p.stats.imprevisibilite, k)} />
                <Stat label="Influence" v={p.stats.reseau} color="var(--blue)" />
              </div>
              <p className="tiny" style={{ margin: '6px 0 8px', color: 'var(--gold2)' }}>{reliability(p, k)}</p>
              <div className="row">
                <button className="btn sm" disabled={pl.creneaux < 1} onClick={async () => useGame.getState().notify((await dispatch({ t: 'act', act: 'sonder', target: p.id })).text)}>Sonder (1 ⏱)</button>
                <button className="btn sm right" onClick={() => setPick(m.portfolio)}>Remplacer</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <select className="input" style={{ maxWidth: 260 }} defaultValue="" onChange={(e) => e.target.value && setPick(e.target.value)}>
          <option value="" disabled>Ajouter / changer un ministère…</option>
          {portfolios.map((pf) => <option key={pf} value={pf}>{pf}</option>)}
        </select>
      </div>
      {pick && (
        <div className="overlay" style={{ background: 'rgba(4,7,14,.88)' }} onClick={() => setPick(null)}>
          <div className="card" style={{ width: 'min(640px, 94vw)', maxHeight: '80vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginBottom: 10 }}>Nommer : {pick}</h2>
            <input className="input" placeholder="Rechercher…" value={q} onChange={(e) => setQ(e.target.value)} />
            {pool.map((p) => (
              <div key={p.id} className="li click" onClick={async () => { const r = await dispatch({ t: 'appoint', portfolio: pick, polId: p.id }); useGame.getState().notify(r.text); setPick(null); }}>
                <PolPortrait s={s} p={p} size={34} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <b className="small">{p.name}</b>
                  <div className="tiny muted ellipsis">{p.partyId ? s.parties[p.partyId]?.short : 'SE'} · {p.role}</div>
                </div>
                {maj.has(p.partyId ?? '') ? <span className="chip green">ton camp</span> : <span className="chip">ouverture</span>}
                <span className="chip">compétence {p.stats.competence}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

function Laws() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const setUI = useUI((x) => x.set);
  const lastVote = useUI((x) => x.lastVote);
  const { s, pl, pol, country } = ctx;
  const g = s.govs[country.id]!;
  const fr = country.id === '250';
  const [busy, setBusy] = useState(false);
  const adopted = new Set(g.laws.filter((l) => l.status === 'adoptee').map((l) => l.id));
  const propose = async (id: string, use493 = false) => {
    setBusy(true);
    const r = await dispatch({ t: 'law', lawId: id, use493 });
    setBusy(false);
    if (r.data?.an?.seats) setUI({ lastVote: { votes: r.data.an.seats, key: Date.now(), text: r.text, title: LAWS.find((l) => l.id === id)!.name } });
    else useGame.getState().notify(r.text);
  };
  const groups = [
    { t: 'Réformes', list: LAWS.filter((l) => !l.authoritarian && !['independance_justice', 'liberte_presse'].includes(l.id)) },
    { t: 'Renforcer la démocratie', list: LAWS.filter((l) => ['independance_justice', 'liberte_presse', 'proportionnelle', 'referendum_ric'].includes(l.id)) },
    { t: 'Mesures d\'exception (glissement autoritaire)', list: LAWS.filter((l) => l.authoritarian) },
  ];
  return (
    <>
      {lastVote && (
        <div className="card hl" style={{ marginBottom: 14 }}>
          <h3>Dernier vote : {lastVote.title}</h3>
          <div className="hemi-wrap" style={{ height: 300 }}>
            <Suspense fallback={null}>
              <Hemicycle groups={country.chambers[0].groups} votes={lastVote.votes} revealKey={lastVote.key} />
            </Suspense>
          </div>
          <p className="pre" style={{ marginTop: 10 }}>{lastVote.text}</p>
        </div>
      )}
      {groups.map((grp) => (
        <div key={grp.t} className="card" style={{ marginBottom: 14 }}>
          <h3>{grp.t}</h3>
          {grp.list.map((l) => {
            const done = adopted.has(l.id);
            const d = dist(pol.ideo, l.ideo);
            return (
              <div key={l.id} className="li">
                <span className="dot" style={{ background: leanColor(lean(l.ideo)) }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b className="small">{l.name}</b> {l.constitutional && <span className="chip">constitutionnelle</span>}
                  <div className="tiny muted">{l.desc} · ministère : {l.portfolio}{d > 0.35 ? ' · ⚠️ loin de tes idées' : ''}</div>
                </div>
                {!done && <Estimate lawId={l.id} />}
                {done && l.id !== 'loi_finances' ? (
                  <span className="chip green">adoptée</span>
                ) : (
                  <div className="row" style={{ gap: 6 }}>
                    <button className="btn sm" disabled={busy || pl.creneaux < 1} onClick={() => propose(l.id)}>Vote (1 ⏱)</button>
                    {fr && !l.constitutional && <button className="btn sm danger" disabled={busy || pl.creneaux < 1 || !can493(s, g, l.id)} title={can493(s, g, l.id) ? 'Adopter sans vote, au risque d\'une motion de censure' : 'Déjà utilisé sur un autre texte pendant cette session'} onClick={() => propose(l.id, true)}>49.3</button>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </>
  );
}

function PleinsPouvoirs() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const g = ctx.s.govs[ctx.country.id]!;
  return (
    <div>
      <b>{g.usedArt16 ? '⚠️ Tu gouvernes avec les pleins pouvoirs' : 'Pleins pouvoirs'}</b>
      <p className="tiny muted" style={{ margin: '4px 0 8px' }}>{g.usedArt16 ? 'Tes lois passent par décret. Le Conseil constitutionnel peut encore te censurer, sauf si tu as mis la justice au pas.' : 'Gouverner par décret, sans le Parlement (article 16). Démocratie −14, tension sociale +20.'}</p>
      <button className={'btn sm ' + (g.usedArt16 ? '' : 'danger')} disabled={ctx.pl.creneaux < 1} onClick={async () => useGame.getState().notify((await dispatch({ t: 'act', act: 'pleins_pouvoirs' })).text)}>{g.usedArt16 ? 'Rendre la main au Parlement' : 'Activer les pleins pouvoirs (1 ⏱)'}</button>
    </div>
  );
}

/** Conséquences estimées (T-22) : le vote probable avant de lancer la loi. */
function Estimate({ lawId }: { lawId: string }) {
  const ctx = useMe()!;
  const { s, country } = ctx;
  const g = s.govs[country.id];
  const law = LAWS.find((l) => l.id === lawId);
  if (!g || !law || !country.chambers[0]) return null;
  const v = voteChamber(s, country, country.chambers[0], law, g);
  const ok = v.pour > v.contre;
  return <span className={'chip ' + (ok ? 'green' : 'red')} title="Estimation avant le vote : ça peut bouger">≈ {v.pour} pour / {v.contre} contre</span>;
}

const BUDGET_LINES: [keyof Budget, string][] = [
  ['impots', 'Pression fiscale'],
  ['social', 'Social et retraites'],
  ['education', 'Éducation'],
  ['sante', 'Santé'],
  ['defense', 'Défense'],
  ['securite', 'Police et justice'],
  ['ecologie', 'Transition écologique'],
];

function BudgetView() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, country } = ctx;
  const g = s.govs[country.id]!;
  const [b, setB] = useState<Budget>({ ...g.budget });
  const spend = b.social + b.education + b.sante + b.defense + b.securite + b.ecologie;
  const deficitFx = -b.impots * 0.18 + spend * 0.09;
  return (
    <div className="grid g2">
      <div className="card">
        <h3>Arbitrages budgétaires</h3>
        {BUDGET_LINES.map(([k, label]) => (
          <div key={k} style={{ marginBottom: 10 }}>
            <div className="row small"><span>{label}</span><b className="right num">{b[k] > 0 ? '+' : ''}{b[k]}</b></div>
            <input type="range" min={-5} max={5} value={b[k]} onChange={(e) => setB({ ...b, [k]: +e.target.value })} />
          </div>
        ))}
        <button className="btn primary" onClick={async () => useGame.getState().notify((await dispatch({ t: 'budget', budget: b })).text)}>Valider le budget</button>
      </div>
      <div className="card">
        <h3>Effets attendus (par an)</h3>
        <p>Déficit : <b className={deficitFx > 0 ? 'bad' : 'good'}>{deficitFx > 0 ? '+' : ''}{deficitFx.toFixed(1)} pt de PIB</b></p>
        <p>Croissance : <b>{(-b.impots * 0.04 + spend * 0.012) >= 0 ? '+' : ''}{(-b.impots * 0.04 + spend * 0.012).toFixed(2)} pt</b></p>
        <p>Popularité : <b>{(-b.impots * 0.06 + (b.social + b.sante + b.education) * 0.025) >= 0 ? '+' : ''}{(-b.impots * 0.06 + (b.social + b.sante + b.education) * 0.025).toFixed(2)} pt / mois</b></p>
        <div className="sep" />
        <p className="small muted">Situation actuelle : déficit {country.deficit.toFixed(1)} %, dette {Math.round(country.debt)} % du PIB. Au-delà de 120 % de dette, les agences de notation s'énervent.</p>
      </div>
    </div>
  );
}

function Regime() {
  const ctx = useMe()!;
  const { s, country } = ctx;
  const g = s.govs[country.id]!;
  const demo = democracyLabel(country.democracy);
  const marks = [
    { v: 0, t: 'Dictature' },
    { v: 25, t: 'Autoritaire' },
    { v: 45, t: 'Hybride' },
    { v: 65, t: 'Imparfaite' },
    { v: 85, t: 'Libérale' },
  ];
  return (
    <div className="grid g2">
      <div className="card">
        <h3>Où en est ton régime ?</h3>
        <div style={{ position: 'relative', height: 50, margin: '20px 0 10px' }}>
          <div style={{ position: 'absolute', inset: '18px 0', borderRadius: 8, background: 'linear-gradient(90deg, #ef4444, #f97316, #f59e0b, #84cc16, #22c55e)' }} />
          <div style={{ position: 'absolute', left: `calc(${country.democracy}% - 9px)`, top: 8, width: 18, height: 34, borderRadius: 6, background: '#fff', boxShadow: '0 0 12px rgba(255,255,255,.6)', transition: 'left .6s' }} />
        </div>
        <div className="row tiny muted" style={{ justifyContent: 'space-between' }}>{marks.map((m) => <span key={m.v}>{m.t}</span>)}</div>
        <h2 style={{ color: demo.c, marginTop: 16 }}>{demo.t} ({Math.round(country.democracy)}/100)</h2>
        <p className="small muted" style={{ marginTop: 8 }}>Tu es arrivé·e au pouvoir par les urnes. Ensuite, tu fais ce que tu veux. Chaque mesure d'exception fait glisser le curseur.</p>
        <div className="sep" />
        <PleinsPouvoirs />
      </div>
      <div className="card">
        <h3>Ce que ça change</h3>
        <p className="small">🟢 <b>Plus démocratique :</b> meilleures relations internationales, investissements, stabilité à long terme. Mais le Parlement, la justice et les médias te résistent.</p>
        <p className="small" style={{ marginTop: 8 }}>🔴 <b>Plus autoritaire :</b> lois votées plus facilement, médias dociles, élections « arrangeables » ou reportables. Mais : manifestations, sanctions de l'UE, isolement… et risque de coup d'État si l'armée lâche.</p>
        <div className="sep" />
        <Stat label="Stabilité" v={country.stability} />
        {g.mods && <Stat label="Tension sociale" v={g.mods.tension} color="var(--orange)" />}
        <p className="tiny muted" style={{ marginTop: 8 }}>Les mesures d'exception sont dans l'onglet Lois.</p>
      </div>
    </div>
  );
}
