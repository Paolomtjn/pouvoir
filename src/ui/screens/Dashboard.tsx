import { useGame, useMe } from '../../store';
import { blockers } from '../../engine/sim';
import { candidacyOf, fmtDay, isHeadOfState, latestPoll, pollOf } from '../../engine/core';
import { ideoLabel } from '../../engine/ideology';
import { PolPortrait, Signed, Stat, LineChart, democracyLabel, money, shortName, visible } from '../components';
import { useUI } from '../uiState';
import { expectedParrainages } from '../../engine/politics';
import { indicators } from '../../engine/v2';
import { explain } from '../../engine/v3';
import { THEME_BY_ID } from '../../data/themes';
import { useState } from 'react';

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
        <PolPortrait s={s} p={pol} size={76} />
        <div>
          <h1 style={{ fontSize: 28 }}>{pol.name}</h1>
          <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
            <span className="chip gold">{chef ? country.leaderTitle : pol.role}</span>
            {party && <span className="chip"><span className="dot" style={{ background: party.color }} />{party.name}</span>}
            <span className="chip">{ideoLabel(pol.ideo)}</span>
            <span className="chip">{country.name}</span>
          </div>
        </div>
      </div>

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
        <div className="card">
          <h3>Ton image</h3>
          <Stat label="Notoriété" v={pol.notoriete} />
          <Signed label="Bonne opinion" v={pol.sympathie} />
          <Stat label="Crédibilité" v={pol.credibilite} />
          <Stat label="Fatigue" v={pol.fatigue} color={pol.fatigue > 70 ? 'var(--red)' : 'var(--blue)'} />
          {party && <Stat label="Cohésion parti" v={party.cohesion} />}
        </div>
        {chef ? (
          <div className="card">
            <h3>{country.name}</h3>
            <Stat label="Popularité" v={country.approval} suffix=" %" />
            <div className="stat"><span className="muted">Croissance</span><span /><b className={country.growth >= 1 ? 'good' : 'bad'}>{country.growth.toFixed(1)}%</b></div>
            <div className="stat"><span className="muted">Chômage</span><span /><b>{country.unemployment.toFixed(1)}%</b></div>
            <div className="stat"><span className="muted">Inflation</span><span /><b>{country.inflation.toFixed(1)}%</b></div>
            <div className="stat"><span className="muted">Déficit</span><span /><b className={country.deficit > 3 ? 'bad' : 'good'}>{country.deficit.toFixed(1)}%</b></div>
            {g?.mods && <Stat label="Tension sociale" v={g.mods.tension} color={g.mods.tension > 60 ? 'var(--red)' : 'var(--orange)'} />}
            <div className="stat"><span className="muted">Régime</span><span /><b style={{ color: demo.c, fontSize: 11 }}>{demo.t}</b></div>
          </div>
        ) : fr ? (
          <div className="card">
            <h3>Présidentielle 2027</h3>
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
                <p className="muted small">Tu n'es pas (encore) candidat·e.</p>
                {s.day < P.parrClose && <button className="btn sm primary" style={{ marginTop: 8 }} onClick={() => setTab('campagne')}>Se déclarer candidat·e</button>}
              </>
            )}
          </div>
        ) : (
          <div className="card">
            <h3>{country.name}</h3>
            <p className="small">{country.leaderTitle} : <b>{country.leader}</b></p>
            {country.nextElection && <p className="small" style={{ marginTop: 6 }}>Prochaines élections : <b>{country.nextElection.split('-').reverse().join('/')}</b></p>}
            <p className="small muted" style={{ marginTop: 6 }}>{country.notes}</p>
          </div>
        )}
        <div className="card">
          <h3>Objectifs secrets</h3>
          {pl.objectives.map((o) => (
            <div key={o.id} className="li small">
              <span>{o.done ? '✅' : '☐'}</span>
              <span className={o.done ? 'muted' : ''}>{o.label}</span>
            </div>
          ))}
          <p className="tiny dim" style={{ marginTop: 8 }}>Score : {pl.score} pts{party ? ` · ${party.members.toLocaleString('fr-FR')} adhérents · ${money(party.treasury)}` : ''}</p>
        </div>
      </div>

      {pl.pp && s.day - pl.pp.day <= 6 && (
        <div className="card hl" style={{ marginTop: 14 }}>
          <div className="tiny gold" style={{ textTransform: 'uppercase', letterSpacing: '.1em' }}>Ta petite phrase tourne en boucle</div>
          <h2 style={{ fontSize: 22, margin: '6px 0' }}>« {pl.pp.quote} »</h2>
          <p className="small muted">{pl.pp.good ? 'Elle est reprise partout : ta notoriété grimpe et tes soutiens la partagent.' : 'Elle passe mal : les chaînes info la repassent en boucle, et ce n\'est pas à ton avantage.'} Encore {6 - (s.day - pl.pp.day)} jour(s).</p>
        </div>
      )}
      <IndicatorsCard />
      <div className="grid g2" style={{ marginTop: 14 }}>
        <WhyCard />
        {fr && <TopicsCard />}
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        {fr && series.length > 0 && (
          <div className="card" style={{ gridColumn: chef ? undefined : '1 / -1' }}>
            <div className="row"><h3 style={{ margin: 0 }}>Sondages — 1er tour</h3><button className="btn sm ghost right" onClick={() => setTab('sondages')}>Détails →</button></div>
            <LineChart series={series} days={days} fmtX={(d) => fmtDay(s, d).split(' ').slice(0, 2).join(' ')} height={220} />
          </div>
        )}
        <div className="card">
          <div className="row"><h3 style={{ margin: 0 }}>À la une</h3><button className="btn sm ghost right" onClick={() => setTab('actu')}>Tout voir →</button></div>
          {s.news.filter((n) => n.countryId === country.id).slice(0, 8).map((n) => (
            <div key={n.id} className="newsitem">
              <span className="src">{n.media ?? 'AFP'}</span>
              <span className="small" style={{ color: n.tone === 'neg' ? '#fca5a5' : n.tone === 'pos' ? '#bbf7d0' : undefined }}>{n.title}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <div className="row"><h3 style={{ margin: 0 }}>Dans le monde</h3></div>
          {s.news.filter((n) => n.countryId !== country.id).slice(0, 7).map((n) => (
            <div key={n.id} className="newsitem">
              <span className="src">{s.countries[n.countryId]?.name.slice(0, 14) ?? ''}</span>
              <span className="small">{n.title}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Gauge({ label, v, suffix = '', good = 'high', hint }: { label: string; v: number; suffix?: string; good?: 'high' | 'low' | 'mid'; hint?: string }) {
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
    <div className="card" style={{ marginTop: 14 }}>
      <div className="row" style={{ marginBottom: 10 }}>
        <h3 style={{ margin: 0 }}>Tes indicateurs</h3>
        <div className="row wrap right" style={{ gap: 6 }}>{ind.marque.map((w) => <span key={w} className="chip gold">« {w} »</span>)}</div>
      </div>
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
    </div>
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
    <div className="card">
      <h3>Ce qui préoccupe les Français</h3>
      {top.map(([k, v]) => (
        <Stat key={k} label={THEME_BY_ID[k]?.name ?? k} v={Math.round(v)} color="var(--gold2)" />
      ))}
      <p className="tiny dim" style={{ marginTop: 6 }}>Ça bouge avec l'actualité. Parler des sujets du moment rapporte plus ; les journalistes et les débats y reviennent sans cesse.</p>
    </div>
  );
}
