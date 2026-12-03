import { useGame, useMe } from '../../store';
import { blockers } from '../../engine/sim';
import { candidacyOf, fmtDay, isHeadOfState, latestPoll, pollOf } from '../../engine/core';
import { ideoLabel } from '../../engine/ideology';
import { PolPortrait, Signed, Stat, LineChart, democracyLabel, money, shortName, visible, Fold, FoldAll, Safe } from '../components';

// ta tête en 3D, animée, comme sur l'écran Personnage
const Avatar3D = lazy(() => import('../three/Avatar3D'));
import { useUI } from '../uiState';
import { expectedParrainages } from '../../engine/politics';
import { indicators } from '../../engine/v2';
import { explain } from '../../engine/v3';
import { THEME_BY_ID } from '../../data/themes';
import { useState, lazy, Suspense } from 'react';
import { BACKGROUNDS, TRAITS } from '../../data/backgrounds';
import { upcoming } from '../../engine/rythme';
import { heirsOf } from '../../engine/roles';
import { ROLES, ROLE_BY_ID } from '../../engine/roles2';
import { LAW_BY_ID } from '../../data/laws';
import type { RoleId } from '../../engine/types';
import { prices } from '../../engine/vie';
import { useGame as useGameStore } from '../../store';
import { TransitionCard } from '../Elysee';
import { isPresidentElu } from '../../engine/elysee';

export default function Dashboard() {
  const ctx = useMe()!;
  const setTab = useGame((x) => x.setTab);
  const setUI = useUI((x) => x.set);
  const { s, pl, pol, country, party } = ctx;
  const chef = isHeadOfState(s, pl);
  const block = blockers(s, pl);
  const fr = country.id === '250';
  const P = s.fr.pres;
  const cand = candidacyOf(s, pol.id);
  const lp = latestPoll(s);
  const top = lp ? Object.entries(lp.scores).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([id]) => id) : [];
  const t1 = s.polls.filter((p) => p.kind === 'T1');
  const series = top.map((id) => {
    const c = P.candidates.find((k) => k.polId === id);
    return { id, name: shortName(s.pols[id].name), color: id === pol.id ? '#f0d27a' : visible((c && s.parties[c.partyId]?.color) || '#888'), pts: t1.filter((p) => p.scores[id] !== undefined).slice(-40).map((p) => [p.day, p.scores[id]] as [number, number]) };
  });
  const days: [number, number] = [t1.length ? t1[Math.max(0, t1.length - 40)].day : 0, Math.max(1, s.day)];
  const g = s.govs[country.id];
  const demo = democracyLabel(country.democracy);
  return (
    <div className="fadein">
      <div className="row" style={{ marginBottom: 18, gap: 16 }}>
        <div style={{ width: 118, flex: 'none' }}>
          <Safe fallback={<PolPortrait s={s} p={pol} size={76} />}>
            <Suspense fallback={<PolPortrait s={s} p={pol} size={76} />}>
              <Avatar3D a={pol.avatar} color={party?.color ?? '#d4af37'} height={118} close />
            </Suspense>
          </Safe>
        </div>
        <div>
          <h1 style={{ fontSize: 28 }}>{pol.name}</h1>
          {/* qui tu es, sans rien de politique (ta fonction, ton parti et tes idées sont dans « Mon histoire ») */}
          <WhoAmI />
        </div>
        <div className="right hide-md"><FoldAll /></div>
      </div>

      {isPresidentElu(s, pl) && <TransitionCard />}
      {pl.gameOver && <GameOverCard />}
      {pl.role === 'journaliste' && pl.journalist && <JournalistCard />}
      {pl.roleState && pl.role !== 'politique' && pl.role !== 'journaliste' && <RoleCard />}
      {block.length > 0 && (
        <div className="card hl" style={{ marginBottom: 14 }}>
          <h3>⚠️ Ça ne peut pas attendre</h3>
          {block.slice(0, 5).map((m) => (
            <div key={m.id} className="li click" onClick={() => { setUI({ selMsg: m.id }); setTab(m.kind === 'debate' ? 'debat' : 'inbox'); }}>
              <b className="ellipsis">{m.subject}</b>
              <span className="right muted small">{m.from}</span>
            </div>
          ))}
        </div>
      )}

      <div className="grid g3">
        <Fold id="dash_image" title="Ton image">
          <Stat label="Notoriété" v={pol.notoriete} />
          <Signed label="Bonne opinion" v={pol.sympathie} />
          <Stat label="Crédibilité" v={pol.credibilite} />
          {party && <Stat label="Cohésion parti" v={party.cohesion} />}
        </Fold>
        {chef ? (
          <Fold id="dash_pays" title={country.name}>
            <Stat label="Popularité" v={country.approval} suffix=" %" />
            <div className="stat"><span className="muted">Croissance</span><span /><b className={country.growth >= 1 ? 'good' : 'bad'}>{country.growth.toFixed(1)}%</b></div>
            <div className="stat"><span className="muted">Chômage</span><span /><b>{country.unemployment.toFixed(1)}%</b></div>
            <div className="stat"><span className="muted">Inflation</span><span /><b>{country.inflation.toFixed(1)}%</b></div>
            <div className="stat"><span className="muted">Déficit</span><span /><b className={country.deficit > 3 ? 'bad' : 'good'}>{country.deficit.toFixed(1)}%</b></div>
            {g?.mods && <Stat label="Tension sociale" v={g.mods.tension} color={g.mods.tension > 60 ? 'var(--red)' : 'var(--orange)'} />}
            <div className="stat"><span className="muted">Régime</span><span /><b style={{ color: demo.c, fontSize: 11 }}>{demo.t}</b></div>
          </Fold>
        ) : fr && !isPresidentElu(s, pl) ? (
          <Fold id="dash_pres" title="Présidentielle 2027">
            <p className="small">1er tour : <b>{fmtDay(s, P.round1, true)}</b> {s.day < P.round1 && <span className="chip gold">J-{P.round1 - s.day}</span>}</p>
            <p className="small" style={{ marginTop: 6 }}>Parrainages : du {fmtDay(s, P.parrOpen)} au {fmtDay(s, P.parrClose)}</p>
            <div className="sep" />
            {cand ? (
              <>
                <p>Intentions de vote : <b className="gold" style={{ fontSize: 22 }}>{pollOf(s, pol.id)} %</b></p>
                <p className="small muted" style={{ marginTop: 6 }}>{P.phase === 'precampagne' ? `Promesses de parrainages : ${cand.promesses}. Estimation à la clôture : ~${Math.round(expectedParrainages(s, cand))}.` : `Parrainages validés : ${cand.parrainages} / 500`}</p>
              </>
            ) : (
              <>
                <p className="muted small">{(pl.role ?? 'politique') !== 'politique' ? 'Dans ton métier, tu ne te présentes pas : tu regardes la course… et tu peux la faire bouger.' : 'Tu n\'es pas (encore) candidat·e.'}</p>
                {s.day < P.parrClose && (pl.role ?? 'politique') === 'politique' && <button className="btn sm primary" style={{ marginTop: 8 }} onClick={() => setTab('campagne')}>Se déclarer candidat·e</button>}
              </>
            )}
          </Fold>
        ) : (
          <Fold id="dash_pays2" title={country.name}>
            <p className="small">{country.leaderTitle} : <b>{country.leader}</b></p>
            {country.nextElection && <p className="small" style={{ marginTop: 6 }}>Prochaines élections : <b>{country.nextElection.split('-').reverse().join('/')}</b></p>}
            <p className="small muted" style={{ marginTop: 6 }}>{country.notes}</p>
          </Fold>
        )}
        {(pl.role ?? 'politique') === 'politique' && <Fold id="dash_obj" title="Objectifs secrets">
          {pl.objectives.map((o) => (
            <div key={o.id} className="li small">
              <span>{o.done ? '✅' : '☐'}</span>
              <span className={o.done ? 'muted' : ''}>{o.label}</span>
            </div>
          ))}
          <p className="tiny dim" style={{ marginTop: 8 }}>Score : {pl.score} pts{party ? ` · ${party.members.toLocaleString('fr-FR')} adhérents · ${money(party.treasury)}` : ''}</p>
        </Fold>}
      </div>

      {pl.pp && s.day - pl.pp.day <= 6 && (
        <div className="card hl" style={{ marginTop: 14 }}>
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>Ta petite phrase tourne en boucle</div>
          <h2 style={{ fontSize: 22, margin: '6px 0' }}>« {pl.pp.quote} »</h2>
          <p className="small muted">{pl.pp.good ? 'Elle est reprise partout : ta notoriété grimpe et tes soutiens la partagent.' : 'Elle passe mal : les chaînes info la repassent en boucle, et ce n\'est pas à ton avantage.'} Encore {6 - (s.day - pl.pp.day)} jour(s).</p>
        </div>
      )}
      <IndicatorsCard />
      <div className="grid g3" style={{ marginTop: 14 }}>
        <Countdown />
        <PricesMini />
        <WhyCard />
        {fr && <TopicsCard />}
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        {fr && series.length > 0 && (
          <Fold id="dash_sond" title="Sondages — 1er tour" style={{ gridColumn: chef ? undefined : '1 / -1' }} right={<button className="btn sm ghost" onClick={() => setTab('sondages')}>Détails →</button>}>
            <LineChart series={series} days={days} fmtX={(d) => fmtDay(s, d).split(' ').slice(0, 2).join(' ')} height={220} />
          </Fold>
        )}
        <Fold id="dash_une" title="À la une" right={<button className="btn sm ghost" onClick={() => setTab('actu')}>Tout voir →</button>}>
          {s.news.filter((n) => n.countryId === country.id).slice(0, 8).map((n) => (
            <div key={n.id} className="newsitem">
              <span className="src">{n.media ?? 'AFP'}</span>
              <span className="small" style={{ color: n.tone === 'neg' ? '#fca5a5' : n.tone === 'pos' ? '#bbf7d0' : undefined }}>{n.title}</span>
            </div>
          ))}
        </Fold>
        <Fold id="dash_monde" title="Dans le monde" defaultOpen={false}>
          {s.news.filter((n) => n.countryId !== country.id).slice(0, 7).map((n) => (
            <div key={n.id} className="newsitem">
              <span className="src">{s.countries[n.countryId]?.name.slice(0, 14) ?? ''}</span>
              <span className="small">{n.title}</span>
            </div>
          ))}
        </Fold>
      </div>
    </div>
  );
}

/** Ta fonction, sans le nom du parti : « Président·e de FN » → « Président·e de ton parti ». */
export function roleSansParti(role: string, party?: { name: string; short: string } | null) {
  if (!party) return role;
  const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const names = [party.name, party.short].filter(Boolean).sort((a, b) => b.length - a.length).map(esc).join('|');
  // des mots entiers seulement, en respectant les majuscules (le sigle « RE » ne doit pas toucher « Secrétaire »)
  const word = `(?<![\\p{L}\\p{N}])(?:${names})(?![\\p{L}\\p{N}])`;
  return role
    .replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:[Dd]u|[Dd]e la|[Dd]e l'|[Dd]es|[Dd]e|[Dd]')\\s*${word}`, 'gu'), 'de ton parti')
    .replace(new RegExp(word, 'gu'), 'ton parti');
}

/** Qui tu es : ta fonction (sans le nom du parti), âge, métier d'avant, traits, pays, jour de la partie. */
function WhoAmI() {
  const { s, pl, pol, country, party } = useMe()!;
  const chef = isHeadOfState(s, pl);
  const bg = BACKGROUNDS.find((b) => b.id === pol.background);
  const traits = pol.traits.map((t) => TRAITS.find((x) => x.id === t)?.name).filter(Boolean);
  return (
    <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
      <span className="chip gold">{chef && country.leaderId === pol.id ? country.leaderTitle : roleSansParti(pol.role, party)}</span>
      <span className="chip">🎂 {pol.age} ans</span>
      {bg && <span className="chip">💼 {bg.name}</span>}
      {traits.map((t) => <span key={t} className="chip">✨ {t}</span>)}
      <span className="chip">📍 {country.name}</span>
      <span className="chip">📅 Jour {s.day + 1} de ta partie</span>
    </div>
  );
}

export function Gauge({ label, v, suffix = '', good = 'high', hint }: { label: string; v: number; suffix?: string; good?: 'high' | 'low' | 'mid'; hint?: string }) {
  const color = good === 'mid' ? 'var(--gold2)' : (good === 'high' ? v >= 55 : v <= 40) ? 'var(--green)' : (good === 'high' ? v < 35 : v > 60) ? 'var(--red)' : 'var(--gold2)';
  return (
    <div title={hint} style={{ padding: '8px 10px', background: 'var(--bg2)', borderRadius: 8, border: '1px solid var(--line)' }}>
      <div className="tiny muted" style={{ textTransform: 'uppercase', letterSpacing: '.05em' }}>{label}</div>
      <b className="num" style={{ fontSize: 20, color }}>{v}{suffix}</b>
    </div>
  );
}

function IndicatorsCard() {
  const ctx = useMe()!;
  const { s, pl, country } = ctx;
  const ind = indicators(s, pl);
  const chef = isHeadOfState(s, pl);
  return (
    <Fold id="dash_ind" title="Tes indicateurs" style={{ marginTop: 14 }} right={<div className="row wrap" style={{ gap: 6 }}>{ind.marque.map((w) => <span key={w} className="chip gold">« {w} »</span>)}</div>}>
      <div className="grid g4" style={{ gap: 8 }}>
        <Gauge label="Stature présidentielle" v={ind.stature} hint="Est-ce qu'on t'imagine à la tête de l'État. Compte au 2nd tour et en débat." />
        <Gauge label="Taux de rejet" v={ind.rejet} suffix=" %" good="low" hint="« Je ne voterai jamais pour lui/elle ». Bloque les reports au 2nd tour." />
        <Gauge label="Dynamique" v={ind.dynamique} good="mid" hint="L'élan du moment, de −50 à +50." />
        <Gauge label="Enthousiasme de ta base" v={ind.enthousiasme} hint="Tes électeurs ont-ils envie d'aller voter pour toi ?" />
        <Gauge label="Certitude du vote" v={ind.certitude} suffix=" %" hint="Part de tes électeurs sûrs de leur choix." />
        <Gauge label="Abstention prévue" v={ind.abstention} suffix=" %" good="low" />
        <Gauge label="Militants actifs" v={ind.militants} good="mid" hint="Les adhérents qui se bougent vraiment." />
        <Gauge label="Confiance du parti" v={ind.confiance} hint="Sous 25 : fronde ou motion de défiance." />
        {(chef || country.id === '250') && <Gauge label="Prix de l'essence" v={ind.essence} suffix=" €/L" good="mid" />}
        {(chef || country.id === '250') && <Gauge label="Pouvoir d'achat ressenti" v={ind.pouvoirAchat} good="mid" hint="Ce que les gens ressentent, de −100 à +100." />}
        {chef && <Gauge label="État de grâce" v={ind.grace} suffix=" j" good="mid" hint="Les lois passent plus facilement au début du mandat." />}
        {chef && <Gauge label="Solidité de la majorité" v={ind.solidite} />}
        {chef && ind.promesses.total > 0 && <Gauge label="Promesses tenues" v={Math.round((ind.promesses.done / ind.promesses.total) * 100)} suffix=" %" />}
      </div>
    </Fold>
  );
}

/** T-02 · « Pourquoi ? » : ton conseiller t'explique ce qui a fait bouger tes chiffres. */
function WhyCard() {
  const ctx = useMe()!;
  const [open, setOpen] = useState(false);
  const lines = open ? explain(ctx.s, ctx.pl) : [];
  return (
    <div className="card">
      <div className="row"><h3 style={{ margin: 0 }}>Pourquoi ça bouge ?</h3><button className="btn sm right" onClick={() => setOpen(!open)}>{open ? 'Fermer' : 'Demander à mon conseiller'}</button></div>
      {!open && <p className="small muted" style={{ marginTop: 8 }}>Ton conseiller ou ta conseillère te dit, chiffres à l'appui, ce qui a fait monter ou baisser tes scores cette semaine.</p>}
      {open && <div style={{ marginTop: 8 }}>{lines.map((l, i) => <p key={i} className={'small' + (l.startsWith('•') ? '' : ' muted')} style={{ marginTop: 4 }}>{l}</p>)}</div>}
    </div>
  );
}

/** B-11 · les sujets qui comptent pour les Français en ce moment. */
function TopicsCard() {
  const { s } = useMe()!;
  const t = s.fr.topics ?? {};
  const top = Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, 6);
  return (
    <Fold id="dash_topics" title="Ce qui préoccupe les Français">
      {top.map(([k, v]) => (
        <Stat key={k} label={THEME_BY_ID[k]?.name ?? k} v={Math.round(v)} color="var(--gold2)" />
      ))}
      <p className="tiny dim" style={{ marginTop: 6 }}>Ça bouge avec l'actualité. Parler des sujets du moment rapporte plus ; les journalistes et les débats y reviennent sans cesse.</p>
    </Fold>
  );
}

/** 2E-13 · le compte à rebours des prochaines échéances. */
function Countdown() {
  const { s, pl } = useMe()!;
  const list = upcoming(s, pl);
  return (
    <Fold id="dash_echeances" title="Les prochaines échéances">
      {list.map((x, i) => <div key={i} className="li small"><span style={{ flex: 1 }}>{x.label}</span><span className="tiny muted">{fmtDay(s, x.day)}</span><span className="chip gold">J-{x.day - s.day}</span></div>)}
    </Fold>
  );
}
/** 2L-01 · les prix du quotidien, en résumé. */
function PricesMini() {
  const { s } = useMe()!;
  const setTab = useGameStore((x) => x.setTab);
  return (
    <Fold id="dash_prix" title="Les prix du quotidien" defaultOpen={false} right={<button className="btn sm ghost" onClick={() => setTab('francais')}>Les Français →</button>}>
      {prices(s).slice(0, 4).map((x) => <div key={x.id} className="stat"><span className="muted">{x.name}</span><span /><b className="num">{x.v.toFixed(x.v < 10 ? 2 : 0).replace('.', ',')} €</b></div>)}
    </Fold>
  );
}
/** 2K-13 / 2B-15 · après la chute : continuer avec ton dauphin, ou changer de vie. */
function GameOverCard() {
  const { s, pl } = useMe()!;
  const dispatch = useGameStore((x) => x.dispatch);
  const heirs = heirsOf(s, pl);
  return (
    <div className="card hl" style={{ marginBottom: 14, borderColor: 'var(--red)' }}>
      <h3>Ta carrière s'arrête ici : {pl.gameOver!.reason}</h3>
      <p className="small muted">Mais la partie peut continuer. Comme un nouvel entraîneur reprend le club : choisis ton héritier ou ton héritière politique, ou change de vie.</p>
      <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
        {heirs.map((h) => <button key={h.id} className="btn sm primary" onClick={async () => useGameStore.getState().notify((await dispatch({ t: 'dauphin', polId: h.id })).text)}>Continuer avec {h.name}</button>)}
        <button className="btn sm" onClick={async () => useGameStore.getState().notify((await dispatch({ t: 'dauphin', polId: 'enfant' })).text)}>Ton fils ou ta fille se lance</button>
        <button className="btn sm" onClick={async () => useGameStore.getState().notify((await dispatch({ t: 'reconversion', media: 'monde' })).text)}>Devenir journaliste politique</button>
        <select className="input" style={{ maxWidth: 260 }} defaultValue="" onChange={async (e) => e.target.value && useGameStore.getState().notify((await dispatch({ t: 'reconversion', media: 'monde', role: e.target.value as RoleId })).text)}>
          <option value="" disabled>Ou changer de métier…</option>
          {ROLES.map((r) => <option key={r.id} value={r.id}>{r.emoji} {r.name}</option>)}
        </select>
        <button className="btn sm" onClick={async () => useGameStore.getState().notify((await dispatch({ t: 'redemption' })).text)}>Tenter la rédemption</button>
      </div>
      <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
        <span className="small muted">Écrire tes mémoires :</span>
        {([['comptes', 'Régler tes comptes'], ['secrets', 'Révéler des secrets'], ['digne', 'Rester digne']] as const).map(([k, l]) => <button key={k} className="btn sm ghost" disabled={!!pl.flags.memoires} onClick={async () => useGameStore.getState().notify((await dispatch({ t: 'memoires', choice: k })).text)}>{l}</button>)}
      </div>
    </div>
  );
}
/** 2B-01 · le tableau de bord du journaliste. */
function JournalistCard() {
  const { s, pl } = useMe()!;
  const j = pl.journalist!;
  const leads = Object.entries(j.leads).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return (
    <div className="grid g2" style={{ marginBottom: 14 }}>
      <div className="card hl">
        <h3>Ta rédaction : {s.medias[j.media]?.name ?? 'indépendant·e'}</h3>
        <Stat label="Audience" v={Math.round(j.audience)} />
        <Stat label="Confiance du public" v={Math.round(j.trust)} color="var(--green)" />
        <p className="small" style={{ marginTop: 6 }}>Scoops : <b>{j.scoops}</b>{j.prize ? ` · 🏆 ${j.prize} grand prix` : ''} · Score : <b>{pl.score}</b></p>
        <p className="tiny muted">Grand prix du journalisme le 15 décembre : il faut plus de 65 de confiance et au moins 3 scoops.</p>
      </div>
      <div className="card">
        <h3>Tes enquêtes en cours</h3>
        {!leads.length && <p className="small muted">Aucune piste. Va dans l'Agenda : « Enquêter » sur une personnalité.</p>}
        {leads.map(([id, v]) => <div key={id} style={{ marginBottom: 6 }}><div className="row small"><b>{s.pols[id]?.name}</b><span className="right num">{Math.round(v)}/100</span></div><div className="bar"><i style={{ width: v + '%', background: v >= 60 ? 'var(--green)' : 'var(--gold)' }} /></div></div>)}
        <p className="tiny dim">À partir de 60, avec une vraie piste, ton scoop tient. En dessous : risque de procès en diffamation.</p>
      </div>
    </div>
  );
}

/** 2B-03 à 2B-14 · le tableau de bord des autres métiers. */
function RoleCard() {
  const { s, pl } = useMe()!;
  const st = pl.roleState!;
  const def = ROLE_BY_ID[st.id];
  if (!def) return null;
  const UNIT: Record<string, string> = { budget: ' M€', honoraires: ' M€', finances: ' M€', adherents: ' 000', membres: ' 000', acquis: '', mises: '', crises: '', victoires: '', directives: '', poll: ' %' };
  const BAD = new Set(['risque', 'pression']);
  const cases = Object.entries(st.cases ?? {}).sort((a, b) => b[1] - a[1]);
  const cand = st.id === 'directeur' ? s.pols[st.target ?? ''] : undefined;
  return (
    <div className="grid g2" style={{ marginBottom: 14 }}>
      <div className="card hl">
        <h3>{def.emoji} {def.name}{st.label && st.id !== 'conseiller_ombre' && st.id !== 'juge' && st.id !== 'commission' ? ` · ${st.label}` : ''}</h3>
        {def.kpis.map((k) => (k.k in UNIT ? (
          <p key={k.k} className="small" style={{ marginBottom: 4 }}>{k.name} : <b className="num">{(Math.round((st.k[k.k] ?? 0) * 10) / 10).toLocaleString('fr-FR')}{UNIT[k.k]}</b></p>
        ) : (
          <Stat key={k.k} label={k.name} v={Math.round(st.k[k.k] ?? 0)} color={BAD.has(k.k) ? ((st.k[k.k] ?? 0) > 60 ? 'var(--red)' : 'var(--orange)') : undefined} />
        )))}
        <p className="small" style={{ marginTop: 6 }}>Score : <b>{pl.score}</b> · en poste depuis {Math.max(0, s.day - st.since)} jours</p>
      </div>
      <div className="card">
        <h3>Où tu en es</h3>
        <p className="small muted" style={{ marginBottom: 8 }}>{def.desc}</p>
        {cand && <p className="small">Ton candidat : <b>{cand.name}</b>. Plus il te fait confiance, plus il suit tes conseils.</p>}
        {st.id === 'conseiller_ombre' && (st.clients?.length ? st.clients.map((id) => <p key={id} className="small">• {s.pols[id]?.name} <span className="muted">({s.parties[s.pols[id]?.partyId ?? '']?.short ?? 'SE'})</span></p>) : <p className="small muted">Pas encore de client. Agenda : « Signer un nouveau client ».</p>)}
        {st.id === 'juge' && (cases.length ? cases.map(([id, v]) => <div key={id} style={{ marginBottom: 6 }}><div className="row small"><b>{s.pols[id]?.name}</b><span className="right num">{Math.round(v)}/100</span></div><div className="bar"><i style={{ width: v + '%', background: v >= 70 ? 'var(--green)' : 'var(--gold)' }} /></div></div>) : <p className="small muted">Aucun dossier ouvert.</p>)}
        {st.id === 'juge' && <p className="tiny dim">À partir de 70, une mise en examen tient. En dessous, la défense démolit ton dossier. Tout est fictif.</p>}
        {st.id === 'lobbyiste' && <p className="small">{st.push ? <>Tu pousses : <b>{LAW_BY_ID[st.push]?.name}</b>. </> : null}{st.block ? <>Tu bloques : <b>{LAW_BY_ID[st.block]?.name}</b>.</> : null}{!st.push && !st.block && <span className="muted">Aucune loi en cours. Agenda : « Pousser une loi » ou « Bloquer une loi ».</span>}</p>}
        {st.id === 'syndicaliste' && (pl.flags.unite ?? 0) > s.day && <p className="small good">Front syndical uni encore {pl.flags.unite - s.day} jours.</p>}
        {st.id === 'mouvement' && <p className="small">Pour devenir un parti : organisation <b>{Math.round(st.k.organisation ?? 0)}/60</b>, membres <b>{Math.round(st.k.membres ?? 0)}/30 000</b>. Attention : si l'élan tombe à zéro, le mouvement s'éteint.</p>}
        {st.id === 'prefet' && <p className="small">Si la confiance de Paris tombe sous 15, tu es muté·e ailleurs.</p>}
        {st.id === 'commission' && <p className="small">Si le Parlement européen ne te soutient plus (moins de 25), une motion de censure te menace.</p>}
        {st.id === 'elu_local' && <p className="small">Un budget dans le rouge fait vite chuter la satisfaction des habitants.</p>}
        {st.id === 'patron_presse' && <p className="small">Si tes finances tombent à zéro, ton média est à vendre.</p>}
      </div>
    </div>
  );
}
