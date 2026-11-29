// De nouveaux rôles : journaliste politique (2B-01), duel candidat contre journaliste (2B-02),
// changer de rôle (2B-15), continuer avec ton dauphin (2K-13), les dauphins des IA (2J-07).
import type { GameState, Player, Choice } from './types';
import type { Ctx, Tpl } from './events';
import { WEIGHT_HOOKS, schedule } from './events';
import { clamp } from './rng';
import { R, addNews, nudge, sendMsg, candidacyOf, logPl } from './core';
import { breakAiSecret } from './equipe2';
import { addRel, grudge, relOf } from './rel';
import { bump, unlock } from './vie';

const ch = (id: string, label: string, tag?: string, cost?: number): Choice => ({ id, label, tag, cost });
const JOURNALIST_TPL = new Set(['j_pression', 'j_source', 'j_diffamation', 'j_prix', 'courrier', 'semaine_terrain']);

// un·e journaliste ne reçoit que les événements de son métier
WEIGHT_HOOKS.push((s, pl, t, w) => ((pl.role ?? 'politique') === 'journaliste' ? (JOURNALIST_TPL.has(t.id) ? w * 3 : 0) : JOURNALIST_TPL.has(t.id) && t.id.startsWith('j_') ? 0 : w));

/** Transforme un joueur en journaliste (à la création, ou en cours de carrière : 2B-15). */
export function makeJournalist(s: GameState, pl: Player, mediaId: string) {
  const me = s.pols[pl.polId];
  const media = s.medias[mediaId] ?? Object.values(s.medias).find((m) => s.countries[pl.countryId].medias.includes(m.id));
  pl.role = 'journaliste';
  pl.journalist = { media: media?.id ?? '', audience: 40, trust: 55, scoops: 0, leads: {} };
  me.role = `Journaliste politique (${media?.name ?? 'indépendant·e'})`;
  for (const c of s.fr.pres.candidates) if (c.polId === me.id) c.status = 'retire';
  sendMsg(s, pl, { kind: 'report', from: 'La rédaction', role: media?.name ?? 'Ta rédaction', subject: 'Bienvenue à la rédaction politique', body: 'Ton métier : enquêter, décrocher des interviews, sortir des scoops. Ton score : l\'audience et la confiance du public. Attention : un scoop mal vérifié, c\'est un procès en diffamation.\n\nTes actions sont dans l\'Agenda : Enquêter, Sortir un scoop, Décrocher une interview, Écrire un édito, Fact-checker.', read: false });
}

export const JOURNALIST_ACTS = ['enqueter', 'scoop', 'interview_pol', 'edito', 'factcheck'];

export function journalistAct(s: GameState, pl: Player, act: string, target?: string): string {
  const j = pl.journalist!;
  const me = s.pols[pl.polId];
  const p = target ? s.pols[target] : undefined;
  switch (act) {
    case 'enqueter': {
      if (!p) return 'Choisis une personnalité.';
      const other = s.players.find((o) => o.polId === p.id);
      let gain = R.int(12, 30) + me.stats.reseau / 10;
      let found = '';
      if (other) {
        // 2B-02 : enquêter sur l'autre joueur
        const sec = (other.secrets ?? []).find((k) => k.stage === 'cache' && !pl.flags['knows_' + k.id]);
        if (sec) {
          const leak = (sec.accomplices.reduce((a, b) => a + (100 - b.loyalty), 0) / Math.max(1, sec.accomplices.length) + sec.level * 8) / 220;
          if (R.chance(leak + gain / 200)) {
            pl.flags['knows_' + sec.id] = 1;
            j.leads[p.id] = 100;
            found = ` 🔎 Tu tiens quelque chose : « ${sec.label} ». Il reste à le sortir.`;
            sendMsg(s, other, { kind: 'info', from: other.staff.dircom, role: 'Directeur·rice de la com', subject: 'Un journaliste pose des questions', body: `${me.name} pose beaucoup de questions autour de toi. Méfiance.`, read: false });
          }
        }
      } else if (s.aiSecrets?.[p.id] && R.chance(0.35 + gain / 150)) {
        s.aiSecrets[p.id].known = [...new Set([...(s.aiSecrets[p.id].known ?? []), pl.id])];
        j.leads[p.id] = 100;
        found = ` 🔎 Une source te parle : « ${s.aiSecrets[p.id].label} ».`;
      } else if (p.skeletons.some((k) => !k.exposed) && R.chance(0.3)) {
        gain += 20;
        found = ' Tu trouves des éléments intéressants sur son passé.';
      }
      j.leads[p.id] = clamp((j.leads[p.id] ?? 0) + gain, 0, 100);
      me.fatigue = clamp(me.fatigue + 6, 0, 100);
      return `Tu enquêtes sur ${p.name}. Avancée du dossier : ${Math.round(j.leads[p.id])}/100.${found}`;
    }
    case 'scoop': {
      if (!p) return 'Choisis une personnalité.';
      const lead = j.leads[p.id] ?? 0;
      const other = s.players.find((o) => o.polId === p.id);
      const known = other ? (other.secrets ?? []).find((k) => k.stage === 'cache' && pl.flags['knows_' + k.id]) : s.aiSecrets?.[p.id]?.known?.includes(pl.id) ? s.aiSecrets[p.id] : null;
      const sk = p.skeletons.find((k) => !k.exposed);
      if (known && lead >= 60) {
        if (other) {
          const sec = known as any;
          sec.stage = 'article';
          schedule(s, other, 'secret_article', 0, { sec: sec.id });
        } else breakAiSecret(s, p.id, s.medias[j.media]?.name ?? 'Ta rédaction');
        j.audience = clamp(j.audience + 15, 0, 100);
        j.trust = clamp(j.trust + 8, 0, 100);
        j.scoops++;
        bump(pl, 'scoops');
        unlock(s, pl, 'scoop');
        delete j.leads[p.id];
        grudge(s, pl, p.id, 30, 'ton scoop');
        return `SCOOP ! Ton enquête sur ${p.name} fait la une de tout le pays. Audience et confiance au plus haut.`;
      }
      if (sk && lead >= 50) {
        sk.exposed = true;
        nudge(p, { symp: -sk.severity * 2, cred: -sk.severity });
        addNews(s, p.countryId, `Révélations sur ${p.name} : ${sk.label.toLowerCase()}`, 'scandale', s.medias[j.media]?.name, 'neg');
        j.audience = clamp(j.audience + 8, 0, 100);
        j.scoops++;
        bump(pl, 'scoops');
        return `Ton article sur ${p.name} fait du bruit.`;
      }
      // un scoop mal vérifié
      j.trust = clamp(j.trust - 15, 0, 100);
      j.audience = clamp(j.audience + 3, 0, 100);
      if (R.chance(0.5)) schedule(s, pl, 'j_diffamation', R.int(5, 15), { id: p.id });
      return `Ton article sur ${p.name} est trop léger. Les autres médias le démontent. ${p.name} parle de diffamation.`;
    }
    case 'interview_pol': {
      if (!p) return 'Choisis une personnalité.';
      const ok = R.chance(clamp(0.3 + relOf(s, pl, p.id) / 150 + j.audience / 250, 0.08, 0.9));
      if (!ok) return `${p.name} refuse ton interview.`;
      j.audience = clamp(j.audience + p.notoriete / 12, 0, 100);
      addRel(s, pl, p.id, 4, 'Une interview');
      addNews(s, p.countryId, `${p.name} se confie à ${me.name} (${s.medias[j.media]?.name ?? 'interview'})`, 'media', s.medias[j.media]?.name);
      return `Interview exclusive de ${p.name} : belle audience.`;
    }
    case 'edito': {
      j.audience = clamp(j.audience + R.int(2, 8), 0, 100);
      j.trust = clamp(j.trust + (R.chance(0.5) ? 2 : -3), 0, 100);
      return 'Ton édito fait réagir.';
    }
    case 'factcheck': {
      if (!p) return 'Choisis une personnalité.';
      const wrong = R.chance(0.5 + (50 - p.stats.competence) / 150);
      j.trust = clamp(j.trust + (wrong ? 5 : 2), 0, 100);
      if (wrong) {
        nudge(p, { cred: -2 });
        addRel(s, pl, p.id, -6, 'Ton fact-checking');
        addNews(s, p.countryId, `Fact-checking : le chiffre de ${p.name} était faux`, 'media', s.medias[j.media]?.name);
        return `Tu prends ${p.name} en flagrant délit de chiffre faux.`;
      }
      return `Les chiffres de ${p.name} étaient justes. Pas de buzz, mais du sérieux.`;
    }
  }
  return '';
}

export function rolesDaily(s: GameState) {
  for (const pl of s.players) {
    if (pl.role !== 'journaliste' || !pl.journalist || pl.gameOver) continue;
    const j = pl.journalist;
    if (s.day % 7 === 1) j.audience = clamp(j.audience - 1.5, 0, 100);
    const d = new Date(Date.UTC(2026, 10, 29 + s.day));
    if (d.getUTCMonth() === 11 && d.getUTCDate() === 15) schedule(s, pl, 'j_prix', 0, {});
    pl.score = Math.round(j.audience + j.trust + j.scoops * 15);
  }
}

/** 2K-13 : continuer avec ton dauphin. */
export function heirsOf(s: GameState, pl: Player) {
  const me = s.pols[pl.polId];
  return Object.values(s.pols)
    .filter((p) => p.alive && !p.playerId && p.id !== me.id && p.countryId === me.countryId && ((me.partyId && p.partyId === me.partyId) || relOf(s, pl, p.id) >= 40))
    .sort((a, b) => b.notoriete + relOf(s, pl, b.id) / 2 - (a.notoriete + relOf(s, pl, a.id) / 2))
    .slice(0, 5);
}
export function passToHeir(s: GameState, pl: Player, heirId: string): string {
  const old = s.pols[pl.polId];
  const h = s.pols[heirId];
  if (!h || h.playerId) return 'Cette personne ne peut pas reprendre le flambeau.';
  old.playerId = undefined;
  old.role = 'Ancien·ne responsable, retiré·e';
  h.playerId = pl.id;
  pl.polId = h.id;
  pl.partyId = h.partyId ?? pl.partyId;
  pl.gameOver = undefined;
  pl.mentorId = old.id;
  pl.rel = { [old.id]: 70 };
  pl.grudges = {};
  pl.secrets = [];
  pl.flags.dauphin = (pl.flags.dauphin ?? 0) + 1;
  pl.score = Math.round(pl.score * 0.8);
  const c = candidacyOf(s, old.id);
  if (c && s.day < s.fr.pres.round1) c.status = 'retire';
  unlock(s, pl, 'dauphin');
  logPl(s, pl, `${h.name} reprend le flambeau de ${old.name}`);
  addNews(s, h.countryId, `${old.name} passe la main : ${h.name} prend la relève`, 'politique', 'Le Monde');
  return `Tu continues la partie avec ${h.name}. ${old.name} devient ton mentor.`;
}

/** 2J-07 : quand un chef de parti IA se retire, son dauphin prend la relève. */
export function aiSuccession(s: GameState, polId: string) {
  for (const party of Object.values(s.parties)) {
    if (party.leaderId !== polId) continue;
    const heir = Object.values(s.pols).filter((p) => p.partyId === party.id && p.alive && p.id !== polId && !p.playerId && !p.role.startsWith('Retiré')).sort((a, b) => b.notoriete - a.notoriete)[0];
    if (heir) {
      party.leaderId = heir.id;
      addNews(s, party.countryId, `${party.short} : ${heir.name} succède à ${s.pols[polId].name} à la tête du parti`, 'politique');
    }
  }
}

export const ROLES_TEMPLATES: Tpl[] = [
  {
    id: 'j_pression', who: 'any', w: 0.8, cd: 90,
    cond: (x) => x.pl.role === 'journaliste' && Object.values(x.pl.journalist?.leads ?? {}).some((v) => v >= 50),
    make: (x) => ({ from: 'La direction', role: x.s.medias[x.pl.journalist!.media]?.name ?? 'Ta rédaction', subject: 'La direction veut enterrer ton enquête', body: 'Le propriétaire du média a reçu un coup de fil. On te demande de « mettre ton enquête de côté pour l\'instant ».', choices: [ch('obeir', 'Obéir', 'Prudence'), ch('refuser', 'Refuser et menacer de démissionner', 'Courage')] }),
    res: {
      obeir: (x) => { x.pl.journalist!.trust = clamp(x.pl.journalist!.trust - 6, 0, 100); return 'Tu ranges ton dossier. Tu te sens mal.'; },
      refuser: (x) => { if (R.chance(0.6)) { x.pl.journalist!.trust += 6; return 'La direction recule. La rédaction est derrière toi.'; } x.pl.journalist!.audience -= 5; return 'On te mute à la rubrique météo pendant un mois.'; },
    },
  },
  {
    id: 'j_source', who: 'any', w: 0.8, cd: 60,
    cond: (x) => x.pl.role === 'journaliste',
    make: (x) => {
      const p = R.pick(Object.values(x.s.pols).filter((q) => q.alive && q.countryId === x.c.id && q.notoriete > 50 && q.id !== x.me.id));
      return { from: 'Une source', role: 'Messagerie chiffrée', subject: `Une source a des infos sur ${p.name}`, body: `Une source anonyme dit avoir des documents sur ${p.name}. Elle veut de l\'argent.`, choices: [ch('payer', 'Payer la source', 'Risque'), ch('verifier', 'Vérifier par toi-même', 'Rigueur', 1), ch('non', 'Refuser')], p: { id: p.id } };
    },
    res: {
      payer: (x, p) => { x.pl.journalist!.leads[p.id] = clamp((x.pl.journalist!.leads[p.id] ?? 0) + 40, 0, 100); if (R.chance(0.3)) { x.pl.journalist!.trust -= 10; return 'La source t\'a vendu du vent… et ça se sait.'; } return 'Les documents ont l\'air solides.'; },
      verifier: (x, p) => { x.pl.journalist!.leads[p.id] = clamp((x.pl.journalist!.leads[p.id] ?? 0) + 25, 0, 100); return 'Tu recoupes : il y a quelque chose.'; },
      non: () => 'Tu ne paies pas tes sources.',
    },
  },
  {
    id: 'j_diffamation', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => ({ from: 'Avocat', role: 'Procès', subject: `${x.s.pols[p.id]?.name ?? 'Une personnalité'} te poursuit en diffamation`, body: 'Ton article était trop léger. Le procès s\'annonce difficile.', choices: [ch('excuses', 'Publier des excuses', 'Humilité'), ch('proces', 'Aller au procès', 'Combat')], p }),
    res: {
      excuses: (x) => { x.pl.journalist!.trust -= 5; return 'Tes excuses coûtent cher en crédibilité, mais évitent le procès.'; },
      proces: (x) => { if (R.chance(0.35)) { x.pl.journalist!.trust += 8; return 'Relaxe ! Le tribunal reconnaît ta bonne foi.'; } x.pl.journalist!.trust -= 12; x.pl.journalist!.audience -= 5; return 'Condamnation pour diffamation. Rude.'; },
    },
  },
  {
    id: 'j_prix', who: 'any', w: 0, cd: 0, followup: true,
    make: (x) => {
      const j = x.pl.journalist!;
      const win = j.trust > 65 && j.scoops >= 3;
      if (win) j.prize = (j.prize ?? 0) + 1;
      return { from: 'Jury', role: 'Grand prix du journalisme politique', subject: win ? 'Tu remportes le grand prix du journalisme politique !' : 'Le grand prix t\'échappe cette année', body: win ? `Confiance ${Math.round(j.trust)}, ${j.scoops} scoops : le jury salue ton travail.` : `Il te faudrait plus de confiance (${Math.round(j.trust)}) et de scoops (${j.scoops}).` };
    },
  },
];
export { relOf, grudge };
