// D-01 / D-02 · Ton équipe : recruter, garder, virer. Plus tes mandats locaux (C-10).
import { useGame, useMe } from '../../store';
import { STAFF_ROLES, staffMarket } from '../../engine/v3';
import { DEPTS } from '../../data/departements';
import { Stat } from '../components';
import type { StaffMember } from '../../engine/types';

const roleName = (id: string) => STAFF_ROLES.find((r) => r.id === id)?.name ?? id;

function StaffCard({ m, action }: { m: StaffMember; action: React.ReactNode }) {
  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="row"><b>{m.name}</b><span className="chip right">{m.salary} k€/mois</span></div>
      <div className="tiny gold" style={{ margin: '2px 0 8px' }}>{roleName(m.role)}</div>
      <Stat label="Talent" v={m.talent} />
      <Stat label="Loyauté" v={m.loyalty} color={m.loyalty < 45 ? 'var(--red)' : undefined} />
      <Stat label="Discrétion" v={m.discretion} color={m.discretion < 40 ? 'var(--orange)' : undefined} />
      <Stat label="Carnet d'adresses" v={m.network} />
      <div style={{ marginTop: 8 }}>{action}</div>
    </div>
  );
}

export default function Team() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, pol } = ctx;
  const team = pl.staffV3 ?? [];
  const market = staffMarket(s, pl);
  const missing = STAFF_ROLES.filter((r) => !team.some((m) => m.role === r.id));
  const cost = team.reduce((a, m) => a + m.salary, 0);
  const act = async (a: { hire?: string; fire?: string }) => useGame.getState().notify((await dispatch({ t: 'staff', ...a })).text);
  const home = DEPTS.find((d) => d.code === pl.home);
  const local = pol.mandates.filter((m) => m.includes(':') || m === 'depute');
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>Ton équipe</h1>
          <div className="sub">Masse salariale : {cost} k€ par mois, payée par ton parti</div>
        </div>
      </div>
      {!pl.staffV3 && <p className="muted" style={{ marginBottom: 12 }}>Ton équipe se met en place lundi prochain.</p>}
      <div className="grid g3" style={{ marginBottom: 14 }}>
        {team.map((m) => (
          <StaffCard key={m.id} m={m} action={<button className="btn sm ghost" onClick={() => act({ fire: m.role })}>Se séparer de {m.name.split(' ')[0]}</button>} />
        ))}
      </div>
      {missing.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h3>Postes vacants</h3>
          {missing.map((r) => (
            <div key={r.id} className="li small"><b style={{ width: 230 }}>{r.name}</b><span className="muted">{r.effect}</span></div>
          ))}
        </div>
      )}
      <div className="card" style={{ marginBottom: 14 }}>
        <h3>Le marché des conseillers cette semaine</h3>
        <p className="tiny muted" style={{ marginBottom: 10 }}>De nouveaux profils arrivent chaque lundi. Recruter quelqu'un à un poste déjà occupé remplace la personne en place. Attention : un ancien collaborateur peu loyal peut parler à la presse.</p>
        <div className="grid g3">
          {market.map((m) => (
            <StaffCard key={m.id} m={m} action={<button className="btn sm primary" onClick={() => act({ hire: m.id })}>Recruter ({roleName(m.role).split(' ')[0]})</button>} />
          ))}
        </div>
      </div>
      <div className="grid g2">
        <div className="card">
          <h3>À quoi servent-ils ?</h3>
          {STAFF_ROLES.map((r) => <p key={r.id} className="small" style={{ marginBottom: 6 }}><b>{r.name} :</b> <span className="muted">{r.effect}</span></p>)}
        </div>
        <div className="card">
          <h3>Ton ancrage local</h3>
          <p className="small">Ta terre d'élection : <b>{home ? `${home.name} (${home.code})` : 'pas encore choisie'}</b></p>
          {pl.ally && <p className="small" style={{ marginTop: 6 }}>Accord de désistement aux législatives avec <b>{s.parties[pl.ally]?.name}</b>.</p>}
          <div className="sep" />
          <b className="small">Tes mandats</b>
          {local.length ? local.map((m) => <p key={m} className="small" style={{ marginTop: 4 }}>• {m === 'depute' ? 'Député·e' : m.replace(':', ' — ').replace('maire', 'Maire').replace('conseiller_departemental', 'Conseiller·e départemental·e').replace('conseiller_regional', 'Conseiller·e régional·e')}</p>) : <p className="small muted" style={{ marginTop: 4 }}>Aucun mandat local. Les élections partielles arrivent de temps en temps dans ta boîte de réception.</p>}
          <p className="tiny dim" style={{ marginTop: 8 }}>Un mandat local te donne du réseau, des élus qui parrainent et une base. Mais pas de cumul : on ne peut pas être député·e et maire.</p>
          {local.some((m) => m.startsWith('maire:')) && (
            <>
              <div className="sep" />
              <b className="small">Ta ville qui change</b>
              {[['tram', '🚋 Le tramway', 400], ['ecole', '🏫 La nouvelle école', 300], ['police', '👮 La police municipale renforcée', 60], ['accueil', '🏠 Le centre d\'accueil', 120]].map(([k, l, dur]) => {
                const d0 = pl.flags['ville_' + k];
                if (d0 === undefined) return null;
                const done = s.day - d0 >= (dur as number);
                return <p key={k as string} className="small" style={{ marginTop: 4 }}>{l} : {done ? <b className="good">réalisé</b> : <span className="muted">en travaux ({Math.round(((s.day - d0) / (dur as number)) * 100)} %)</span>}</p>;
              })}
              <p className="tiny muted">Population de ta ville : {(42000 + Object.keys(pl.flags).filter((k) => k.startsWith('ville_')).length * 1300 + Math.round(s.day * 1.2)).toLocaleString('fr-FR')} habitants.</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
