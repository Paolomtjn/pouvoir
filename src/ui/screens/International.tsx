// Les alliés à l'étranger : parlementer avec des personnalités étrangères, nouer des alliances, financer sa campagne.
import { useState } from 'react';
import { useGame, useMe } from '../../store';
import { FAMILLES, INTER_REGLES, INTER_LEGAL, INTER_OFFRES, interContacts, familleDe, familleDuParti, affinite, affLabel, imageEnFrance, interOf } from '../../engine/international';
import { PolPortrait, Fold, money } from '../components';
import { fmtDay } from '../../engine/core';

export default function International() {
  const { s, pl, pol, party } = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const notify = useGame((x) => x.notify);
  const [open, setOpen] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const st = interOf(pl);
  const fam = familleDuParti(s, pol.partyId);
  const contacts = interContacts(s);
  const mine = contacts.filter((p) => fam && familleDe(p) === fam);
  const others = contacts.filter((p) => !(fam && familleDe(p) === fam));
  const act = async (a: any) => {
    const r = await dispatch({ t: 'inter', ...a });
    setLast(r.text);
    if (!r.ok) notify(r.text);
  };
  const card = (p: any) => {
    const aff = affinite(s, pl, p);
    const img = imageEnFrance(p);
    const f = familleDe(p);
    const today = st.last[p.id] === s.day;
    const isOpen = open === p.id;
    return (
      <div key={p.id} className={'card' + (isOpen ? ' hl' : '')}>
        <div className="row" style={{ gap: 10 }}>
          <PolPortrait s={s} p={p} size={46} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <b>{p.name}</b>
            <div className="tiny muted">{s.countries[p.countryId]?.name} · {p.role}</div>
          </div>
          {st.soutiens.includes(p.id) && <span className="chip good">🤝 Te soutient</span>}
        </div>
        <div className="row wrap" style={{ gap: 6, marginTop: 8 }}>
          <span className="chip">{FAMILLES[f]?.nom ?? f}</span>
          <span className={'chip ' + (aff >= 65 ? 'good' : aff >= 45 ? 'gold' : 'bad')}>{affLabel(aff)}</span>
          <span className="chip">{img >= 15 ? '😊 Apprécié·e des Français' : img <= -30 ? '😠 Mal vu·e en France' : '😐 Image partagée en France'}</span>
        </div>
        <button className="btn sm block" style={{ marginTop: 10 }} disabled={today} onClick={() => setOpen(isOpen ? null : p.id)}>{today ? 'Déjà parlé aujourd\'hui : rappelle un autre jour' : isOpen ? 'Fermer' : '🗣️ Parlementer'}</button>
        {isOpen && !today && (
          <div style={{ marginTop: 10 }}>
            <button className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => act({ op: 'soutien', polId: p.id })}><div className="small t">📣 Lui demander un soutien public</div></button>
            <button className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => act({ op: 'visite', polId: p.id })}><div><div className="small t">✈️ Lui rendre visite (photo officielle)</div><div className="tiny muted">Prend ton activité du jour si la visite a lieu</div></div></button>
            <button className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => act({ op: 'conseils', polId: p.id })}><div className="small t">🧠 Lui demander des conseils de campagne</div></button>
            {FAMILLES[f]?.ue && <button className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => act({ op: 'alliance', polId: p.id })}><div><div className="small t">🇪🇺 Faire alliance au Parlement européen</div><div className="tiny muted">Ton parti rejoint sa famille ({FAMILLES[f].nom})</div></div></button>}
            <button className="choice" style={{ minHeight: 0, padding: '8px 12px' }} onClick={() => act({ op: 'argent', polId: p.id })}><div className="small t">💶 Lui demander de l'argent pour ta campagne</div></button>
          </div>
        )}
      </div>
    );
  };
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Alliés à l'étranger</h1>
          <div className="sub">Ta famille politique en Europe, les dirigeants du monde, les alliances… et l'argent.</div>
        </div>
      </div>
      <div className="row wrap" style={{ gap: 6, marginBottom: 12 }}>
        <span className="chip gold">Ta famille européenne : {fam ? FAMILLES[fam]?.nom ?? fam : 'aucune'}</span>
        {party && <span className="chip">Caisse de {party.short} : {money(party.treasury)}</span>}
        {st.loanDue && <span className="chip">Prêt à rembourser le {fmtDay(s, st.loanDue)}</span>}
      </div>
      {last && <div className="card hl fadein" style={{ marginBottom: 14 }}>{last}</div>}

      <Fold id="inter_regles" title="Ce que dit la loi (la vraie)" defaultOpen={false} style={{ marginBottom: 14 }}>
        {INTER_REGLES.map((r, i) => <p key={i} className="small" style={{ marginTop: i ? 6 : 0 }}>• {r}</p>)}
      </Fold>

      {mine.length > 0 && (
        <>
          <h3 style={{ margin: '6px 0 10px' }}>Ta famille politique</h3>
          <div className="grid g2" style={{ marginBottom: 16 }}>{mine.map(card)}</div>
        </>
      )}
      <h3 style={{ margin: '6px 0 10px' }}>Le reste du monde</h3>
      <div className="grid g2" style={{ marginBottom: 16 }}>{others.map(card)}</div>

      <div className="card" style={{ marginBottom: 14 }}>
        <h3>Financer ta campagne, légalement</h3>
        {INTER_LEGAL.map((o) => (
          <button key={o.id} className="choice" disabled={o.id === 'pret_ue' && !!st.loanDue} onClick={() => act({ op: o.id })}>
            <div><div className="t small">{o.label}</div><div className="tiny muted">{o.desc}</div></div>
          </button>
        ))}
      </div>

      {st.money && (
        <div className="card" style={{ borderColor: 'var(--red)' }}>
          <h3>En coulisses 🤫</h3>
          <p className="small muted" style={{ marginBottom: 8 }}>Depuis que tu as parlé d'argent, des « bonnes volontés » te contactent. Tout cela est illégal : l'argent arrive vite, mais un secret reste… et il peut sortir dans la presse, puis finir devant les juges.</p>
          {INTER_OFFRES.map((o) => (
            <button key={o.id} className="choice" disabled={st.used.includes(o.id)} onClick={() => act({ op: 'offre', id: o.id })}>
              <div>
                <div className="tiny muted">{o.de} :</div>
                <div className="small" style={{ fontStyle: 'italic' }}>{o.texte}</div>
                <div className="t small" style={{ marginTop: 4 }}>{st.used.includes(o.id) ? '✓ Accepté · ' : ''}{o.label}</div>
                <div className="tiny" style={{ color: '#fca5a5', marginTop: 2 }}>⚠️ {o.loi}</div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
