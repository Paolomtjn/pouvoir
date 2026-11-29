// 2C-01 / 2C-02 / 2C-18 les groupes d'intérêt, 2G les mouvements sociaux.
import { useGame, useMe } from '../../store';
import { LOBBIES, lobbyRel, concertation } from '../../engine/societe';
import { LAW_BY_ID } from '../../data/laws';
import { Bar, Stat } from '../components';

const KIND: Record<string, string> = { syndicat: 'Syndicat', patronat: 'Patronat', agricole: 'Monde agricole', profession: 'Profession', association: 'Association', industrie: 'Industrie' };

export default function Groupes() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const { s, pl, country } = ctx;
  const g = s.govs[country.id];
  const adopted = new Set(g?.laws.filter((l) => l.status === 'adoptee').map((l) => l.id) ?? []);
  const conc = concertation(s, pl);
  const consult = async (id: string) => useGame.getState().notify((await dispatch({ t: 'act', act: 'consulter', target: id })).text);
  return (
    <div className="fadein">
      <div className="page-title"><div><h1>Groupes d'intérêt et la rue</h1><div className="sub">Syndicats, patronat, agriculteurs, professions, lobbies, associations : ils ont de l'argent, des militants et de la mémoire.</div></div></div>
      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h3>Contourner ou écouter ?</h3>
          <Stat label="Ta relation moyenne avec les corps intermédiaires" v={Math.round(conc + 50)} />
          <p className="small muted" style={{ marginTop: 6 }}>{conc < -10 ? 'Tu gouvernes sans eux : ça va plus vite, mais quand la rue explose, personne ne t\'aide à la calmer.' : conc > 15 ? 'Tu les écoutes : en cas de crise, ils t\'aident à calmer le jeu.' : 'Des relations correctes, sans plus.'}</p>
        </div>
        <div className="card">
          <h3>La rue</h3>
          {!(s.movements ?? []).length && <p className="small muted">Aucun mouvement social d'ampleur en ce moment.</p>}
          {(s.movements ?? []).map((m) => (
            <div key={m.id} style={{ marginBottom: 8 }}>
              <div className="row small"><b>{m.name}</b><span className="right num">{Math.round(m.strength)}/100</span></div>
              <Bar v={m.strength} color={m.strength > 60 ? 'var(--red)' : 'var(--orange)'} />
            </div>
          ))}
          {(s.movements ?? []).filter((m) => m.strength >= 50).length >= 2 && <p className="small bad">⚠️ Risque de convergence des luttes.</p>}
        </div>
      </div>
      <div className="grid g3">
        {LOBBIES.map((l) => {
          const r = lobbyRel(s, pl, l.id);
          return (
            <div key={l.id} className="card">
              <div className="row"><b>{l.name}</b><span className="chip right">{KIND[l.kind] ?? l.kind}</span></div>
              <div className="row small" style={{ margin: '8px 0 4px' }}><span>Relation avec toi</span><b className={'right num ' + (r > 20 ? 'good' : r < -20 ? 'bad' : '')}>{Math.round(r)}</b></div>
              <Bar v={r + 100} max={200} color={r > 20 ? 'var(--green)' : r < -20 ? 'var(--red)' : 'var(--gold)'} />
              <div className="grid g3 tiny muted" style={{ marginTop: 8, gap: 4 }}><span>Puissance {l.power}</span><span>Argent {l.money}</span><span>Rue {l.street}</span></div>
              <div className="sep" />
              <b className="tiny">Leurs revendications</b>
              {l.demands.map((d, i) => {
                const law = d.type !== 'tax' ? LAW_BY_ID[d.ref] : null;
                const ok = law && ((d.type === 'law' && adopted.has(d.ref)) || (d.type === 'against' && !adopted.has(d.ref)));
                const ko = law && d.type === 'against' && adopted.has(d.ref);
                return <p key={i} className="tiny" style={{ marginTop: 3 }}>{ok ? '✅' : ko ? '❌' : '•'} {d.text}</p>;
              })}
              {l.rival && <p className="tiny dim" style={{ marginTop: 4 }}>En guerre avec : {LOBBIES.find((x) => x.id === l.rival)?.name}. Impossible de plaire aux deux.</p>}
              <button className="btn sm" style={{ marginTop: 8 }} disabled={pl.creneaux < 1} onClick={() => consult(l.id)}>Les recevoir (1 ⏱)</button>
            </div>
          );
        })}
      </div>
      <p className="tiny dim" style={{ marginTop: 10 }}>Les organisations existent, mais tous les événements qui les mettent en scène sont fictifs. Chaque rendez-vous est noté dans un registre public : trop de rencontres avec le même secteur et la presse parle d'influence.</p>
    </div>
  );
}
