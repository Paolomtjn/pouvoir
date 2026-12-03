import { useState, lazy, Suspense } from 'react';
import { useGame, useMe } from '../../store';
import { LAWS, lawWithParam, DEALS } from '../../data/laws';
import { PORTFOLIOS } from '../../data/france';
import { PolPortrait, Stat, Tabs, democracyLabel, knownRange, leanColor, reliability } from '../components';
import { lean } from '../../engine/media';
import { majorityParties, campSeats, voteChamber, can493, dealBonus, TAX_BASE, TAX_LINES, taxEffects, NICHES, nichesEffects } from '../../engine/politics';
import { cohabPM } from '../../engine/core';
import type { Taxes } from '../../engine/types';
import foyersJson from '../../data/json/foyers.json';
import { BUDGET_PORTFOLIO, debtCharge } from '../../engine/parlement';
import { SEGMENTS } from '../../data/france';
import { indicators } from '../../engine/v2';
import { dist } from '../../engine/ideology';
import type { Budget } from '../../engine/types';
import { useUI } from '../uiState';
import { elyseeAppointCost } from '../../engine/elysee';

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
      {(() => {
        const pm = cohabPM(s, country.id);
        if (!pm) return null;
        const mePM = pm.id === ctx.pl.id;
        return (
          <div className="card hl" style={{ marginBottom: 12 }}>
            <b>🤝 Cohabitation</b>
            <p className="small muted" style={{ marginTop: 4 }}>{mePM ? `Tu es Premier ministre face à un président de l'autre camp (${s.pols[country.leaderId!]?.name}). Tu gouvernes : lois, budget, ministres. Les Armées et les Affaires étrangères restent son domaine réservé.` : `${s.pols[pm.polId].name} (l'autre joueur) est ton Premier ministre. Il/elle gouverne au quotidien. Il te reste le domaine réservé (Armées, Affaires étrangères), le référendum et la dissolution.`}</p>
          </div>
        );
      })()}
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
                <button className="btn sm right" onClick={() => setPick(m.portfolio)}>Remplacer{elyseeAppointCost(s, pl, m.portfolio) ? ` (−${elyseeAppointCost(s, pl, m.portfolio)} capital)` : ''}</button>
              </div>
            </div>
          );
        })}
      </div>
      <Puzzle team={team} />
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
  const [prep, setPrep] = useState<string | null>(null);
  const adopted = new Set(g.laws.filter((l) => l.status === 'adoptee').map((l) => l.id));
  const propose = async (id: string, use493 = false, param?: number, deals?: Record<string, string>) => {
    setBusy(true);
    const r = await dispatch({ t: 'law', lawId: id, use493, param, deals });
    setBusy(false);
    setPrep(null);
    if (r.data?.an?.seats) setUI({ lastVote: { votes: r.data.an.seats, key: Date.now(), text: r.text, title: lawWithParam(LAWS.find((l) => l.id === id)!, param).name } });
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
          {/adopt|passe sans vote|décret/i.test(lastVote.text) && <SignaturePad title={lastVote.title} />}
        </div>
      )}
      {prep && <LawPrep lawId={prep} busy={busy} onClose={() => setPrep(null)} onVote={(use493, param, deals) => propose(prep, use493, param, deals)} />}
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
                    <button className="btn sm primary" disabled={busy || pl.creneaux < 1} onClick={() => setPrep(l.id)}>{l.param ? 'Régler et négocier' : 'Préparer le vote'}</button>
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

/** L-01 + L-15 · régler la loi, puis négocier les voix groupe par groupe. */
function LawPrep({ lawId, busy, onClose, onVote }: { lawId: string; busy: boolean; onClose: () => void; onVote: (use493: boolean, param?: number, deals?: Record<string, string>) => void }) {
  const ctx = useMe()!;
  const { s, pl, country } = ctx;
  const g = s.govs[country.id]!;
  const base = LAWS.find((l) => l.id === lawId)!;
  const [param, setParam] = useState<number | undefined>(base.param?.def);
  const [deals, setDeals] = useState<Record<string, string>>({});
  const law = lawWithParam(base, param);
  const ch = country.chambers[0];
  const maj = majorityParties(s, g);
  const gb = ch ? dealBonus(s, pl, ch, deals) : {};
  const v = ch ? voteChamber(s, country, ch, law, g, 0, gb) : null;
  const fr = country.id === '250';
  const fx = law.fx;
  const f = (x?: number, suf = '') => (x === undefined ? null : `${x > 0 ? '+' : ''}${x.toFixed(2).replace('.', ',')}${suf}`);
  return (
    <div className="overlay" style={{ background: 'rgba(4,7,14,.9)' }} onClick={onClose}>
      <div className="card" style={{ width: 'min(760px, 96vw)', maxHeight: '88vh', overflowY: 'auto' }} onClick={(e) => e.stopPropagation()}>
        <h2 style={{ marginBottom: 4 }}>{law.name}</h2>
        <p className="small muted">{base.desc}</p>
        {base.param && (
          <div style={{ margin: '14px 0' }}>
            <div className="row small"><span>{base.param.label}</span><b className="right num gold">{String(param).replace('.', ',')}{base.param.unit}</b></div>
            <input type="range" min={base.param.min} max={base.param.max} step={base.param.step} value={param} onChange={(e) => setParam(+e.target.value)} />
            <p className="tiny muted">Plus tu vas loin, plus les effets sont forts, et plus la loi est clivante au Parlement.</p>
          </div>
        )}
        <div className="row wrap small" style={{ gap: 6, margin: '8px 0' }}>
          {f(fx.growth, ' pt de croissance') && <span className="chip">{f(fx.growth, ' pt de croissance')}</span>}
          {f(fx.unemployment, ' pt de chômage') && <span className="chip">{f(fx.unemployment, ' pt de chômage')}</span>}
          {f(fx.deficit, ' pt de déficit') && <span className="chip">{f(fx.deficit, ' pt de déficit')}</span>}
          {f(fx.tension, ' tension sociale') && <span className="chip">{f(fx.tension, ' tension sociale')}</span>}
        </div>
        {(fx.growth || fx.unemployment) && <p className="tiny dim">Les effets sur la croissance et l'emploi n'arrivent qu'en partie tout de suite : le reste se fait sentir 1 à 3 ans plus tard.</p>}
        {fx.seg && (
          <>
            <div className="sep" />
            <h3>Qui gagne, qui perd ?</h3>
            {SEGMENTS.map((sg) => {
              const val = (fx.seg as any)[sg.id] ?? 0;
              return (
                <div key={sg.id} className="row small" style={{ gap: 8, marginBottom: 3 }}>
                  <span style={{ width: 190 }} className="ellipsis">{sg.name}</span>
                  <div style={{ flex: 1, display: 'flex', alignItems: 'center' }}>
                    <div style={{ width: '50%', display: 'flex', justifyContent: 'flex-end' }}>{val < 0 && <div style={{ width: `${Math.min(100, -val * 6)}%`, height: 10, background: 'var(--red)', borderRadius: '4px 0 0 4px' }} />}</div>
                    <div style={{ width: 2, height: 14, background: 'var(--line2)' }} />
                    <div style={{ width: '50%' }}>{val > 0 && <div style={{ width: `${Math.min(100, val * 6)}%`, height: 10, background: 'var(--green)', borderRadius: '0 4px 4px 0' }} />}</div>
                  </div>
                  <b className={'num ' + (val > 0 ? 'good' : val < 0 ? 'bad' : 'muted')} style={{ width: 40, textAlign: 'right' }}>{val > 0 ? '+' : ''}{val}</b>
                </div>
              );
            })}
          </>
        )}
        {ch && v && base.param && (() => {
          // L-02 / 2A-34 : les groupes réclament de bouger le curseur pour donner leur accord
          const opp = ch.groups.filter((gr) => gr.seats > 15 && gr.id !== 'vac' && v.byGroup[gr.id] !== 'pour').slice(0, 3);
          if (!opp.length) return null;
          const P = base.param!;
          const toward = (frac: number) => Math.round((param! + (P.neutral - param!) * frac) / P.step) * P.step;
          return (
            <>
              <div className="sep" />
              <h3>Les amendements des groupes</h3>
              {opp.map((gr, i) => {
                const val = Math.min(P.max, Math.max(P.min, toward(0.25 + i * 0.15)));
                if (val === param) return null;
                return (
                  <div key={gr.id} className="li small">
                    <span className="dot" style={{ background: gr.color }} />
                    <span style={{ flex: 1 }}><b>{gr.short}</b> votera plus volontiers si tu passes à <b>{String(val).replace('.', ',')}{P.unit}</b>.</span>
                    <button className="btn sm" onClick={() => { setParam(val); setDeals({ ...deals, [gr.id]: 'amendement' }); }}>Accepter l'amendement</button>
                  </div>
                );
              })}
            </>
          );
        })()}
        {ch && v && (
          <>
            <div className="sep" />
            <h3>Négocier les voix</h3>
            <p className="tiny muted" style={{ marginBottom: 8 }}>Pour chaque groupe, tu peux proposer un marché. Ça aide à faire passer la loi, mais chaque marché a un prix.</p>
            {ch.groups.filter((gr) => gr.seats > 0 && gr.id !== 'vac').map((gr) => {
              const pos = v.byGroup[gr.id];
              const mine = gr.partyIds.some((p) => maj.has(p));
              return (
                <div key={gr.id} className="li small">
                  <span className="dot" style={{ background: gr.color }} />
                  <b style={{ width: 70 }}>{gr.short}</b>
                  <span className="muted" style={{ width: 60 }}>{gr.seats} sièges</span>
                  <span className={'chip ' + (pos === 'pour' ? 'green' : pos === 'contre' ? 'red' : '')} style={{ width: 70, justifyContent: 'center' }}>{pos ?? '—'}</span>
                  <select value={deals[gr.id] ?? ''} onChange={(e) => setDeals({ ...deals, [gr.id]: e.target.value })} style={{ flex: 1, minWidth: 0 }}>
                    <option value="">{mine ? 'Pas de marché (ton camp)' : 'Pas de marché'}</option>
                    {DEALS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
                  </select>
                </div>
              );
            })}
            {Object.values(deals).some(Boolean) && (
              <div className="tiny muted" style={{ marginTop: 6 }}>
                {[...new Set(Object.values(deals).filter(Boolean))].map((id) => <div key={id}>• {DEALS.find((d) => d.id === id)?.cost}</div>)}
              </div>
            )}
            <p style={{ marginTop: 10 }}>Estimation : <b className={v.pour > v.contre ? 'good' : 'bad'}>{v.pour} pour / {v.contre} contre / {v.abst} abstentions</b> <span className="tiny dim">(ça peut bouger le jour du vote)</span></p>
          </>
        )}
        <div className="row" style={{ gap: 8, marginTop: 14 }}>
          <button className="btn primary" disabled={busy || pl.creneaux < 1} onClick={() => onVote(false, base.param ? param : undefined, clean(deals))}>Soumettre au vote (1 ⏱)</button>
          {fr && !base.constitutional && <button className="btn danger" disabled={busy || pl.creneaux < 1 || !can493(s, g, lawId)} title="Adopter sans vote, au risque d'une motion de censure" onClick={() => onVote(true, base.param ? param : undefined, clean(deals))}>49.3</button>}
          <button className="btn ghost right" onClick={onClose}>Annuler</button>
        </div>
      </div>
    </div>
  );
}
const clean = (d: Record<string, string>) => {
  const o = Object.fromEntries(Object.entries(d).filter(([, v]) => v));
  return Object.keys(o).length ? o : undefined;
};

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

const BUDGET_LINES: [Exclude<keyof Budget, 'taxes' | 'niches' | 'fraude' | 'livretA'>, string][] = [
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
  const [t, setT] = useState<Taxes>({ ...(g.budget.taxes ?? TAX_BASE) });
  const spend = b.social + b.education + b.sante + b.defense + b.securite + b.ecologie;
  const tx0 = taxEffects(t);
  const ni = nichesEffects(b);
  const tx = { ...tx0, recettes: tx0.recettes - ni.deficit, deficit: tx0.deficit + ni.deficit, growth: tx0.growth + ni.growth, approval: tx0.approval + ni.approval };
  const deficitFx = -b.impots * 0.18 + spend * 0.09 + tx.deficit;
  const growthFx = -b.impots * 0.04 + spend * 0.012 + tx.growth;
  const approvalFx = -b.impots * 0.06 + (b.social + b.sante + b.education) * 0.025 + tx.approval;
  const sg = (v: number, d = 1) => (v >= 0 ? '+' : '') + v.toFixed(d).replace('.', ',');
  const fr = country.id === '250';
  return (
    <div className="grid g2">
      <div className="card">
        <h3>Dépenses</h3>
        {BUDGET_LINES.map(([k, label]) => (
          <div key={k} style={{ marginBottom: 10 }}>
            <div className="row small"><span>{label}{BUDGET_PORTFOLIO[k] && g.ministers.find((m) => m.portfolio === BUDGET_PORTFOLIO[k]) ? <span className="tiny muted"> · {s.pols[g.ministers.find((m) => m.portfolio === BUDGET_PORTFOLIO[k])!.polId]?.name}{b[k] <= -3 ? ' 😠' : ''}</span> : null}</span><b className="right num">{b[k] > 0 ? '+' : ''}{b[k]}</b></div>
            <input type="range" min={-5} max={5} value={b[k]} onChange={(e) => setB({ ...b, [k]: +e.target.value })} />
          </div>
        ))}
      </div>
      <div className="card">
        <h3>{fr ? 'Les impôts, un par un' : 'Les impôts'}</h3>
        {TAX_LINES.map((l) => (
          <div key={l.k} style={{ marginBottom: 10 }} title={l.help}>
            <div className="row small"><span>{l.name}</span><b className={'right num ' + (t[l.k] > TAX_BASE[l.k] ? 'bad' : t[l.k] < TAX_BASE[l.k] ? 'good' : '')}>{l.k === 'ir' || l.k === 'fonciere' || l.k === 'succession' ? sg(t[l.k], 0) : String(t[l.k]).replace('.', ',')}{l.unit}</b></div>
            <input type="range" min={l.min} max={l.max} step={l.step} value={t[l.k]} onChange={(e) => setT({ ...t, [l.k]: +e.target.value })} />
            <div className="tiny dim">{l.help}</div>
          </div>
        ))}
        <button className="btn sm ghost" onClick={() => setT({ ...TAX_BASE })}>Revenir aux taux actuels</button>
        <div className="sep" />
        <b className="small">Les niches fiscales</b>
        {NICHES.map((n) => <label key={n.id} className="row small" style={{ gap: 8, cursor: 'pointer', marginTop: 4 }}><input type="checkbox" checked={!!b.niches?.[n.id]} onChange={(e) => setB({ ...b, niches: { ...(b.niches ?? {}), [n.id]: e.target.checked } })} /> Supprimer : {n.name} <span className="tiny muted right">+{n.recettes.toFixed(2).replace('.', ',')} pt de PIB</span></label>)}
        <div className="sep" />
        <div className="row small"><span>Contrôleurs du fisc en plus</span><b className="right num">{b.fraude ?? 0}</b></div>
        <input type="range" min={0} max={3} value={b.fraude ?? 0} onChange={(e) => setB({ ...b, fraude: +e.target.value })} />
        <div className="tiny dim">Ça coûte tout de suite, ça rapporte plus six mois plus tard.</div>
        <div className="row small" style={{ marginTop: 8 }}><span>Taux du Livret A</span><b className="right num">{(b.livretA ?? 2.4).toFixed(1).replace('.', ',')} %</b></div>
        <input type="range" min={0.5} max={5} step={0.1} value={b.livretA ?? 2.4} onChange={(e) => setB({ ...b, livretA: +e.target.value })} />
        <div className="tiny dim">Le monter fait plaisir aux épargnants ; le baisser aide le logement social.</div>
      </div>
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <h3>Effets attendus</h3>
        <div className="grid g4" style={{ gap: 8 }}>
          <div><div className="tiny muted">Recettes en plus</div><b className="num">{sg(tx.recettes, 2)} pt de PIB</b></div>
          <div><div className="tiny muted">Déficit (par an)</div><b className={'num ' + (deficitFx > 0 ? 'bad' : 'good')}>{sg(deficitFx, 2)} pt de PIB</b></div>
          <div><div className="tiny muted">Croissance</div><b className="num">{sg(growthFx, 2)} pt</b></div>
          <div><div className="tiny muted">Popularité</div><b className="num">{sg(approvalFx, 2)} pt / mois</b></div>
        </div>
        <p className="small muted" style={{ marginTop: 10 }}>Situation actuelle : déficit {country.deficit.toFixed(1)} %, dette {Math.round(country.debt)} % du PIB. Au-delà de 120 % de dette, les agences de notation s'énervent. Toucher aux impôts fait aussi bouger ton image : la TVA pèse sur les petits revenus, la CSG sur les retraités, l'IR sur les classes moyennes et aisées.</p>
        <div className="grid g3" style={{ gap: 8, marginTop: 10 }}>
          <div><div className="tiny muted">Taux d'emprunt à 10 ans</div><b className={'num ' + ((s.rates?.[country.id] ?? 3.4) > 4.5 ? 'bad' : '')}>{(s.rates?.[country.id] ?? 3.4).toFixed(2).replace('.', ',')} %</b></div>
          <div><div className="tiny muted">Charge de la dette</div><b className="num">{debtCharge(s, country.id).toFixed(1).replace('.', ',')} pt de PIB</b></div>
          <div><div className="tiny muted">Dette</div><b className="num">{Math.round(country.debt)} % du PIB</b></div>
        </div>
        <p className="tiny dim">Plus la dette et le déficit montent, plus les prêteurs demandent des intérêts. Au-delà de 5 %, la charge de la dette mange tout le budget.</p>
        <button className="btn primary" style={{ marginTop: 10 }} onClick={async () => useGame.getState().notify((await dispatch({ t: 'budget', budget: { ...b, taxes: t } })).text)}>Valider le budget</button>
      </div>
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <h3>Ce que ça change pour les Français types</h3>
        {((foyersJson as any).foyers as any[]).map((f) => {
          const d = { tva: t.tva - TAX_BASE.tva, ir: t.ir - TAX_BASE.ir, is: t.is - TAX_BASE.is, csg: t.csg - TAX_BASE.csg, fonciere: t.fonciere, succession: t.succession };
          const euros = Math.round(f.conso * 12 * 0.55 * (d.tva / 100) + f.ir * (d.ir / 100) + f.revenu * 12 * (d.csg / 100) + f.fonciere * (d.fonciere / 100) + f.succession * (d.succession / 100) + f.is * (d.is / 100) * 0.5);
          return <div key={f.id} className="li small"><b style={{ width: 120 }}>{f.name}</b><span className="muted" style={{ flex: 1 }}>{f.desc}</span><b className={euros > 0 ? 'bad' : euros < 0 ? 'good' : 'muted'}>{euros > 0 ? '+' : ''}{euros.toLocaleString('fr-FR')} € par an</b></div>;
        })}
        <p className="tiny dim">Personnages inventés. Un chiffre positif veut dire qu'ils paieront plus.</p>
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

/** 2F-06 · le remaniement puzzle : parité, alliés, poids lourds, fidèles. */
function Puzzle({ team }: { team: { portfolio: string; polId: string }[] }) {
  const ctx = useMe()!;
  const { s, pl } = ctx;
  const pols = team.map((t) => s.pols[t.polId]).filter(Boolean);
  const women = pols.filter((p) => p.gender === 'F').length;
  const parties = new Set(pols.map((p) => p.partyId));
  const heavy = pols.filter((p) => p.notoriete > 60).length;
  const loyal = pols.filter((p) => (pl.rel?.[p.id] ?? 0) >= 25 || p.partyId === pl.partyId).length;
  const g = s.govs[ctx.country.id]!;
  const maj = majorityParties(s, g);
  const forgotten = [...maj].filter((pid) => !parties.has(pid) && s.parties[pid]);
  const warn: string[] = [];
  if (pols.length && Math.abs(women / pols.length - 0.5) > 0.15) warn.push(`La parité n'est pas respectée (${women} femmes sur ${pols.length}).`);
  for (const pid of forgotten) warn.push(`${s.parties[pid].short}, membre de ta majorité, n'a aucun ministre : ils vont bouder.`);
  if (heavy < 3) warn.push('Peu de poids lourds : le gouvernement manque de visages connus.');
  if (loyal < pols.length / 2) warn.push('Peu de fidèles : gare aux trahisons.');
  return (
    <div className="card" style={{ marginTop: 12 }}>
      <h3>L'équilibre du gouvernement</h3>
      <div className="grid g4" style={{ gap: 8 }}>
        <div><div className="tiny muted">Parité</div><b className="num">{women} F / {pols.length - women} H</b></div>
        <div><div className="tiny muted">Partis représentés</div><b className="num">{parties.size}</b></div>
        <div><div className="tiny muted">Poids lourds</div><b className="num">{heavy}</b></div>
        <div><div className="tiny muted">Fidèles</div><b className="num">{loyal}</b></div>
      </div>
      {warn.map((w, i) => <p key={i} className="small bad" style={{ marginTop: 4 }}>⚠️ {w}</p>)}
      {!warn.length && <p className="small good" style={{ marginTop: 4 }}>Un gouvernement équilibré.</p>}
    </div>
  );
}

/** 2F-10 · signer la loi au doigt ou à l'Apple Pencil, comme une vraie promulgation. */
function SignaturePad({ title }: { title: string }) {
  const [done, setDone] = useState(false);
  const draw = (cv: HTMLCanvasElement | null) => {
    if (!cv || (cv as any)._ready) return;
    (cv as any)._ready = true;
    const ctx2 = cv.getContext('2d')!;
    ctx2.strokeStyle = '#0f172a';
    ctx2.lineWidth = 2.5;
    ctx2.lineCap = 'round';
    let on = false;
    const pos = (e: PointerEvent) => { const r = cv.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * cv.width, ((e.clientY - r.top) / r.height) * cv.height]; };
    cv.onpointerdown = (e) => { on = true; const [x, y] = pos(e); ctx2.beginPath(); ctx2.moveTo(x, y); };
    cv.onpointermove = (e) => { if (!on) return; const [x, y] = pos(e); ctx2.lineTo(x, y); ctx2.stroke(); };
    cv.onpointerup = () => { on = false; setDone(true); };
  };
  return (
    <div style={{ marginTop: 10, background: '#f4f1e8', borderRadius: 8, padding: 10, color: '#111' }}>
      <div className="tiny" style={{ letterSpacing: '.1em', textTransform: 'uppercase' }}>Promulgation — {title}</div>
      <canvas ref={draw} width={520} height={110} style={{ width: '100%', height: 110, touchAction: 'none', borderBottom: '1px solid #999' }} />
      <div className="tiny" style={{ color: '#555' }}>{done ? 'Signé. La loi est promulguée au Journal officiel.' : 'Signe ici avec le doigt, la souris ou l\'Apple Pencil.'}</div>
    </div>
  );
}
