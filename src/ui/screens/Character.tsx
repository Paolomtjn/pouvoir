import { lazy, Suspense, useState } from 'react';
import { useGame } from '../../store';
import StyleEditor from '../StyleEditor';
import { indicators } from '../../engine/v2';
import { normAvatar } from '../../engine/style';
import { useMe } from '../../store';
import { AXES, ideoLabel } from '../../engine/ideology';
import { BACKGROUNDS, TRAITS } from '../../data/backgrounds';
import { SEGMENTS } from '../../data/france';
import { fmtDay } from '../../engine/core';
import { Stat, Signed } from '../components';

const Avatar3D = lazy(() => import('../three/Avatar3D'));

export default function Character() {
  const ctx = useMe()!;
  const { s, pl, pol, party } = ctx;
  const bg = BACKGROUNDS.find((b) => b.id === pol.background);
  return (
    <div className="fadein">
      <div className="page-title">
        <div>
          <h1>{pol.name}</h1>
          <div className="sub">{pol.age} ans · {bg?.name ?? pol.background} · {ideoLabel(pol.ideo)}</div>
        </div>
      </div>
      <div className="grid" style={{ gridTemplateColumns: '320px minmax(0,1fr) minmax(0,1fr)', alignItems: 'start' }}>
        <div className="col">
          <Suspense fallback={<div style={{ height: 320 }} />}>
            <Avatar3D a={pol.avatar} color={party?.color ?? '#d4af37'} height={320} />
          </Suspense>
          <Wardrobe />
          <div className="card">
            <h3>Traits</h3>
            {pol.traits.length ? pol.traits.map((t) => {
              const tr = TRAITS.find((x) => x.id === t);
              return <div key={t} className="li small"><b>{tr?.name ?? t}</b><span className="muted">{tr?.desc}</span></div>;
            }) : <p className="muted small">Aucun trait particulier.</p>}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h3>Compétences</h3>
            <Stat label="Charisme" v={pol.stats.charisme} />
            <Stat label="Éloquence" v={pol.stats.eloquence} />
            <Stat label="Compétence" v={pol.stats.competence} />
            <Stat label="Intégrité" v={pol.stats.integrite} />
            <Stat label="Réseau" v={pol.stats.reseau} />
            <Stat label="Ambition" v={pol.stats.ambition} color="var(--orange)" />
            <Stat label="Imprévisibilité" v={pol.stats.imprevisibilite} color="var(--blue)" />
            <p className="tiny dim">Tes compétences progressent avec la pratique : interviews (éloquence), dossiers (compétence), déjeuners (réseau)…</p>
          </div>
          <div className="card">
            <h3>Image</h3>
            <Stat label="Notoriété" v={pol.notoriete} />
            <Signed label="Bonne opinion" v={pol.sympathie} />
            <Stat label="Crédibilité" v={pol.credibilite} />
            <div className="sep" />
            <h3>Par catégorie d'électeurs</h3>
            {SEGMENTS.map((sg) => <Signed key={sg.id} label={sg.name.split(',')[0]} v={(pol.segImage[sg.id] ?? 0) * 1.6} />)}
          </div>
        </div>
        <div className="col">
          <div className="card">
            <h3>Comment on te perçoit</h3>
            {AXES.map((ax) => (
              <div key={ax.key} style={{ margin: '8px 0' }}>
                <div className="row tiny muted"><span>{ax.neg}</span><span className="right">{ax.pos}</span></div>
                <div className="bar" style={{ height: 10, background: 'linear-gradient(90deg,#3b1d2a,#0a1020 50%,#1d2a4b)' }}>
                  <i style={{ position: 'absolute', left: `calc(${(pol.ideo[ax.key] + 100) / 2}% - 4px)`, width: 8, background: 'var(--gold)' }} />
                </div>
              </div>
            ))}
            <p className="tiny dim">Chaque prise de position te déplace un peu. Trop de virages = perte de crédibilité.</p>
          </div>
          <div className="card">
            <h3>Casseroles</h3>
            {pol.skeletons.length ? pol.skeletons.map((k) => (
              <div key={k.id} className="li small">
                <span>{k.exposed ? '🔥' : '🤫'}</span>
                <span className={k.exposed ? '' : 'muted'}>{k.label}</span>
                <span className="right tiny">{'●'.repeat(k.severity)}<span className="dim">{'○'.repeat(Math.max(0, 5 - k.severity))}</span></span>
              </div>
            )) : <p className="muted small">Aucune casserole connue. Pour l'instant.</p>}
            <p className="tiny dim">🤫 = secret (pour l'instant). 🔥 = sorti dans la presse.</p>
          </div>
          <div className="card">
            <h3>Ton parcours</h3>
            <div style={{ maxHeight: 280, overflowY: 'auto' }}>
              {pl.log.slice(0, 40).map((l, i) => (
                <div key={i} className="li tiny"><span className="dim" style={{ minWidth: 80 }}>{fmtDay(s, l.day)}</span><span>{l.text}</span></div>
              ))}
              {!pl.log.length && <p className="muted small">Tout reste à écrire.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Wardrobe() {
  const ctx = useMe()!;
  const dispatch = useGame((x) => x.dispatch);
  const [draft, setDraft] = useState(normAvatar(ctx.pol.avatar, ctx.pol.gender));
  const [open, setOpen] = useState(false);
  const words = indicators(ctx.s, ctx.pl).marque;
  return (
    <div className="card">
      <h3>Image de marque</h3>
      <div className="row wrap" style={{ gap: 6, marginBottom: 10 }}>
        {words.map((w) => <span key={w} className="chip gold">« {w} »</span>)}
      </div>
      <p className="tiny muted" style={{ marginBottom: 10 }}>Les trois mots que les Français associent à toi. Ils viennent de ton style, de tes traits et de ton comportement.</p>
      {!open ? (
        <button className="btn sm block" onClick={() => setOpen(true)}>👔 Ouvrir la garde-robe</button>
      ) : (
        <>
          <StyleEditor value={draft} onChange={setDraft} />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn primary" onClick={async () => { const r = await dispatch({ t: 'style', avatar: draft }); useGame.getState().notify(r.text); setOpen(false); }}>Adopter ce style</button>
            <button className="btn ghost" onClick={() => setOpen(false)}>Annuler</button>
          </div>
          <p className="tiny dim" style={{ marginTop: 6 }}>Changer de look trop souvent (moins de 3 semaines) te fait passer pour une girouette.</p>
        </>
      )}
    </div>
  );
}
