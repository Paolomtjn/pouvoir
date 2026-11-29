// Moteur d'événements aléatoires : modèles combinés avec des acteurs, lieux, médias et chiffres tirés au hasard,
// des choix, des conséquences immédiates et des suites programmées (effet papillon).
import type { Choice, Country, GameState, Government, Party, Player, Politician } from './types';
import { clamp } from './rng';
import { dist } from './ideology';
import { R, addNews, candidacyOf, fmtDay, isHeadOfState, logPl, nudge, playerOfPol, pollOf, sendMsg, uid, dayOf, moveIdeo, dateOf } from './core';
import { outfitFit, fitText } from './style';
import { FR_DATES, FR_REGIONS, SEGMENTS } from '../data/france';
import { pickCommune } from './communes';
import { THEME_BY_ID } from '../data/themes';
import { genName } from './names';

export interface Ctx {
  s: GameState;
  pl: Player;
  me: Politician;
  party: Party | null;
  c: Country;
  gov?: Government;
  chef: boolean;
}
interface Spec {
  subject: string;
  body: string;
  from?: 'dircom' | 'secretaire' | 'tresorier' | 'conseiller' | string;
  role?: string;
  choices?: Choice[];
  urgent?: boolean;
  p?: Record<string, any>;
}
export interface Tpl {
  id: string;
  who: 'candidat' | 'chef' | 'any';
  w: number;
  cd: number;
  followup?: boolean;
  cond?: (x: Ctx) => boolean;
  make: (x: Ctx, p: Record<string, any>) => Spec | null;
  res?: Record<string, (x: Ctx, p: Record<string, any>) => string>;
}

const ch = (id: string, label: string, tag?: string, cost?: number, desc?: string, money?: number): Choice => ({ id, label, tag, cost, desc, money });
const last = (n: string) => n.split(' ').slice(-1)[0];

// ---------- effets ----------
const fx = {
  seg: (x: Ctx, seg: Record<string, number>) => nudge(x.me, { seg }),
  symp: (x: Ctx, d: number) => nudge(x.me, { symp: d }),
  cred: (x: Ctx, d: number) => nudge(x.me, { cred: d }),
  noto: (x: Ctx, d: number) => nudge(x.me, { noto: d }),
  mom: (x: Ctx, d: number) => {
    const c = candidacyOf(x.s, x.me.id);
    if (c) c.momentum += d;
  },
  money: (x: Ctx, d: number) => {
    if (x.party) x.party.treasury = Math.max(0, Math.round((x.party.treasury + d) * 100) / 100);
  },
  appr: (x: Ctx, d: number) => {
    if (x.chef) x.c.approval = clamp(x.c.approval + d, 1, 97);
    else nudge(x.me, { symp: d * 0.8 });
  },
  demo: (x: Ctx, d: number) => (x.c.democracy = clamp(x.c.democracy + d, 0, 100)),
  stab: (x: Ctx, d: number) => (x.c.stability = clamp(x.c.stability + d, 0, 100)),
  tension: (x: Ctx, d: number) => {
    if (x.gov) {
      if (!x.gov.mods) x.gov.mods = { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
      x.gov.mods.tension = clamp(x.gov.mods.tension + d, 0, 100);
    }
  },
  deficit: (x: Ctx, d: number) => {
    if (x.gov) {
      if (!x.gov.mods) x.gov.mods = { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
      x.gov.mods.deficit += d;
    }
  },
  growth: (x: Ctx, d: number) => {
    if (x.gov) {
      if (!x.gov.mods) x.gov.mods = { growth: 0, unemployment: 0, deficit: 0, tension: 30 };
      x.gov.mods.growth += d;
    }
  },
  cohesion: (x: Ctx, d: number) => {
    if (x.party) x.party.cohesion = clamp(x.party.cohesion + d, 0, 100);
  },
  members: (x: Ctx, d: number) => {
    if (x.party) x.party.members = Math.max(10, Math.round(x.party.members + d));
  },
  elus: (x: Ctx, d: number) => {
    if (x.party) x.party.elus = Math.max(0, Math.round(x.party.elus + d));
  },
  fatigue: (x: Ctx, d: number) => (x.me.fatigue = clamp(x.me.fatigue + d, 0, 100)),
  news: (x: Ctx, title: string, tone: 'pos' | 'neg' | 'neu' = 'neu', media?: string) => addNews(x.s, x.c.id, title, 'politique', media ?? R.pick(mediaNames(x)), tone),
};
function mediaNames(x: Ctx) {
  return x.c.medias.map((m) => x.s.medias[m]?.name).filter(Boolean) as string[];
}
function rivals(x: Ctx): Politician[] {
  if (x.c.id === '250') return x.s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== x.me.id).map((c) => x.s.pols[c.polId]);
  return Object.values(x.s.pols).filter((p) => p.countryId === x.c.id && p.id !== x.me.id && p.partyId && p.partyId !== x.me.partyId && p.notoriete > 40);
}
function city(x: Ctx) {
  return x.c.id === '250' ? pickCommune(R).nom : `la capitale de ${x.c.name}`;
}
function region(x: Ctx) {
  return x.c.id === '250' ? R.pick(FR_REGIONS) : `le nord du pays`;
}
const left = (x: Ctx) => x.me.ideo.eco < -15;

export function schedule(s: GameState, pl: Player, tpl: string, inDays: number, p: Record<string, any> = {}) {
  s.scheduled.push({ day: s.day + Math.max(0, inDays), tpl, p, playerId: pl.id });
}

// ======================================================================
// MODÈLES D'ÉVÉNEMENTS
// ======================================================================
export const TEMPLATES: Tpl[] = [
  // ---------------- MÉDIAS ET COM ----------------
  {
    id: 'invit_long', who: 'any', w: 3, cd: 18,
    make: (x) => {
      const opts = x.c.id === '250' ? ['hugo', 'quotidien', 'fr2', 'inter', 'bfm', 'cnews', 'brut', 'tf1'] : x.c.medias;
      const mid = R.pick(opts.filter((m) => x.s.medias[m]));
      const m = x.s.medias[mid];
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `${m.name} te propose un long format`,
        body: `${m.name} veut t'inviter pour ${m.shows ? R.pick(m.shows) : 'un entretien'} de 45 minutes. Cinq questions, pas de filet.\n\nAudience : ${m.reach}/100. ${dist(x.me.ideo, m.ideo) > 0.3 ? 'Attention : ce média ne t\'aime pas, ça va être musclé.' : 'Terrain plutôt favorable.'}`,
        choices: [ch('ok', 'Accepter l\'invitation', 'Long format', 0, 'L\'interview sera disponible dans Médias pendant 7 jours.'), ch('non', 'Décliner poliment')],
        p: { mid },
      };
    },
    res: {
      ok: (x, p) => {
        x.pl.flags['inv:' + p.mid] = x.s.day + 7;
        return 'Invitation acceptée. Va dans l\'onglet Médias : elle t\'attend en haut de la page.';
      },
      non: (x) => {
        fx.noto(x, -0.5);
        return 'Tu déclines. Le média le fera savoir à l\'antenne.';
      },
    },
  },
  {
    id: 'gala', who: 'any', w: 2, cd: 25,
    make: (x) => {
      const what = R.pick(['le dîner annuel d\'une grande institution', 'le gala d\'une fondation contre le cancer', 'une soirée privée chez un grand patron du luxe', 'la remise des Victoires de la musique', 'la soirée d\'ouverture d\'un grand festival de cinéma', 'un dîner avec des chefs d\'entreprise de la tech']);
      return {
        from: 'secretaire', role: 'Secrétariat', subject: 'Invitation : ' + what,
        body: `Tu es invité·e à ${what}. Il y aura du beau monde : patrons, artistes, journalistes, ambassadeurs. Un bon moyen de soigner ton réseau… et de te faire photographier.`,
        choices: [ch('go', 'Y aller', 'Réseau', 1), ch('non', 'Décliner')],
        p: { what },
      };
    },
    res: {
      go: (x, p) => {
        x.me.stats.reseau = clamp(x.me.stats.reseau + 2, 0, 99);
        fx.noto(x, 1);
        if (outfitFit(x.me.avatar, 'gala') < 0) {
          fx.cred(x, -2);
          fx.news(x, `${x.me.name} au ${p.what} dans une tenue qui fait jaser`, 'neg');
          return 'Ta tenue détonne complètement au milieu des smokings. Les photos font le tour des réseaux.';
        }
        if (R.chance(0.22)) {
          fx.symp(x, -3);
          fx.seg(x, { ouvriers: -2, employes: -2 });
          fx.news(x, `${x.me.name} photographié·e au ${p.what} : la gauche dénonce l'entre-soi`, 'neg');
          return 'Une photo de toi, coupe de champagne à la main, fait le tour des réseaux. Les classes populaires grincent des dents.';
        }
        if (R.chance(0.3)) {
          fx.money(x, R.range(0.05, 0.25));
          return 'Belle soirée. Un mécène promet de soutenir financièrement ta campagne.';
        }
        return 'Belle soirée. Ton carnet d\'adresses s\'étoffe.';
      },
      non: () => 'Tu restes travailler. Personne ne s\'en souviendra.',
    },
  },
  {
    id: 'sport', who: 'any', w: 2.5, cd: 20,
    make: (x) => {
      const ev = R.pick(['le match des Bleus au Stade de France', 'France–Angleterre au Tournoi des Six Nations', 'la finale de la Coupe de France', 'une étape de montagne du Tour de France', 'la finale de Roland-Garros', 'le Mondial de handball', 'un combat de MMA à Paris', 'la finale de la Ligue des champions féminine']);
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `Opération de com : ${ev}`,
        body: `${ev.charAt(0).toUpperCase() + ev.slice(1)}, c'est ce week-end. Des millions de Français vont regarder. On peut en profiter.\n\nAttention : un·e politique dans un stade, ça peut finir sous les sifflets.`,
        choices: [ch('stade', 'Aller au stade', 'Populaire', 1), ch('tweet', 'Un message de soutien sur les réseaux', 'Prudent'), ch('rien', 'Laisser le sport tranquille')],
        p: { ev },
      };
    },
    res: {
      stade: (x, p) => {
        const sifflets = R.chance(clamp(0.45 - x.me.sympathie / 150 - outfitFit(x.me.avatar, 'stade') * 0.12, 0.1, 0.8));
        if (sifflets) {
          fx.symp(x, -2);
          fx.news(x, `${x.me.name} sifflé·e lors de ${p.ev}`, 'neg', 'RMC');
          return 'Ton nom est annoncé au micro… et le stade siffle. Les images tournent en boucle.';
        }
        fx.seg(x, { ouvriers: 3, employes: 3, jeunes: 2 });
        fx.noto(x, 1.5);
        return 'Tu chantes la Marseillaise avec le public, la photo est parfaite.' + fitText(x.me.avatar, 'stade');
      },
      tweet: (x) => {
        fx.seg(x, { employes: 1, jeunes: 1 });
        return 'Ton message est sympa, sans risque.';
      },
      rien: () => 'Tu regardes le match chez toi, comme tout le monde.',
    },
  },
  {
    id: 'salon_agri', who: 'any', w: 40, cd: 300,
    cond: (x) => {
      const d = dateOf(x.s, x.s.day);
      return x.c.id === '250' && ((d.getUTCMonth() === 1 && d.getUTCDate() >= 26) || (d.getUTCMonth() === 2 && d.getUTCDate() <= 6));
    },
    make: () => ({
      from: 'secretaire', role: 'Secrétariat', subject: 'Le Salon de l\'Agriculture est ouvert',
      body: 'Passage obligé de toute campagne présidentielle. Les agriculteurs sont en colère (normes, Mercosur, revenus). Chaque candidat·e y passe, les caméras aussi.',
      choices: [ch('long', 'Y passer toute la journée', 'Terrain', 2), ch('court', 'Un passage éclair', 'Com', 1), ch('non', 'Zapper le Salon')],
      urgent: true,
    }),
    res: {
      long: (x) => {
        if (R.chance(0.25)) {
          fx.seg(x, { agriculteurs: 5, retraites: 2 });
          fx.news(x, `Chahuté·e par des agriculteurs, ${x.me.name} reste douze heures au Salon`, 'neu');
          return 'Tu te fais interpeller durement, mais tu restes. Les agriculteurs saluent le courage.';
        }
        const f = outfitFit(x.me.avatar, 'agri');
        fx.seg(x, { agriculteurs: 9 + f * 3, retraites: 3, artisans: 2 });
        fx.noto(x, 2);
        return 'Douze heures de serrage de mains, de dégustations et de photos avec les vaches. Le monde rural apprécie.' + fitText(x.me.avatar, 'agri');
      },
      court: (x) => {
        fx.seg(x, { agriculteurs: 2 });
        return 'Un tour rapide. On te reproche un peu l\'opération de com.';
      },
      non: (x) => {
        fx.seg(x, { agriculteurs: -8, retraites: -2 });
        fx.news(x, `${x.me.name} boude le Salon de l'Agriculture : la FNSEA s'indigne`, 'neg');
        return 'Ton absence est très remarquée. Le monde agricole ne l\'oubliera pas.';
      },
    },
  },
  {
    id: 'divertissement', who: 'candidat', w: 1.5, cd: 40,
    make: () => ({
      from: 'dircom', role: 'Directeur·rice de la com', subject: 'Une émission de divertissement te veut',
      body: 'Une émission très regardée par les classes populaires et les jeunes te propose de venir jouer à des jeux et répondre à des questions persos. Énorme audience… mais certains diront que ce n\'est pas présidentiel.',
      choices: [ch('go', 'Y aller', 'Proximité', 1), ch('non', 'Refuser')],
    }),
    res: {
      go: (x) => {
        fx.seg(x, { jeunes: 4, employes: 4, ouvriers: 3, cadres: -2, retraites: -1 });
        fx.cred(x, -3);
        fx.noto(x, 3);
        return 'Tu fais rire le plateau. Gros carton d\'audience, mais les éditorialistes parlent de « peopolisation ».';
      },
      non: () => 'Tu gardes ta stature.',
    },
  },
  {
    id: 'livre', who: 'candidat', w: 1, cd: 120,
    make: () => ({
      from: 'secretaire', role: 'Secrétariat', subject: 'Un éditeur te propose un livre',
      body: 'Une grande maison d\'édition te propose d\'écrire ton livre-programme. Ça prend du temps, mais ça installe une stature et ça rapporte un peu.',
      choices: [ch('ecrire', 'L\'écrire', 'Stature', 3), ch('nègre', 'Le faire écrire par une plume', 'Rapide', 1, undefined, 0.03), ch('non', 'Refuser')],
    }),
    res: {
      ecrire: (x) => {
        fx.cred(x, 6);
        fx.noto(x, 3);
        fx.money(x, 0.08);
        x.me.stats.competence = clamp(x.me.stats.competence + 3, 0, 99);
        fx.news(x, `${x.me.name} publie son livre-programme, en tête des ventes`, 'pos');
        return 'Le livre se vend bien. On te prend plus au sérieux.';
      },
      nègre: (x) => {
        fx.cred(x, 3);
        if (R.chance(0.2)) {
          fx.cred(x, -6);
          fx.news(x, `Le livre de ${x.me.name} écrit par une plume : la révélation qui gêne`, 'neg', 'Le Canard enchaîné');
          return 'Le Canard enchaîné révèle que tu n\'as pas écrit une ligne. Aïe.';
        }
        return 'Le livre sort, personne ne sait que tu ne l\'as pas écrit.';
      },
      non: () => 'Pas le temps pour ça.',
    },
  },
  {
    id: 'deepfake', who: 'any', w: 1, cd: 60,
    make: (x) => ({
      from: 'dircom', role: 'Directeur·rice de la com', subject: 'Un deepfake de toi circule',
      body: `Une vidéo truquée par IA te montre en train de ${R.pick(['insulter les retraités', 'promettre de supprimer les allocations familiales', 'tenir des propos racistes', 'avouer un financement occulte'])}. Elle a déjà 2 millions de vues. Les experts pointent une campagne de désinformation venue de l'étranger.`,
      choices: [ch('dementi', 'Démenti officiel et vidéo pédagogique', 'Transparence', 1), ch('plainte', 'Porter plainte', 'Justice'), ch('ignorer', 'Ignorer')],
      urgent: true,
    }),
    res: {
      dementi: (x) => {
        fx.cred(x, 2);
        return 'Ton démenti est massivement relayé. L\'affaire tourne à ton avantage.';
      },
      plainte: (x) => {
        fx.cred(x, 1);
        fx.symp(x, -1);
        return 'Plainte déposée. La vidéo continue de circuler un peu.';
      },
      ignorer: (x) => {
        fx.symp(x, -4);
        fx.mom(x, -0.03);
        return 'Erreur : beaucoup de gens ont cru la vidéo.';
      },
    },
  },
  {
    id: 'star', who: 'any', w: 1.5, cd: 35,
    make: (x) => {
      const who = R.pick(['un rappeur très populaire', 'un acteur césarisé', 'une youtubeuse à 5 millions d\'abonnés', 'un ancien champion du monde de football', 'un humoriste star', 'une chanteuse culte des années 2000']);
      const pos = R.chance(0.55);
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: pos ? `${who} te soutient !` : `${who} te tacle violemment`,
        body: pos ? `${who.charAt(0).toUpperCase() + who.slice(1)} a appelé à voter pour toi devant des millions d'abonnés.` : `${who.charAt(0).toUpperCase() + who.slice(1)} s'est moqué·e de toi en direct. La séquence cartonne.`,
        choices: pos ? [ch('relayer', 'Relayer et remercier', 'Jeunes'), ch('distance', 'Rester sobre')] : [ch('repondre', 'Répondre avec humour', 'Humour'), ch('ignorer', 'Ignorer')],
        p: { pos },
      };
    },
    res: {
      relayer: (x) => {
        fx.seg(x, { jeunes: 4, employes: 2 });
        fx.noto(x, 2);
        if (R.chance(0.2)) {
          fx.cred(x, -3);
          return 'Problème : la star a de vieux tweets douteux, on te le reproche.';
        }
        return 'Énorme coup de projecteur chez les jeunes.';
      },
      distance: (x) => {
        fx.seg(x, { jeunes: 1 });
        return 'Tu restes sobre.';
      },
      repondre: (x) => {
        if (R.chance(x.me.stats.eloquence / 120)) {
          fx.seg(x, { jeunes: 3 });
          fx.symp(x, 2);
          return 'Ta réponse est drôle, les internautes te donnent raison.';
        }
        fx.symp(x, -3);
        return 'Ta réponse tombe à plat. Tu as l\'air vexé·e.';
      },
      ignorer: (x) => {
        fx.symp(x, -1);
        return 'Ça passera.';
      },
    },
  },
  {
    id: 'badbuzz', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => ({
      from: 'dircom', role: 'Directeur·rice de la com', subject: 'Bad buzz : il faut réagir',
      body: `La séquence (${p.src ?? 'réseaux sociaux'}) est reprise par toutes les chaînes d'info. Le hashtag avec ton nom est en tendance n°1. Qu'est-ce qu'on fait ?`,
      choices: [ch('excuse', 'S\'excuser', 'Humilité'), ch('assumer', 'Assumer et en remettre une couche', 'Provocation'), ch('diversion', 'Faire diversion avec une annonce', 'Stratégie', 1)],
      urgent: true,
    }),
    res: {
      excuse: (x) => {
        fx.symp(x, 1);
        fx.cred(x, -1);
        return 'Tes excuses calment le jeu.';
      },
      assumer: (x) => {
        fx.noto(x, 3);
        if (x.me.ideo.souv > 40 || x.me.ideo.eco < -50) fx.seg(x, { ouvriers: 2, retraites: 1 });
        fx.cred(x, -3);
        fx.symp(x, -2);
        return 'Tu assumes. Ta base adore, le reste du pays est consterné.';
      },
      diversion: (x) => {
        if (R.chance(0.6)) {
          fx.mom(x, 0.01);
          return 'Ton annonce surprise sur le pouvoir d\'achat change complètement le sujet.';
        }
        fx.cred(x, -2);
        return 'La manœuvre est grossière, les journalistes la démontent.';
      },
    },
  },
  // ---------------- PARTI ----------------
  {
    id: 'defection', who: 'any', w: 2, cd: 25,
    cond: (x) => !!x.party,
    make: (x) => {
      const others = x.c.parties.filter((p) => p !== x.party?.id && x.s.parties[p]);
      if (!others.length) return null;
      const from = x.s.parties[R.pick(others)];
      const g = R.chance(0.45) ? 'F' : 'H';
      const name = genName(R, g, x.c.id === '250' ? 'France' : x.c.region);
      const role = R.pick(['député·e', 'maire d\'une ville moyenne', 'conseiller·e régional·e', 'sénateur·rice', 'maire rural·e']);
      const d = dist(from.ideo, x.party!.ideo);
      const price = R.pick(['une investiture aux prochaines élections', 'un poste de porte-parole', 'la tête de liste aux européennes', 'rien du tout, par conviction']);
      return {
        from: 'conseiller', role: 'Conseiller·e politique', subject: `${name} (${from.short}) veut te rejoindre`,
        body: `${name}, ${role} chez ${from.name}, est prêt·e à quitter son parti pour ${x.party!.name}. En échange, il/elle demande ${price}.\n\n${d > 0.3 ? 'Attention : ses positions sont assez éloignées des tiennes.' : 'Ses idées sont compatibles avec les tiennes.'}`,
        choices: [ch('oui', 'L\'accueillir', 'Débauchage'), ch('non', 'Refuser')],
        p: { name, role, from: from.id, d, depute: role.startsWith('député') },
      };
    },
    res: {
      oui: (x, p) => {
        fx.elus(x, p.role.includes('maire') ? 25 : 12);
        fx.noto(x, 1);
        x.pl.flags.debauches = (x.pl.flags.debauches ?? 0) + 1;
        if (p.d > 0.3) fx.cohesion(x, -6);
        if (p.depute) moveSeat(x.s, x.c, p.from, x.party!.id);
        fx.news(x, `${p.name} quitte ${x.s.parties[p.from]?.short} et rejoint ${x.party!.short}`, 'neu');
        if (R.chance(0.25)) schedule(x.s, x.pl, 'retrahison', R.int(40, 120), { name: p.name });
        if ((x.pl.flags.debauches ?? 0) >= 3) {
          const o = x.pl.objectives.find((o) => o.id === 'debauche');
          if (o) o.done = true;
        }
        return `${p.name} te rejoint. Ton réseau d'élus grossit.`;
      },
      non: () => 'Tu refuses. Ça renforce ton image de cohérence.',
    },
  },
  {
    id: 'retrahison', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => ({
      from: 'conseiller', role: 'Conseiller·e politique', subject: `${p.name} repart !`,
      body: `${p.name}, que tu avais accueilli·e, annonce qu'il/elle quitte ${x.party?.short ?? 'ton parti'}, en dénonçant ta « dérive autoritaire » dans les médias.`,
      choices: [ch('ok', 'Encaisser')],
    }),
    res: {
      ok: (x) => {
        fx.elus(x, -15);
        fx.cohesion(x, -3);
        fx.cred(x, -2);
        return 'Ça fait mal, mais la vie continue.';
      },
    },
  },
  {
    id: 'fronde', who: 'any', w: 1.6, cd: 35,
    cond: (x) => !!x.party && x.party.members > 2000,
    make: (x) => {
      const n = genName(R, R.chance(0.5) ? 'F' : 'H', x.c.id === '250' ? 'France' : x.c.region);
      const why = R.pick(['ta ligne trop molle', 'ta ligne trop radicale', 'ta gestion solitaire', 'les investitures', 'ta stratégie d\'alliances']);
      return {
        from: 'conseiller', role: 'Conseiller·e politique', subject: `Fronde interne menée par ${n}`,
        body: `${n}, figure de ${x.party!.short}, critique publiquement ${why}. Une trentaine de cadres signent une tribune.`,
        choices: [ch('recadrer', 'Recadrer sèchement', 'Autorité'), ch('dialogue', 'Réunir les cadres et écouter', 'Dialogue', 1), ch('exclure', 'L\'exclure du parti', 'Purge')],
        p: { n },
      };
    },
    res: {
      recadrer: (x) => {
        fx.cohesion(x, 4);
        fx.symp(x, -1);
        return 'L\'ordre revient, mais certains ruminent.';
      },
      dialogue: (x) => {
        fx.cohesion(x, 9);
        return 'La réunion se passe bien. Le parti se ressoude.';
      },
      exclure: (x, p) => {
        fx.cohesion(x, -5);
        fx.members(x, -(x.party?.members ?? 0) * 0.03);
        fx.news(x, `${x.me.name} exclut ${p.n} : le parti se déchire`, 'neg');
        return 'Exclusion prononcée. Des militants rendent leur carte.';
      },
    },
  },
  {
    id: 'donateur', who: 'any', w: 1.4, cd: 50,
    cond: (x) => !!x.party,
    make: (x) => {
      const n = genName(R, 'H', x.c.id === '250' ? 'France' : x.c.region);
      const amount = R.pick([0.3, 0.5, 0.8, 1.2]);
      return {
        from: 'tresorier', role: 'Trésorier·e', subject: 'Une proposition de financement… délicate',
        body: `${n}, homme d'affaires, veut aider à hauteur de ${amount} M€. Évidemment, c'est très au-dessus des plafonds légaux : il propose de passer par des dons de ses salariés et une société écran.\n\nTrésorerie actuelle : ${x.party!.treasury.toFixed(2)} M€.`,
        choices: [ch('refuser', 'Refuser net', 'Intégrité'), ch('legal', 'Accepter seulement la part légale', 'Prudence'), ch('accepter', 'Accepter le montage', 'Risqué')],
        p: { amount, n },
      };
    },
    res: {
      refuser: (x) => {
        x.me.stats.integrite = clamp(x.me.stats.integrite + 1, 0, 99);
        return 'Tu refuses. Ton trésorier soupire.';
      },
      legal: (x) => {
        fx.money(x, 0.0046 * 10);
        return 'Il te verse le maximum légal. C\'est peu, mais c\'est propre.';
      },
      accepter: (x, p) => {
        fx.money(x, p.amount);
        x.me.skeletons.push({ id: uid(x.s, 'sk'), kind: 'financement', label: `Financement illégal via les sociétés de ${p.n}`, severity: 4, exposed: false });
        return 'L\'argent arrive. Personne ne doit jamais savoir…';
      },
    },
  },
  {
    id: 'strategie', who: 'candidat', w: 1.2, cd: 45,
    make: (x) => ({
      from: 'conseiller', role: 'Conseiller·e stratégie', subject: 'Note stratégique : recentrer ou radicaliser ?',
      body: `Tes études qualitatives montrent ${x.me.credibilite < 50 ? 'un problème de crédibilité' : 'un plafond de verre'}. Deux écoles dans ton équipe :\n• Recentrer pour élargir ta base\n• Radicaliser pour mobiliser ton camp\n\nTu es aujourd'hui perçu·e comme : ${['eco', 'auth', 'souv'].map((k) => `${k} ${Math.round((x.me.ideo as any)[k])}`).join(', ')}.`,
      choices: [ch('centre', 'Recentrer', 'Modération'), ch('radical', 'Radicaliser', 'Mobilisation'), ch('ligne', 'Garder ma ligne', 'Cohérence')],
    }),
    res: {
      centre: (x) => {
        moveIdeo(x.me, { eco: 10, auth: 15, souv: 0, soc: 5, env: 15 }, 0.15);
        fx.cred(x, 2);
        fx.cohesion(x, -4);
        return 'Tu arrondis les angles. Le centre t\'écoute davantage, tes militants un peu moins.';
      },
      radical: (x) => {
        const p = x.party?.ideo ?? x.me.ideo;
        moveIdeo(x.me, { eco: p.eco * 1.2, auth: p.auth * 1.2, souv: p.souv * 1.2, soc: p.soc * 1.2, env: p.env * 1.2 }, 0.12);
        fx.cohesion(x, 5);
        fx.cred(x, -1);
        return 'Ton discours se durcit. Ton camp s\'enflamme.';
      },
      ligne: (x) => {
        fx.cred(x, 1);
        return 'Tu ne bouges pas. La constance, ça paie… parfois.';
      },
    },
  },
  {
    id: 'alliance', who: 'candidat', w: 1.3, cd: 40,
    cond: (x) => x.c.id === '250' && !!candidacyOf(x.s, x.me.id) && x.s.day < x.s.fr.pres.round1 - 10,
    make: (x) => {
      const cands = x.s.fr.pres.candidates.filter((c) => c.status !== 'retire' && c.polId !== x.me.id && !playerOfPol(x.s, c.polId) && pollOf(x.s, c.polId) < Math.max(3, pollOf(x.s, x.me.id)) && dist(x.s.pols[c.polId].ideo, x.me.ideo) < 0.28);
      if (!cands.length) return null;
      const c = R.pick(cands);
      const p = x.s.pols[c.polId];
      return {
        from: 'conseiller', role: 'Conseiller·e politique', subject: `${p.name} propose de se rallier à toi`,
        body: `${p.name} (${pollOf(x.s, c.polId)} %) est prêt·e à retirer sa candidature et à te soutenir. En échange : ${R.pick(['un ministère important si tu gagnes', 'l\'intégration de trois mesures de son programme', 'des circonscriptions aux législatives'])}.`,
        choices: [ch('oui', 'Accepter le ralliement', 'Union'), ch('non', 'Refuser')],
        p: { id: c.polId },
      };
    },
    res: {
      oui: (x, p) => {
        const c = x.s.fr.pres.candidates.find((k) => k.polId === p.id);
        if (c) {
          c.status = 'retire';
          const mine = candidacyOf(x.s, x.me.id);
          if (mine) {
            mine.momentum += 0.1;
            mine.promesses += Math.round(c.promesses * 0.7);
          }
        }
        fx.cred(x, 2);
        fx.news(x, `${x.s.pols[p.id].name} se retire et rallie ${x.me.name}`, 'pos');
        return 'Ralliement acté. Tu récupères des soutiens et des promesses de parrainages.';
      },
      non: () => 'Tu préfères rester seul·e. Pur·e mais isolé·e.',
    },
  },
  // ---------------- CASSEROLES ----------------
  {
    id: 'enquete', who: 'any', w: 1.2, cd: 60,
    cond: (x) => x.me.skeletons.some((k) => !k.exposed),
    make: (x) => {
      const media = x.c.id === '250' ? R.pick(['Mediapart', 'Le Canard enchaîné', 'Le Monde', 'Libération', 'Complément d\'enquête']) : R.pick(mediaNames(x));
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `${media} enquête sur toi`,
        body: `Des journalistes de ${media} posent des questions à tes anciens collaborateurs. Ils semblent s'intéresser à ton passé.`,
        choices: [ch('cooperer', 'Coopérer et répondre', 'Transparence'), ch('menacer', 'Menacer de poursuites', 'Intimidation'), ch('contrefeu', 'Allumer un contre-feu médiatique', 'Com', 1)],
        p: { media },
      };
    },
    res: {
      cooperer: (x, p) => {
        const sk = x.me.skeletons.find((k) => !k.exposed);
        if (!sk) return 'L\'enquête tourne court : tout est déjà sorti.';
        if (R.chance(0.5)) {
          sk.exposed = true;
          sk.severity = Math.max(1, sk.severity - 1);
          fx.symp(x, -sk.severity * 1.5);
          fx.cred(x, 1);
          fx.news(x, `${p.media} : ${x.me.name} reconnaît — ${sk.label.toLowerCase()}`, 'neg', p.media);
          return 'L\'article sort, mais ta transparence limite les dégâts.';
        }
        return 'L\'enquête n\'aboutit pas. Ouf.';
      },
      menacer: (x, p) => {
        const sk = x.me.skeletons.find((k) => !k.exposed);
        if (!sk) return 'Il n\'y a plus rien à cacher : l\'enquête s\'arrête.';
        if (R.chance(0.6)) {
          exposeSkeleton(x, sk.id, p.media, 1.4);
          return 'Tes menaces ont piqué les journalistes : l\'article sort, plus violent encore.';
        }
        return 'Ils reculent… pour l\'instant.';
      },
      contrefeu: (x) => {
        if (R.chance(0.55)) return 'Ton annonce occupe tout l\'espace médiatique. L\'enquête passe au second plan.';
        const sk = x.me.skeletons.find((k) => !k.exposed);
        if (!sk) return 'Ton contre-feu était inutile : il n\'y avait plus rien à trouver.';
        exposeSkeleton(x, sk.id, 'la presse', 1);
        return 'Raté, l\'article sort quand même.';
      },
    },
  },
  {
    id: 'casserole_sort', who: 'any', w: 0.8, cd: 70,
    cond: (x) => x.me.skeletons.some((k) => !k.exposed),
    make: (x) => {
      const sk = R.pick(x.me.skeletons.filter((k) => !k.exposed));
      const media = x.c.id === '250' ? R.pick(['Mediapart', 'Le Canard enchaîné', 'Le Parisien', 'BFMTV']) : R.pick(mediaNames(x));
      sk.exposed = true;
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `RÉVÉLATION : ${sk.label}`,
        body: `${media} publie ce matin une enquête : ${sk.label.toLowerCase()}. Toutes les chaînes reprennent. Ton téléphone n'arrête pas de sonner.\n\nGravité : ${'●'.repeat(sk.severity)}${'○'.repeat(5 - sk.severity)}`,
        choices: [ch('nier', 'Nier en bloc', 'Déni'), ch('excuse', 'Reconnaître et s\'excuser', 'Transparence'), ch('complot', 'Dénoncer un complot', 'Contre-attaque')],
        urgent: true,
        p: { sk: sk.id, media },
      };
    },
    res: {
      nier: (x, p) => {
        const sk = x.me.skeletons.find((k) => k.id === p.sk);
        fx.symp(x, -(sk?.severity ?? 2));
        if (R.chance(0.5)) schedule(x.s, x.pl, 'casserole_preuves', R.int(6, 20), { sk: p.sk });
        return 'Tu nies. Pour l\'instant, ça tient.';
      },
      excuse: (x, p) => {
        const sk = x.me.skeletons.find((k) => k.id === p.sk);
        fx.symp(x, -(sk?.severity ?? 2) * 1.2);
        fx.cred(x, 1);
        if (sk) sk.severity = Math.max(0, sk.severity - 2);
        return 'Tes excuses font mal sur le coup, mais l\'affaire se dégonfle vite.';
      },
      complot: (x, p) => {
        const sk = x.me.skeletons.find((k) => k.id === p.sk);
        fx.symp(x, -(sk?.severity ?? 2) * 0.6);
        fx.cred(x, -(sk?.severity ?? 2));
        fx.cohesion(x, 4);
        return 'Ton camp fait bloc derrière toi. Le reste du pays est choqué.';
      },
    },
  },
  {
    id: 'casserole_preuves', who: 'any', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const sk = x.me.skeletons.find((k) => k.id === p.sk);
      if (!sk) return null;
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: 'Les preuves sortent',
        body: `Documents, SMS, témoignages : ${sk.label.toLowerCase()}. Ton démenti de l'autre jour se retourne contre toi. Le parquet ouvre une enquête préliminaire.`,
        choices: [ch('tenir', 'Tenir bon', 'Résistance'), ch('sacrifice', 'Sacrifier un collaborateur', 'Fusible'), ch('retrait', x.c.id === '250' && candidacyOf(x.s, x.me.id) ? 'Retirer ma candidature' : 'Me mettre en retrait', 'Retrait')],
        urgent: true,
        p,
      };
    },
    res: {
      tenir: (x, p) => {
        const sk = x.me.skeletons.find((k) => k.id === p.sk);
        fx.symp(x, -(sk?.severity ?? 3) * 2.5);
        fx.cred(x, -(sk?.severity ?? 3) * 2);
        fx.mom(x, -0.1);
        return 'Tu tiens bon, mais ta cote s\'effondre.';
      },
      sacrifice: (x, p) => {
        const sk = x.me.skeletons.find((k) => k.id === p.sk);
        fx.symp(x, -(sk?.severity ?? 3));
        if (R.chance(0.35)) {
          fx.cred(x, -6);
          return 'Le collaborateur sacrifié parle à la presse. Catastrophe.';
        }
        return 'Le fusible saute. L\'affaire se calme un peu.';
      },
      retrait: (x) => {
        const c = candidacyOf(x.s, x.me.id);
        if (c) c.status = 'retire';
        fx.symp(x, 4);
        return 'Tu te retires. On salue ta dignité, mais la course est finie pour toi… pour cette fois.';
      },
    },
  },
  // ---------------- SOCIÉTÉ ----------------
  {
    id: 'greve', who: 'candidat', w: 1.6, cd: 25,
    make: (x) => {
      const sector = R.pick(['des cheminots', 'des enseignants', 'des soignants', 'des raffineries', 'des lycéens et étudiants', 'des contrôleurs aériens', 'des routiers contre la hausse du gazole']);
      return {
        from: 'conseiller', role: 'Conseiller·e politique', subject: `Grève ${sector}`,
        body: `Le mouvement ${sector} paralyse une partie du pays. Les médias demandent à chaque responsable de se positionner.`,
        choices: [ch('soutenir', 'Soutenir les grévistes', 'Gauche'), ch('condamner', 'Condamner les blocages', 'Ordre'), ch('dialogue', 'Appeler au dialogue social', 'Centre')],
        p: { sector },
      };
    },
    res: {
      soutenir: (x) => {
        fx.seg(x, { ouvriers: 2, employes: 2, intermediaires: 2, jeunes: 2, artisans: -3, retraites: -2 });
        if (!left(x)) fx.cred(x, -2);
        return 'Tu es au piquet de grève devant les caméras.';
      },
      condamner: (x) => {
        fx.seg(x, { retraites: 3, artisans: 3, cadres: 1, jeunes: -3, ouvriers: -1 });
        if (left(x)) fx.cred(x, -3);
        return 'Tu dénonces une « prise d\'otages » des usagers.';
      },
      dialogue: (x) => {
        fx.seg(x, { intermediaires: 1, cadres: 1 });
        return 'Position mesurée. Personne ne la retiendra.';
      },
    },
  },
  {
    id: 'fait_divers', who: 'any', w: 1.4, cd: 30,
    make: (x) => {
      const what = R.pick(['une attaque au couteau', 'une fusillade liée au narcotrafic', 'la mort d\'un adolescent lors d\'une rixe', 'l\'agression d\'un maire', 'un refus d\'obtempérer mortel']);
      const where = city(x);
      return {
        from: 'conseiller', role: 'Conseiller·e', subject: `Drame à ${where}`,
        body: `${what.charAt(0).toUpperCase() + what.slice(1)} à ${where} bouleverse le pays. Les chaînes d'info tournent en boucle. Tous les responsables politiques réagissent.`,
        choices: [ch('ferme', 'Réaction ferme et sécuritaire', 'Ordre'), ch('calme', 'Appel au calme et à la justice', 'Apaisement'), ch('attendre', 'Attendre les faits avant de parler', 'Prudence')],
        p: { what, where },
      };
    },
    res: {
      ferme: (x) => {
        fx.seg(x, { retraites: 3, artisans: 2, ouvriers: 2, jeunes: -2 });
        if (R.chance(0.25)) {
          fx.cred(x, -3);
          return 'On t\'accuse de récupération : les faits étaient différents de ce que tu as dit.';
        }
        return 'Ta fermeté est saluée par une partie de l\'opinion.';
      },
      calme: (x) => {
        fx.seg(x, { cadres: 2, intermediaires: 2, jeunes: 1, retraites: -1 });
        return 'Tu appelles à l\'unité. Ça rassure.';
      },
      attendre: (x) => {
        fx.cred(x, 1);
        return 'Ta retenue est notée par les éditorialistes.';
      },
    },
  },
  {
    id: 'crise_q', who: 'candidat', w: 1.5, cd: 30,
    make: (x) => {
      const tid = R.pick(['pouvoir_achat', 'moyen_orient', 'ukraine', 'immigration', 'ecologie', 'tech', 'ecole']);
      const th = THEME_BY_ID[tid];
      return {
        from: 'conseiller', role: 'Conseiller·e', subject: `Il faut prendre position : ${th.name}`,
        body: `${R.pick(th.questions)}\n\nLes journalistes attendent ta réaction pour leurs éditions du soir. Choisis ta ligne : elle sera reprise partout.`,
        choices: th.stances.map((st) => ch(st.id, st.label, '« ' + st.quote + ' »')),
        p: { tid },
      };
    },
    res: new Proxy({}, {
      get: (_t, key: string) => (x: Ctx, p: any) => {
        const th = THEME_BY_ID[p.tid];
        const st = th.stances.find((z) => z.id === key) ?? th.stances[0];
        const seg: Record<string, number> = {};
        for (const sg of SEGMENTS) seg[sg.id] = clamp((1 - 2.6 * dist(sg.ideo, st.ideo)) * 1.8, -2.5, 2.5);
        fx.seg(x, seg);
        const fit = 1 - dist(x.me.ideo, st.ideo) * 2.3;
        if (fit < 0.35) {
          moveIdeo(x.me, st.ideo, 0.05);
          fx.cred(x, -2);
        } else fx.cred(x, 0.5);
        fx.news(x, `${x.me.name} : « ${st.quote} »`);
        return `Ta déclaration « ${st.quote} » est reprise par les médias.${fit < 0.35 ? ' On te reproche un changement de ligne.' : ''}`;
      },
    }) as any,
  },
  {
    id: 'syndicat', who: 'candidat', w: 1, cd: 45,
    make: () => {
      const org = R.pick(['la CGT', 'la CFDT', 'le MEDEF', 'la CPME', 'la FNSEA', 'FO']);
      return {
        from: 'secretaire', role: 'Secrétariat', subject: `${org} t'invite à présenter ton programme`,
        body: `${org} organise une audition des candidat·es devant ses adhérents.`,
        choices: [ch('go', 'Y aller', 'Dialogue', 1), ch('non', 'Décliner')],
        p: { org },
      };
    },
    res: {
      go: (x, p) => {
        const patron = ['le MEDEF', 'la CPME', 'la FNSEA'].includes(p.org);
        const ok = patron ? x.me.ideo.eco > 0 : x.me.ideo.eco < 10;
        if (ok) {
          fx.seg(x, patron ? { artisans: 4, cadres: 2, agriculteurs: p.org === 'la FNSEA' ? 6 : 0 } : { ouvriers: 3, employes: 3, intermediaires: 2 });
          return 'Ton discours est applaudi.';
        }
        fx.cred(x, 1);
        fx.symp(x, -1);
        return 'Accueil glacial, quelques huées. Mais tu as eu le courage d\'y aller.';
      },
      non: () => 'Tu n\'y vas pas.',
    },
  },
  {
    id: 'menace', who: 'any', w: 0.6, cd: 90,
    make: () => ({
      from: 'secretaire', role: 'Sécurité', subject: 'Menaces de mort',
      body: 'Tu as reçu des menaces de mort précises. La police propose de renforcer ta protection.',
      choices: [ch('protection', 'Accepter la protection', 'Sécurité'), ch('public', 'Rendre l\'affaire publique', 'Com'), ch('rien', 'Refuser, continuer comme avant', 'Risqué')],
    }),
    res: {
      protection: (x) => {
        fx.fatigue(x, 5);
        return 'Des officiers te suivent partout. C\'est pesant, mais plus sûr.';
      },
      public: (x) => {
        fx.symp(x, 4);
        return 'Vague de soutien de toute la classe politique.';
      },
      rien: (x) => {
        if (R.chance(0.15)) {
          fx.symp(x, 6);
          fx.fatigue(x, 30);
          fx.news(x, `${x.me.name} agressé·e lors d'un déplacement`, 'neg');
          return 'Tu es agressé·e lors d\'un bain de foule. Légèrement blessé·e, tu reçois des soutiens de partout.';
        }
        return 'Rien ne se passe.';
      },
    },
  },
  {
    id: 'fatigue', who: 'any', w: 6, cd: 30,
    cond: () => false, // fatigue retirée du jeu
    make: () => ({
      from: 'secretaire', role: 'Ton médecin', subject: 'Ton médecin s\'inquiète',
      body: 'Tu enchaînes les journées de 18 heures. Ton médecin te conseille fermement de lever le pied.',
      choices: [ch('repos', 'Prendre trois jours de repos', 'Santé', 2), ch('continuer', 'Continuer, pas le temps', 'Risqué')],
      urgent: true,
    }),
    res: {
      repos: (x) => {
        fx.fatigue(x, -50);
        return 'Trois jours au calme. Tu repars en forme.';
      },
      continuer: (x) => {
        if (R.chance(0.45)) schedule(x.s, x.pl, 'malaise', R.int(2, 8));
        return 'Tu continues. Ton entourage s\'inquiète.';
      },
    },
  },
  {
    id: 'malaise', who: 'any', w: 0, cd: 0, followup: true,
    make: () => ({
      from: 'secretaire', role: 'Secrétariat', subject: 'Malaise en plein meeting',
      body: 'Tu as fait un malaise sur scène, devant les caméras. Hospitalisation de 48 heures.',
      choices: [ch('ok', 'Récupérer')],
      urgent: true,
    }),
    res: {
      ok: (x) => {
        fx.fatigue(x, -60);
        fx.symp(x, 3);
        fx.cred(x, -2);
        x.pl.creneaux = Math.max(0, x.pl.creneaux - 3);
        return 'Les Français t\'envoient des messages de soutien. Mais certains s\'interrogent sur ta santé.';
      },
    },
  },
  {
    id: 'maire_contrepartie', who: 'candidat', w: 5, cd: 6,
    cond: (x) => x.c.id === '250' && x.s.fr.pres.phase === 'parrainages' && !!candidacyOf(x.s, x.me.id),
    make: (x) => {
      const n = genName(R, R.chance(0.4) ? 'F' : 'H', 'France');
      return {
        from: 'secretaire', role: 'Équipe parrainages', subject: `${n}, maire, hésite à te parrainer`,
        body: `${n}, maire sans étiquette d'un village de ${R.int(200, 2500)} habitants, veut bien te parrainer… si tu promets de soutenir ${R.pick(['la réouverture de son école', 'sa demande de subvention pour la salle des fêtes', 'le maintien de sa gendarmerie', 'une déviation routière'])}. Il/elle connaît une dizaine d'autres maires.`,
        choices: [ch('promettre', 'Promettre', 'Clientélisme'), ch('convaincre', 'L\'appeler et le/la convaincre', 'Charisme', 1), ch('refuser', 'Refuser')],
      };
    },
    res: {
      promettre: (x) => {
        const c = candidacyOf(x.s, x.me.id)!;
        c.promesses += R.int(6, 14);
        if (R.chance(0.12)) {
          fx.cred(x, -3);
          fx.news(x, `Parrainages : soupçons de promesses électorales dans le camp de ${x.me.name}`, 'neg', 'Le Canard enchaîné');
          return 'Ça fuite dans la presse. Aïe.';
        }
        return 'Il/elle signe, et embarque quelques collègues.';
      },
      convaincre: (x) => {
        const c = candidacyOf(x.s, x.me.id)!;
        if (R.chance(x.me.stats.charisme / 110)) {
          c.promesses += R.int(5, 12);
          return 'Ta conviction l\'emporte.';
        }
        return 'Il/elle reste sur sa position.';
      },
      refuser: () => 'Tu ne mangeras pas de ce pain-là.',
    },
  },
  {
    id: 'afflux', who: 'any', w: 1, cd: 40,
    cond: (x) => !!x.party && x.me.notoriete > 30,
    make: (x) => {
      const n = Math.round(x.party!.members * R.range(0.03, 0.12) + 200);
      x.party!.members += n;
      return { from: 'secretaire', role: 'Secrétariat', subject: `+${n.toLocaleString('fr-FR')} adhésions cette semaine`, body: `Ta visibilité fait grimper les adhésions à ${x.party!.name}. Le parti compte maintenant ${x.party!.members.toLocaleString('fr-FR')} membres.` };
    },
  },
  // ---------------- CHEF DE L'ÉTAT ----------------
  {
    id: 'greve_generale', who: 'chef', w: 2, cd: 40,
    cond: (x) => (x.gov?.mods?.tension ?? 30) > 45 || R.chance(0.3),
    make: (x) => {
      const n = R.int(400, 1400);
      return {
        from: 'conseiller', role: 'Ministre du Travail', subject: 'Mouvement social massif',
        body: `${n} 000 manifestants dans tout le pays selon les syndicats. Raffineries bloquées, transports à l'arrêt. Tension sociale : ${Math.round(x.gov?.mods?.tension ?? 30)}/100.`,
        choices: [ch('negocier', 'Ouvrir des négociations', 'Dialogue', 1), ch('tenir', 'Tenir bon', 'Fermeté'), ch('requisition', 'Réquisitionner les grévistes', 'Autorité')],
        urgent: true,
      };
    },
    res: {
      negocier: (x) => {
        fx.tension(x, -20);
        fx.deficit(x, 0.15);
        fx.appr(x, 2);
        return 'Accord trouvé après une nuit de négociations. Ça coûte un peu au budget.';
      },
      tenir: (x) => {
        fx.tension(x, 8);
        fx.appr(x, -3);
        fx.seg(x, { retraites: 2, artisans: 2, ouvriers: -3 });
        return 'Le mouvement se durcit, mais tu ne cèdes rien.';
      },
      requisition: (x) => {
        fx.tension(x, -10);
        fx.demo(x, -2);
        fx.appr(x, -2);
        return 'Les réquisitions débloquent les dépôts. Les syndicats crient au coup de force.';
      },
    },
  },
  {
    id: 'epidemie', who: 'chef', w: 0.5, cd: 200,
    make: (x) => {
      const name = R.pick(['H5N1', 'un nouveau coronavirus', 'une souche de grippe aviaire mutée', 'un virus respiratoire inconnu']);
      return {
        from: 'conseiller', role: 'Ministre de la Santé', subject: `Alerte sanitaire : ${name}`,
        body: `Des cas groupés de ${name} sont signalés dans plusieurs régions. Les hôpitaux commencent à saturer. L'OMS s'inquiète.`,
        choices: [ch('fort', 'Mesures fortes immédiates (masques, jauges)', 'Prudence'), ch('cible', 'Mesures ciblées', 'Équilibre'), ch('attendre', 'Attendre d\'en savoir plus', 'Risqué')],
        urgent: true,
        p: { name },
      };
    },
    res: {
      fort: (x, p) => {
        fx.growth(x, -0.3);
        fx.appr(x, 1);
        schedule(x.s, x.pl, 'epidemie2', 14, { ...p, level: 1 });
        return 'Les mesures sont strictes mais efficaces.';
      },
      cible: (x, p) => {
        fx.growth(x, -0.1);
        schedule(x.s, x.pl, 'epidemie2', 14, { ...p, level: 2 });
        return 'Mesures ciblées. On verra.';
      },
      attendre: (x, p) => {
        schedule(x.s, x.pl, 'epidemie2', 12, { ...p, level: 3 });
        return 'Tu attends.';
      },
    },
  },
  {
    id: 'epidemie2', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const bad = R.chance(p.level === 1 ? 0.2 : p.level === 2 ? 0.45 : 0.75);
      if (!bad) {
        fx.appr(x, 3);
        return { from: 'conseiller', role: 'Ministre de la Santé', subject: `${p.name} : l'épidémie reflue`, body: 'Les chiffres baissent. Ta gestion est saluée.' };
      }
      return {
        from: 'conseiller', role: 'Ministre de la Santé', subject: `${p.name} : la vague s'emballe`,
        body: 'Les réanimations sont pleines. L\'opinion te reproche d\'avoir tardé. Il faut décider.',
        choices: [ch('confiner', 'Confinement de 3 semaines', 'Radical'), ch('couvrefeu', 'Couvre-feu', 'Intermédiaire'), ch('rien', 'Pas de mesure nationale', 'Liberté')],
        urgent: true,
      };
    },
    res: {
      confiner: (x) => {
        fx.growth(x, -0.8);
        fx.deficit(x, 0.6);
        fx.appr(x, -2);
        return 'Le pays est confiné. L\'économie souffre, mais l\'épidémie est stoppée.';
      },
      couvrefeu: (x) => {
        fx.growth(x, -0.3);
        fx.appr(x, -3);
        return 'Couvre-feu à 20h. Efficacité moyenne.';
      },
      rien: (x) => {
        fx.appr(x, -7);
        fx.stab(x, -5);
        return 'Les morts s\'accumulent. Ta popularité plonge.';
      },
    },
  },
  {
    id: 'catastrophe', who: 'chef', w: 1.5, cd: 40,
    make: (x) => {
      const what = R.pick(['des inondations meurtrières', 'des incendies géants', 'une tempête historique', 'une canicule extrême', 'un glissement de terrain']);
      const where = region(x);
      return {
        from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: `Catastrophe : ${what} (${where})`,
        body: `${what.charAt(0).toUpperCase() + what.slice(1)} frappent ${where}. ${R.int(3, 40)} morts, des milliers de sinistrés.`,
        choices: [ch('surplace', 'Se rendre sur place', 'Présence', 1), ch('fonds', 'Débloquer un fonds d\'urgence', 'Aide'), ch('pm', 'Envoyer le Premier ministre')],
        urgent: true,
      };
    },
    res: {
      surplace: (x) => {
        const f = Math.max(outfitFit(x.me.avatar, 'crise'), outfitFit(x.me.avatar, 'terrain'));
        if (R.chance(0.2 - f * 0.08)) {
          fx.appr(x, -2);
          return 'Des sinistrés te prennent à partie devant les caméras.' + fitText(x.me.avatar, 'terrain');
        }
        fx.appr(x, 3 + f);
        return 'Ta présence est appréciée.' + fitText(x.me.avatar, 'terrain');
      },
      fonds: (x) => {
        fx.deficit(x, 0.1);
        fx.appr(x, 2);
        return '500 millions débloqués.';
      },
      pm: (x) => {
        fx.appr(x, -1);
        return 'On te reproche ton absence.';
      },
    },
  },
  {
    id: 'notation', who: 'chef', w: 1, cd: 120,
    cond: (x) => x.c.debt > 90 || x.c.deficit > 4.5,
    make: (x) => {
      const ag = R.pick(['Moody\'s', 'S&P', 'Fitch']);
      return {
        from: 'conseiller', role: 'Ministre de l\'Économie', subject: `${ag} dégrade la note de ${x.c.name}`,
        body: `Dette à ${Math.round(x.c.debt)} % du PIB, déficit à ${x.c.deficit.toFixed(1)} %. ${ag} abaisse la note. Les taux d'emprunt grimpent.`,
        choices: [ch('rigueur', 'Plan de rigueur immédiat', 'Rigueur'), ch('rassurer', 'Rassurer les marchés, garder le cap', 'Com'), ch('ignorer', 'Dénoncer la dictature des marchés', 'Souveraineté')],
        urgent: true,
      };
    },
    res: {
      rigueur: (x) => {
        fx.deficit(x, -0.6);
        fx.growth(x, -0.2);
        fx.appr(x, -4);
        fx.tension(x, 12);
        return 'Les marchés applaudissent, la rue gronde.';
      },
      rassurer: (x) => {
        fx.deficit(x, 0.1);
        return 'Les taux se stabilisent un peu.';
      },
      ignorer: (x) => {
        fx.deficit(x, 0.3);
        fx.seg(x, { ouvriers: 2, employes: 2, cadres: -3 });
        x.s.fr.debtCrisis += 10;
        return 'Les taux s\'envolent. Ta base adore le discours.';
      },
    },
  },
  {
    id: 'petrole', who: 'chef', w: 1.4, cd: 60,
    cond: (x) => x.s.world.oil > 95,
    make: (x) => ({
      from: 'conseiller', role: 'Ministre de l\'Économie', subject: `Le baril à ${Math.round(x.s.world.oil)} $ : les prix explosent`,
      body: `Avec le blocage du détroit d'Ormuz, le gazole dépasse 2,30 €/L. Les routiers menacent de bloquer les routes.`,
      choices: [ch('bouclier', 'Bouclier tarifaire général', 'Social', 0, undefined), ch('cheque', 'Chèque carburant ciblé', 'Ciblé'), ch('rien', 'Ne rien faire', 'Rigueur')],
      urgent: true,
    }),
    res: {
      bouclier: (x) => {
        fx.deficit(x, 0.5);
        fx.appr(x, 4);
        fx.tension(x, -10);
        return 'Les prix à la pompe baissent. Le déficit grimpe.';
      },
      cheque: (x) => {
        fx.deficit(x, 0.15);
        fx.appr(x, 1);
        return 'Un chèque de 100 € pour 10 millions de ménages.';
      },
      rien: (x) => {
        fx.appr(x, -5);
        fx.tension(x, 15);
        return 'La colère monte. Des blocages éclatent.';
      },
    },
  },
  {
    id: 'attentat', who: 'chef', w: 0.6, cd: 120,
    make: (x) => {
      const where = city(x);
      return {
        from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: `Attentat à ${where}`,
        body: `Une attaque terroriste a fait ${R.int(2, 14)} morts à ${where}. Le pays est sous le choc.`,
        choices: [ch('unite', 'Allocution pour l\'unité nationale', 'Unité'), ch('fermete', 'Discours de guerre et mesures fortes', 'Fermeté'), ch('urgence', 'Décréter l\'état d\'urgence', 'Exception')],
        urgent: true,
      };
    },
    res: {
      unite: (x) => {
        fx.appr(x, 4);
        return 'Le pays se rassemble autour de toi.';
      },
      fermete: (x) => {
        fx.appr(x, 3);
        fx.seg(x, { retraites: 3, artisans: 2, jeunes: -2 });
        return 'Ton discours martial rassure une partie du pays.';
      },
      urgence: (x) => {
        fx.appr(x, 2);
        fx.demo(x, -3);
        fx.stab(x, 3);
        return 'L\'état d\'urgence est décrété pour trois mois.';
      },
    },
  },
  {
    id: 'ministre_scandale', who: 'chef', w: 1.2, cd: 45,
    cond: (x) => !!x.gov && x.gov.ministers.length > 0,
    make: (x) => {
      const m = R.pickW(x.gov!.ministers, (mm) => 100 - (x.s.pols[mm.polId]?.stats.integrite ?? 50));
      const p = x.s.pols[m.polId];
      const what = R.pick(['des notes de frais injustifiées', 'un conflit d\'intérêts avec une entreprise du CAC 40', 'des propos sexistes enregistrés', 'un appartement de fonction loué à un proche', 'des cadeaux d\'un lobby']);
      return {
        from: 'conseiller', role: 'Secrétaire général·e', subject: `Scandale : ${p.name} (${m.portfolio})`,
        body: `La presse révèle que ${p.name}, ministre (${m.portfolio}), est mis·e en cause pour ${what}.\n\nCompétence : ${p.stats.competence}. Loyauté envers toi : ${loyaltyRange(x, p)}.`,
        choices: [ch('limoger', 'Le/la limoger', 'Exemplarité'), ch('soutenir', 'Le/la soutenir publiquement', 'Loyauté'), ch('enquete', 'Attendre la justice', 'Prudence')],
        urgent: true,
        p: { id: p.id, pf: m.portfolio },
      };
    },
    res: {
      limoger: (x, p) => {
        replaceMinister(x, p.pf);
        fx.appr(x, 1);
        fx.cred(x, 2);
        return `${x.s.pols[p.id].name} est remplacé·e. Tu montres que tu ne couvres personne.`;
      },
      soutenir: (x, p) => {
        x.s.pols[p.id].stats.loyaute = clamp(x.s.pols[p.id].stats.loyaute + 15, 0, 100);
        fx.appr(x, -3);
        return 'Ton ministre t\'en sera reconnaissant·e. L\'opinion beaucoup moins.';
      },
      enquete: (x) => {
        fx.appr(x, -1);
        return 'Tu temporises.';
      },
    },
  },
  {
    id: 'trahison', who: 'chef', w: 1.5, cd: 60,
    cond: (x) => !!x.gov && x.c.approval < 40,
    make: (x) => {
      const cands = [x.gov!.pmId, ...x.gov!.ministers.map((m) => m.polId)].filter(Boolean).map((id) => x.s.pols[id!]).filter((p) => p && p.stats.ambition > 65 && p.stats.loyaute < 55);
      if (!cands.length) return null;
      const p = R.pick(cands);
      const isPm = p.id === x.gov!.pmId;
      return {
        from: 'conseiller', role: 'Conseiller·e spécial·e', subject: `${p.name} te poignarde dans le dos`,
        body: `${p.name}${isPm ? ', ton Premier ministre,' : ''} a déclaré en off qu'il/elle « est prêt·e » pour la suite et critique tes choix. Ses proches organisent un dîner avec des parlementaires.\n\nAmbition : ${p.stats.ambition}. Loyauté : ${loyaltyRange(x, p)}.`,
        choices: [ch('virer', isPm ? 'Le/la remplacer à Matignon' : 'Le/la virer du gouvernement', 'Autorité'), ch('recadrer', 'Le/la recadrer en tête-à-tête', 'Discrétion', 1), ch('promouvoir', 'Lui donner plus de pouvoir', 'Neutraliser')],
        urgent: true,
        p: { id: p.id, isPm },
      };
    },
    res: {
      virer: (x, p) => {
        const traitor = x.s.pols[p.id];
        if (p.isPm) {
          const pool = Object.values(x.s.pols).filter((q) => q.countryId === x.c.id && q.partyId === x.me.partyId && !q.playerId && q.id !== p.id && !x.gov!.ministers.some((m) => m.polId === q.id));
          const np = pool.sort((a, b) => b.stats.loyaute - a.stats.loyaute)[0];
          if (np) {
            x.gov!.pmId = np.id;
            np.role = 'Premier ministre';
          }
        } else {
          const m = x.gov!.ministers.find((mm) => mm.polId === p.id);
          if (m) replaceMinister(x, m.portfolio);
        }
        traitor.role = 'Opposant·e interne';
        fx.appr(x, -1);
        schedule(x.s, x.pl, 'revanche', R.int(30, 90), { id: p.id });
        return `${traitor.name} quitte le gouvernement. Il/elle prépare sa revanche…`;
      },
      recadrer: (x, p) => {
        const q = x.s.pols[p.id];
        if (R.chance(x.me.stats.charisme / 120)) {
          q.stats.loyaute = clamp(q.stats.loyaute + 12, 0, 100);
          return 'Le tête-à-tête est glacial, mais efficace.';
        }
        q.stats.loyaute = clamp(q.stats.loyaute - 8, 0, 100);
        return 'Il/elle sort de ton bureau encore plus remonté·e.';
      },
      promouvoir: (x, p) => {
        const q = x.s.pols[p.id];
        q.stats.loyaute = clamp(q.stats.loyaute + 6, 0, 100);
        q.notoriete = clamp(q.notoriete + 5, 0, 100);
        return 'Tu achètes la paix. Pour combien de temps ?';
      },
    },
  },
  {
    id: 'revanche', who: 'chef', w: 0, cd: 0, followup: true,
    make: (x, p) => {
      const q = x.s.pols[p.id];
      if (!q) return null;
      fx.appr(x, -2);
      addNews(x.s, x.c.id, `${q.name} lance son propre mouvement et attaque ${x.me.name}`, 'politique', undefined, 'neg');
      return { from: 'conseiller', role: 'Conseiller·e spécial·e', subject: `${q.name} entre en dissidence`, body: `${q.name} lance son mouvement, avec quelques parlementaires de ta majorité. Ta base se fragmente.` };
    },
  },
  {
    id: 'motion_censure', who: 'chef', w: 1.2, cd: 50,
    cond: (x) => x.c.id === '250' && !!x.gov,
    make: () => ({
      from: 'conseiller', role: 'Ministre des Relations avec le Parlement', subject: 'L\'opposition dépose une motion de censure',
      body: 'Plusieurs groupes déposent une motion de censure contre le gouvernement. Vote dans 48 heures.',
      choices: [ch('negocier', 'Négocier avec les groupes charnières', 'Compromis', 1), ch('defier', 'Défier l\'opposition', 'Fermeté'), ch('menacer', 'Menacer de dissoudre', 'Bluff')],
      urgent: true,
    }),
    res: {
      negocier: (x) => {
        fx.deficit(x, 0.1);
        return 'Les groupes charnières s\'abstiennent en échange de concessions. La motion est rejetée.';
      },
      defier: (x) => {
        if (R.chance(0.3)) {
          const g = x.gov!;
          const pmName = g.pmId ? x.s.pols[g.pmId].name : '';
          g.pmId = undefined;
          addNews(x.s, '250', `Motion de censure adoptée : le gouvernement ${last(pmName)} tombe`, 'institutions', 'franceinfo', 'neg');
          fx.appr(x, -4);
          return 'La motion est ADOPTÉE. Ton gouvernement tombe : nomme un nouveau Premier ministre dans l\'onglet Gouvernement.';
        }
        fx.appr(x, 1);
        return 'La motion échoue de quelques voix. Tu sors renforcé·e.';
      },
      menacer: (x) => {
        if (R.chance(0.6)) return 'Ta menace fait reculer les hésitants. Motion rejetée.';
        fx.cred(x, -2);
        return 'Personne ne te croit. La motion est rejetée de justesse, mais tu as perdu en crédibilité.';
      },
    },
  },
  {
    id: 'sommet', who: 'chef', w: 1.2, cd: 45,
    make: (x) => {
      const what = R.pick(['le sommet du G7', 'le Conseil européen', 'le sommet de l\'OTAN', 'le G20', 'un sommet sur l\'IA', 'la COP']);
      return {
        from: 'conseiller', role: 'Ministre des Affaires étrangères', subject: `${what.charAt(0).toUpperCase() + what.slice(1)}`,
        body: `Tu pars pour ${what}. Au menu : Ukraine, Ormuz, droits de douane américains. Quelle ligne adopter ?`,
        choices: [ch('dure', 'Ligne dure, défendre nos intérêts', 'Souveraineté', 1), ch('conciliant', 'Jouer collectif', 'Multilatéralisme', 1), ch('absent', 'Envoyer le ministre')],
        p: { what },
      };
    },
    res: {
      dure: (x) => {
        fx.seg(x, { ouvriers: 1, retraites: 1 });
        fx.appr(x, 1);
        return 'Tu claques la porte d\'une réunion. Effet garanti dans les médias nationaux.';
      },
      conciliant: (x) => {
        fx.growth(x, 0.1);
        fx.cred(x, 2);
        return 'Accord obtenu sur plusieurs dossiers. Tu gagnes en stature internationale.';
      },
      absent: (x) => {
        fx.cred(x, -1);
        return 'Ton absence est remarquée.';
      },
    },
  },
  {
    id: 'ukraine_aide', who: 'chef', w: 1, cd: 60,
    cond: (x) => x.c.bloc === 'UE' || x.c.bloc === 'OTAN',
    make: () => ({
      from: 'conseiller', role: 'Ministre des Armées', subject: 'Kyiv demande des missiles longue portée',
      body: 'Volodymyr Zelensky demande des missiles et des systèmes de défense aérienne. Moscou menace de « conséquences ».',
      choices: [ch('oui', 'Livrer', 'Soutien'), ch('partiel', 'Livrer une partie', 'Équilibre'), ch('non', 'Refuser', 'Prudence')],
    }),
    res: {
      oui: (x) => {
        fx.deficit(x, 0.1);
        fx.seg(x, { cadres: 2, retraites: 1, ouvriers: -1 });
        return 'Les missiles partent. Kyiv te remercie, Moscou convoque ton ambassadeur.';
      },
      partiel: () => 'Compromis : quelques systèmes défensifs.',
      non: (x) => {
        fx.seg(x, { ouvriers: 1, cadres: -2 });
        return 'Tu refuses. Tes partenaires européens sont déçus.';
      },
    },
  },
  {
    id: 'armement', who: 'chef', w: 0.9, cd: 90,
    cond: (x) => x.c.military > 50,
    make: (x) => {
      const buyers = Object.values(x.s.countries).filter((c) => c.gdp > 100 && c.id !== x.c.id && !c.atWar.includes(x.c.id));
      const b = R.pick(buyers);
      return {
        from: 'conseiller', role: 'Ministre des Armées', subject: `${b.name} veut acheter des avions de combat`,
        body: `${b.name} (démocratie ${b.democracy}/100) veut un contrat d'armement de ${R.int(5, 18)} milliards. Des ONG dénoncent ${b.democracy < 40 ? 'un régime autoritaire' : 'le risque d\'escalade régionale'}.`,
        choices: [ch('oui', 'Signer le contrat', 'Industrie'), ch('non', 'Refuser', 'Éthique')],
        p: { b: b.id },
      };
    },
    res: {
      oui: (x, p) => {
        fx.growth(x, 0.15);
        const b = x.s.countries[p.b];
        if (b.democracy < 40) fx.seg(x, { jeunes: -2, cadres: -1 });
        return 'Contrat signé : des milliers d\'emplois sécurisés.';
      },
      non: (x) => {
        fx.seg(x, { jeunes: 1 });
        return 'Tu refuses. L\'industrie de défense grince.';
      },
    },
  },
  {
    id: 'cyber', who: 'chef', w: 0.9, cd: 70,
    make: (x) => {
      const target = R.pick(['des hôpitaux', 'le réseau électrique', 'les sites des ministères', 'une grande banque', 'les aéroports']);
      const who = R.pick(['un groupe lié à la Russie', 'des hackers liés à l\'Iran', 'un groupe soupçonné d\'agir pour la Chine', 'un groupe criminel inconnu']);
      return {
        from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: `Cyberattaque massive : ${target}`,
        body: `${target.charAt(0).toUpperCase() + target.slice(1)} sont paralysés par une cyberattaque. Les services pointent ${who}.`,
        choices: [ch('riposte', 'Riposte cyber offensive', 'Riposte'), ch('sanctions', 'Sanctions et expulsion de diplomates', 'Diplomatie'), ch('discret', 'Réparer discrètement', 'Prudence')],
        urgent: true,
      };
    },
    res: {
      riposte: (x) => {
        x.s.world.tension = clamp(x.s.world.tension + 3, 0, 100);
        fx.appr(x, 1);
        return 'Ta riposte est discrète mais sévère.';
      },
      sanctions: (x) => {
        fx.appr(x, 1);
        return 'Les diplomates sont expulsés.';
      },
      discret: (x) => {
        fx.appr(x, -1);
        return 'Les systèmes sont réparés en quelques jours.';
      },
    },
  },
  {
    id: 'coup_partenaire', who: 'chef', w: 0.6, cd: 120,
    make: (x) => {
      const opts = Object.values(x.s.countries).filter((c) => c.region === 'Afrique' && c.democracy > 25);
      if (!opts.length) return null;
      const c = R.pick(opts);
      return {
        from: 'conseiller', role: 'Ministre des Affaires étrangères', subject: `Coup d'État en ${c.name}`,
        body: `Des militaires ont pris le pouvoir en ${c.name}. Des ressortissants de ${x.c.name} sont sur place.`,
        choices: [ch('condamner', 'Condamner et suspendre l\'aide', 'Principes'), ch('evacuer', 'Évacuer nos ressortissants', 'Prudence'), ch('dialogue', 'Dialoguer avec la junte', 'Réalisme')],
        p: { c: c.id },
      };
    },
    res: {
      condamner: (x, p) => {
        const c = x.s.countries[p.c];
        c.regime = 'junte';
        c.democracy = Math.min(c.democracy, 12);
        return 'Ta condamnation est relayée par l\'Union africaine.';
      },
      evacuer: (x) => {
        fx.appr(x, 1);
        return 'Évacuation réussie.';
      },
      dialogue: (x) => {
        fx.cred(x, -1);
        return 'On t\'accuse de cynisme, mais tu gardes un pied dans le pays.';
      },
    },
  },
  {
    id: 'agri_blocage', who: 'chef', w: 1, cd: 80,
    cond: (x) => x.c.id === '250',
    make: () => ({
      from: 'conseiller', role: 'Ministre de l\'Agriculture', subject: 'Les agriculteurs bloquent les autoroutes',
      body: 'Des milliers de tracteurs bloquent les autoroutes autour de Paris contre le Mercosur et les normes.',
      choices: [ch('ceder', 'Céder sur les normes et le Mercosur', 'Concession'), ch('negocier', 'Négocier', 'Dialogue', 1), ch('ferme', 'Faire dégager les routes', 'Ordre')],
      urgent: true,
    }),
    res: {
      ceder: (x) => {
        fx.seg(x, { agriculteurs: 8, jeunes: -2 });
        fx.deficit(x, 0.1);
        return 'Les tracteurs repartent.';
      },
      negocier: (x) => {
        fx.seg(x, { agriculteurs: 3 });
        return 'Accord partiel.';
      },
      ferme: (x) => {
        fx.seg(x, { agriculteurs: -10, retraites: -1 });
        fx.appr(x, -3);
        return 'Images de tracteurs évacués de force. Le monde rural est furieux.';
      },
    },
  },
  {
    id: 'emeutes', who: 'chef', w: 0.6, cd: 120,
    make: (x) => ({
      from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: 'Émeutes urbaines',
      body: `Après la mort d'un jeune lors d'une intervention policière à ${city(x)}, des émeutes éclatent dans plusieurs villes.`,
      choices: [ch('ferme', 'Fermeté totale', 'Ordre'), ch('apaiser', 'Apaisement et enquête', 'Apaisement'), ch('couvrefeu', 'Couvre-feu national', 'Exception')],
      urgent: true,
    }),
    res: {
      ferme: (x) => {
        fx.seg(x, { retraites: 3, artisans: 2, jeunes: -5 });
        return 'Les émeutes cessent après une semaine.';
      },
      apaiser: (x) => {
        fx.seg(x, { jeunes: 3, retraites: -3 });
        if (R.chance(0.4)) {
          fx.appr(x, -3);
          return 'Les violences continuent. On te reproche ta faiblesse.';
        }
        return 'Le calme revient progressivement.';
      },
      couvrefeu: (x) => {
        fx.demo(x, -2);
        fx.stab(x, 2);
        return 'Couvre-feu dans 200 communes.';
      },
    },
  },
  {
    id: 'tech', who: 'chef', w: 1, cd: 70,
    make: () => {
      const what = R.pick(['une start-up nationale annonce une IA de niveau mondial', 'un laboratoire public réussit une percée dans la fusion nucléaire', 'une entreprise propose une méga-usine de batteries', 'des chercheurs découvrent un traitement prometteur contre Alzheimer']);
      return {
        from: 'conseiller', role: 'Ministre de l\'Économie', subject: 'Avancée technologique',
        body: `${what.charAt(0).toUpperCase() + what.slice(1)}. Il faut des financements publics pour passer à l'échelle.`,
        choices: [ch('investir', 'Investir 5 milliards', 'Innovation'), ch('prive', 'Laisser le privé financer', 'Libéral'), ch('reguler', 'Encadrer d\'abord', 'Prudence')],
      };
    },
    res: {
      investir: (x) => {
        fx.deficit(x, 0.15);
        fx.growth(x, 0.25);
        x.c.tech = clamp(x.c.tech + 3, 0, 100);
        return 'Le projet devient un symbole national.';
      },
      prive: (x) => {
        if (R.chance(0.4)) return 'Un fonds américain rachète la pépite. La polémique enfle.';
        fx.growth(x, 0.1);
        return 'Des investisseurs privés prennent le relais.';
      },
      reguler: () => 'Tu prends le temps. Les concurrents avancent.',
    },
  },
  {
    id: 'usine', who: 'chef', w: 1, cd: 60,
    make: (x) => ({
      from: 'conseiller', role: 'Ministre de l\'Industrie', subject: `Fermeture d'usine à ${city(x)}`,
      body: `Un groupe international annonce la fermeture de son usine : ${R.int(400, 2500)} emplois menacés. Les salariés bloquent le site.`,
      choices: [ch('nationaliser', 'Nationalisation temporaire', 'État stratège'), ch('aide', 'Aide publique pour un repreneur', 'Compromis'), ch('rien', 'Laisser faire le marché', 'Libéral')],
    }),
    res: {
      nationaliser: (x) => {
        fx.deficit(x, 0.1);
        fx.seg(x, { ouvriers: 4, employes: 2, artisans: -2 });
        return 'L\'État reprend l\'usine. Les marchés tiquent.';
      },
      aide: (x) => {
        if (R.chance(0.6)) {
          fx.appr(x, 1);
          return 'Un repreneur est trouvé. 80 % des emplois sauvés.';
        }
        fx.appr(x, -1);
        return 'Le repreneur se retire au dernier moment.';
      },
      rien: (x) => {
        fx.seg(x, { ouvriers: -4, artisans: 1 });
        return 'L\'usine ferme. Images de salariés en larmes au 20h.';
      },
    },
  },
  {
    id: 'victoire', who: 'chef', w: 0.8, cd: 90,
    make: (x) => {
      const what = R.pick(['l\'équipe nationale de football', 'l\'équipe de rugby', 'l\'équipe de handball', 'une star du tennis', 'le relais olympique']);
      return {
        from: 'dircom', role: 'Directeur·rice de la com', subject: `Victoire historique de ${what}`,
        body: `${what.charAt(0).toUpperCase() + what.slice(1)} remporte un titre majeur. Le pays est en liesse.`,
        choices: [ch('reception', 'Grande réception au palais présidentiel', 'Com'), ch('tweet', 'Un message de félicitations')],
      };
    },
    res: {
      reception: (x) => {
        fx.appr(x, 3);
        return 'Les photos avec les champions font le tour du monde.';
      },
      tweet: (x) => {
        fx.appr(x, 1);
        return 'Ton message est très partagé.';
      },
    },
  },
  {
    id: 'migrants', who: 'chef', w: 0.9, cd: 70,
    cond: (x) => x.c.region === 'Europe',
    make: () => ({
      from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: 'Naufrage meurtrier',
      body: 'Un naufrage fait des dizaines de morts. Les arrivées irrégulières sont en forte hausse. L\'opinion est divisée.',
      choices: [ch('accueil', 'Accueil humanitaire', 'Humanisme'), ch('fermete', 'Renforcer les contrôles aux frontières', 'Fermeté'), ch('europe', 'Exiger une réponse européenne', 'Europe')],
    }),
    res: {
      accueil: (x) => {
        fx.seg(x, { jeunes: 3, cadres: 2, retraites: -3, ouvriers: -3 });
        return 'Tu ouvres des places d\'hébergement.';
      },
      fermete: (x) => {
        fx.seg(x, { retraites: 3, ouvriers: 3, jeunes: -3 });
        return 'Les contrôles sont renforcés.';
      },
      europe: (x) => {
        fx.cred(x, 1);
        return 'Bruxelles promet une réunion d\'urgence.';
      },
    },
  },
  // ---------------- DÉMOCRATIE / DICTATURE ----------------
  {
    id: 'resistance', who: 'chef', w: 3, cd: 30,
    cond: (x) => x.c.democracy < 55,
    make: (x) => ({
      from: 'conseiller', role: 'Ministre de l\'Intérieur', subject: 'Manifestation géante pour la démocratie',
      body: `${R.int(200, 900)} 000 personnes défilent contre ta « dérive autoritaire ». Démocratie : ${Math.round(x.c.democracy)}/100.`,
      choices: [ch('reprimer', 'Réprimer', 'Répression'), ch('ceder', 'Faire un geste d\'apaisement', 'Recul'), ch('ignorer', 'Ignorer')],
      urgent: true,
    }),
    res: {
      reprimer: (x) => {
        fx.demo(x, -5);
        fx.stab(x, R.chance(0.5) ? 3 : -6);
        fx.appr(x, -3);
        addNews(x.s, x.c.id, `${x.c.name} : la police charge les manifestants, l'ONU s'inquiète`, 'monde', 'Reuters', 'neg');
        return 'Les manifestants sont dispersés. Les images choquent le monde.';
      },
      ceder: (x) => {
        fx.demo(x, 3);
        fx.cred(x, -2);
        return 'Tu lâches du lest. Ton camp te trouve faible.';
      },
      ignorer: (x) => {
        fx.stab(x, -3);
        return 'Le mouvement continue.';
      },
    },
  },
  {
    id: 'sanctions_ue', who: 'chef', w: 3, cd: 90,
    cond: (x) => x.c.bloc === 'UE' && x.c.democracy < 58,
    make: () => ({
      from: 'conseiller', role: 'Ministre des Affaires étrangères', subject: 'L\'UE lance la procédure de l\'article 7',
      body: 'La Commission européenne estime que l\'État de droit est menacé et propose de suspendre tes droits de vote au Conseil et de geler des fonds européens.',
      choices: [ch('reculer', 'Reculer et rassurer Bruxelles', 'Apaisement'), ch('defier', 'Défier Bruxelles', 'Souveraineté')],
      urgent: true,
    }),
    res: {
      reculer: (x) => {
        fx.demo(x, 5);
        return 'Bruxelles suspend la procédure.';
      },
      defier: (x) => {
        fx.growth(x, -0.3);
        fx.seg(x, { ouvriers: 2, retraites: 1, cadres: -4 });
        return 'Les fonds européens sont gelés. Ta base applaudit.';
      },
    },
  },
  {
    id: 'armee', who: 'chef', w: 3, cd: 60,
    cond: (x) => x.c.democracy < 42 && x.c.stability < 45,
    make: () => ({
      from: 'conseiller', role: 'Chef d\'état-major', subject: 'Malaise dans l\'armée',
      body: 'Des généraux se réunissent en secret. Les services de renseignement parlent d\'un risque de putsch.',
      choices: [ch('purger', 'Purger l\'état-major', 'Purge'), ch('budget', 'Augmenter fortement la solde et le budget', 'Achat'), ch('ignorer', 'Ignorer les rumeurs', 'Risqué')],
      urgent: true,
    }),
    res: {
      purger: (x) => {
        fx.demo(x, -3);
        if (R.chance(0.25)) schedule(x.s, x.pl, 'putsch', R.int(3, 15));
        return 'Vingt généraux sont limogés.';
      },
      budget: (x) => {
        fx.deficit(x, 0.4);
        return 'L\'armée est rassurée… pour l\'instant.';
      },
      ignorer: (x) => {
        if (R.chance(0.45)) schedule(x.s, x.pl, 'putsch', R.int(3, 20));
        return 'Tu ne fais rien.';
      },
    },
  },
  {
    id: 'putsch', who: 'chef', w: 0, cd: 0, followup: true,
    make: () => ({
      from: 'conseiller', role: 'Garde présidentielle', subject: 'TENTATIVE DE COUP D\'ÉTAT',
      body: 'Des blindés encerclent le palais présidentiel. La télévision nationale est occupée.',
      choices: [ch('resister', 'Résister et appeler le peuple', 'Courage'), ch('fuir', 'Fuir à l\'étranger', 'Exil')],
      urgent: true,
    }),
    res: {
      resister: (x) => {
        if (R.chance(0.35 + x.c.approval / 200)) {
          fx.appr(x, 8);
          fx.stab(x, 5);
          return 'Le peuple descend dans la rue, les putschistes se rendent. Tu sors grandi·e.';
        }
        losePower(x, 'Renversé·e par un coup d\'État');
        return 'Le coup réussit. Tu es arrêté·e.';
      },
      fuir: (x) => {
        losePower(x, 'En exil après un coup d\'État');
        return 'Tu t\'envoles vers l\'exil.';
      },
    },
  },
];

export const TPL_BY_ID: Record<string, Tpl> = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

/** Ajoute des modèles d'événements venant d'autres fichiers (tentations, calendrier…). */
export function registerTemplates(list: Tpl[]) {
  for (const t of list) {
    if (TPL_BY_ID[t.id]) continue;
    TEMPLATES.push(t);
    TPL_BY_ID[t.id] = t;
  }
}

// ---------- utilitaires ----------
function loyaltyRange(x: Ctx, p: Politician) {
  const k = x.pl.knowledge[p.id] ?? 20;
  const w = Math.round((100 - k) / 3);
  const lo = clamp(p.stats.loyaute - w + R.int(-3, 3), 0, 100);
  return w <= 3 ? String(p.stats.loyaute) : `${lo}–${clamp(lo + w * 2, 0, 100)}`;
}

function replaceMinister(x: Ctx, portfolio: string) {
  const g = x.gov!;
  const m = g.ministers.find((mm) => mm.portfolio === portfolio);
  if (!m) return;
  const old = x.s.pols[m.polId];
  if (old) old.role = 'Ancien·ne ministre';
  const gender = R.chance(0.45) ? 'F' : 'H';
  const id = uid(x.s, 'min');
  x.s.pols[id] = { ...old, id, name: genName(R, gender, x.c.id === '250' ? 'France' : x.c.region), gender, real: false, role: `Ministre (${portfolio})`, stats: { charisme: R.int(30, 70), eloquence: R.int(30, 70), competence: R.int(40, 80), integrite: R.int(40, 90), ambition: R.int(30, 80), loyaute: R.int(45, 90), imprevisibilite: R.int(5, 50), reseau: R.int(20, 60) }, notoriete: R.int(5, 25), skeletons: [], mandates: [], playerId: undefined } as Politician;
  m.polId = id;
}

function moveSeat(s: GameState, c: Country, fromParty: string, toParty: string) {
  const ch = c.chambers[0];
  if (!ch) return;
  const from = ch.groups.find((g) => g.partyIds.includes(fromParty) && g.seats > 0);
  if (!from) return;
  let to = ch.groups.find((g) => g.partyIds.includes(toParty));
  if (!to) {
    const p = s.parties[toParty];
    to = { id: toParty, name: p.name, short: p.short, color: p.color, seats: 0, ideo: { ...p.ideo }, partyIds: [toParty] };
    ch.groups.push(to);
  }
  from.seats--;
  to.seats++;
}

function exposeSkeleton(x: Ctx, skId: string, media: string, mult = 1) {
  const sk = x.me.skeletons.find((k) => k.id === skId);
  if (!sk) return;
  sk.exposed = true;
  fx.symp(x, -sk.severity * 2 * mult);
  fx.cred(x, -sk.severity * 1.5 * mult);
  fx.mom(x, -0.02 * sk.severity * mult);
  fx.news(x, `Révélations de ${media} : ${x.me.name} — ${sk.label.toLowerCase()}`, 'neg', media);
}

export function losePower(x: Ctx, reason: string) {
  const c = x.c;
  const g = 'H';
  const id = uid(x.s, 'junte');
  x.s.pols[id] = { ...x.me, id, name: `Général ${genName(R, g, c.id === '250' ? 'France' : c.region).split(' ').slice(-1)[0]}`, real: false, playerId: undefined, role: 'Chef de la junte', skeletons: [], traits: [] };
  c.leaderId = id;
  c.leader = x.s.pols[id].name;
  c.regime = 'junte';
  delete x.s.govs[c.id];
  x.pl.mode = 'carriere';
  x.pl.gameOver = { reason, day: x.s.day };
  x.me.role = reason;
  logPl(x.s, x.pl, reason);
}

export function ctxOf(s: GameState, pl: Player): Ctx {
  const me = s.pols[pl.polId];
  const c = s.countries[pl.countryId];
  const chef = isHeadOfState(s, pl);
  return { s, pl, me, party: pl.partyId ? s.parties[pl.partyId] ?? null : null, c, gov: s.govs[c.id], chef };
}

/** Crochets du metteur en scène (2E-01), des saisons (2E-02) et du rythme (2E-14). */
export const RATE_HOOKS: ((s: GameState, pl: Player, rate: number) => number)[] = [];
export const WEIGHT_HOOKS: ((s: GameState, pl: Player, t: Tpl, w: number) => number)[] = [];
/** Crochets appelés à chaque événement envoyé (sujets qui bougent, etc.). */
export const DELIVER_HOOKS: ((s: GameState, pl: Player, tplId: string) => void)[] = [];
/** Réponses spéciales enregistrées par d'autres modules (ex. « _pacte »). */
export const SPECIAL_HOOKS: Record<string, (s: GameState, pl: Player, choiceId: string, p: Record<string, any>) => string> = {};

function deliver(s: GameState, pl: Player, t: Tpl, p: Record<string, any>) {
  const x = ctxOf(s, pl);
  const spec = t.make(x, p);
  if (!spec) return false;
  const from = spec.from === 'dircom' ? pl.staff.dircom : spec.from === 'secretaire' ? pl.staff.secretaire : spec.from === 'tresorier' ? pl.staff.tresorier : spec.from === 'conseiller' ? pl.staff.conseiller : spec.from ?? pl.staff.secretaire;
  sendMsg(s, pl, {
    kind: 'event', from, role: spec.role ?? '', subject: spec.subject, body: spec.body, choices: spec.choices, urgent: spec.urgent || !!spec.choices, expires: spec.choices ? s.day + 6 : undefined,
    ref: { tpl: t.id, p: spec.p ?? p },
  });
  s.cooldowns[pl.id + ':' + t.id] = s.day;
  for (const h of DELIVER_HOOKS) h(s, pl, t.id);
  return true;
}

/** Tirage quotidien des événements pour chaque joueur. */
export function dailyEvents(s: GameState) {
  // suites programmées
  const due = s.scheduled.filter((e) => e.day <= s.day);
  s.scheduled = s.scheduled.filter((e) => e.day > s.day);
  for (const e of due) {
    const pl = s.players.find((p) => p.id === e.playerId);
    const t = TPL_BY_ID[e.tpl];
    if (pl && t && !pl.gameOver) deliver(s, pl, t, e.p);
  }
  for (const pl of s.players) {
    if (pl.gameOver) continue;
    const x = ctxOf(s, pl);
    // expiration : choix par défaut
    for (const m of pl.inbox) {
      if (m.choices && !m.resolved && m.expires !== undefined && m.expires <= s.day) {
        resolveChoice(s, pl, m.id, m.choices[m.choices.length - 1].id, true);
      }
    }
    let rate = x.chef ? 0.42 : 0.34;
    for (const h of RATE_HOOKS) rate = h(s, pl, rate);
    if (!R.chance(rate)) continue;
    const pool = TEMPLATES.filter((t) => {
      if (t.followup || t.w <= 0) return false;
      if (t.who === 'chef' && !x.chef) return false;
      if (t.who === 'candidat' && x.chef) return false;
      const last = s.cooldowns[pl.id + ':' + t.id];
      if (last !== undefined && s.day - last < t.cd) return false;
      try {
        return !t.cond || t.cond(x);
      } catch {
        return false;
      }
    });
    // seuls les événements qui ont un poids peuvent tomber (un métier ne reçoit pas ceux des politiques)
    const weighted = pool.map((z) => [z, WEIGHT_HOOKS.reduce((w, h) => h(s, pl, z, w), z.w)] as const).filter(([, w]) => w > 0);
    if (!weighted.length) continue;
    for (let tries = 0; tries < 3; tries++) {
      const [t] = R.pickW(weighted, (z) => z[1]);
      if (deliver(s, pl, t, {})) break;
    }
  }
}

/** Le joueur choisit une option dans un message. */
export function resolveChoice(s: GameState, pl: Player, msgId: string, choiceId: string, auto = false): string | null {
  const m = pl.inbox.find((x) => x.id === msgId);
  if (!m || m.resolved || !m.choices) return null;
  const choice = m.choices.find((c) => c.id === choiceId);
  if (!choice) return null;
  if (!auto && choice.cost && pl.creneaux < choice.cost) return null;
  if (!auto && choice.cost) pl.creneaux -= choice.cost;
  const x = ctxOf(s, pl);
  if (choice.money) fx.money(x, -choice.money);
  let out = '';
  const tplId = m.ref?.tpl ?? '';
  if (tplId.startsWith('_')) out = specialChoice(s, pl, tplId, choiceId, m.ref?.p ?? {});
  else {
    const t = TPL_BY_ID[tplId];
    const fn = t?.res?.[choiceId];
    out = fn ? fn(x, m.ref?.p ?? {}) : '';
  }
  m.resolved = choiceId;
  m.outcome = (auto ? '(Sans réponse de ta part, ton équipe a tranché.) ' : '') + (out || 'C\'est noté.');
  m.read = true;
  logPl(s, pl, `${m.subject} → ${choice.label}`);
  return m.outcome;
}

function specialChoice(s: GameState, pl: Player, tpl: string, choiceId: string, p: Record<string, any>): string {
  if (SPECIAL_HOOKS[tpl]) return SPECIAL_HOOKS[tpl](s, pl, choiceId, p);
  if (tpl === '_endorse') {
    if (choiceId.startsWith('end_')) {
      const id = choiceId.slice(4);
      const c = s.fr.pres.candidates.find((k) => k.polId === id);
      const myScore = s.fr.pres.r1?.[pl.polId] ?? pollOf(s, pl.polId);
      if (c) c.momentum += (myScore / 100) * 0.8 + 0.02;
      addNews(s, '250', `${s.pols[pl.polId].name} appelle à voter pour ${s.pols[id].name}`, 'election');
      return `Tu appelles tes électeurs à voter pour ${s.pols[id].name}.`;
    }
    return 'Tu ne donnes aucune consigne de vote.';
  }
  if (tpl === '_dissolution') {
    if (choiceId === 'dissoudre') {
      const c = s.countries[pl.countryId];
      const d = new Date(Date.parse(s.start) + (s.day + 35) * 86400000);
      c.nextElection = d.toISOString().slice(0, 10);
      c.electionType = 'Législatives';
      if (s.govs[c.id]) s.govs[c.id].lastDissolution = s.day;
      addNews(s, c.id, `Dissolution : législatives anticipées le ${fmtDay(s, s.day + 35)}`, 'institutions');
      return 'L\'Assemblée est dissoute. Législatives dans cinq semaines : fais campagne !';
    }
    return 'Tu gouverneras avec l\'Assemblée actuelle. Il faudra négocier chaque texte.';
  }
  if (tpl === '_elect') {
    const c = s.countries[pl.countryId];
    if (choiceId === 'truquer') {
      pl.flags.fraud = 1;
      return 'Les préfets et la commission électorale ont reçu leurs consignes…';
    }
    if (choiceId === 'reporter') {
      c.democracy = clamp(c.democracy - 20, 0, 100);
      c.stability = clamp(c.stability - 8, 0, 100);
      c.nextElection = new Date(Date.parse(s.start) + (s.day + 365) * 86400000).toISOString().slice(0, 10);
      addNews(s, c.id, `${c.name} : les élections sont reportées d'un an`, 'monde', 'Reuters', 'neg');
      return 'Les élections sont reportées d\'un an « en raison des circonstances exceptionnelles ».';
    }
    return 'Le scrutin se déroulera normalement.';
  }
  if (tpl === '_investiture') {
    const party = pl.partyId ? s.parties[pl.partyId] : null;
    if (choiceId === 'stars') {
      pl.flags.investiture = 2;
      if (party) party.cohesion = clamp(party.cohesion - 3, 0, 100);
      return 'Tes stars locales partent en campagne. Quelques fidèles écartés grognent.';
    }
    if (choiceId === 'parachutes') {
      pl.flags.investiture = 3;
      return 'Tu parachutes des candidats. Pas cher, mais les fédérations locales râlent.';
    }
    pl.flags.investiture = 1;
    if (party) party.cohesion = clamp(party.cohesion + 5, 0, 100);
    if (choiceId.startsWith('ally_')) {
      pl.ally = choiceId.slice(5);
      addNews(s, '250', `Accord de désistement entre ${party?.short} et ${s.parties[pl.ally]?.short} pour les législatives`, 'election');
      return `Accord signé avec ${s.parties[pl.ally]?.short} : dans chaque circonscription, le moins bien placé des deux se retire.`;
    }
    return 'Tu investis des fidèles. Le parti fait bloc.';
  }
  if (tpl === '_cumul') {
    const me = s.pols[pl.polId];
    if (choiceId === 'depute') {
      me.mandates = me.mandates.filter((m) => !m.startsWith('maire:'));
      return 'Tu quittes la mairie pour l\'Assemblée.';
    }
    me.mandates = me.mandates.filter((m) => m !== 'depute');
    return 'Tu restes maire et tu laisses ton siège de député·e à ton suppléant.';
  }
  if (tpl === '_p2alliance') {
    const from = s.players.find((x) => x.id === p.from);
    if (choiceId === 'oui') {
      for (const x of s.players) x.flags.alliance = 1;
      if (from) sendMsg(s, from, { kind: 'info', from: s.pols[pl.polId].name, role: 'Réponse de l\'autre joueur', subject: 'Alliance acceptée', body: `${s.pols[pl.polId].name} accepte ton alliance.` });
      return 'Alliance conclue. (Rien ne vous empêche de trahir plus tard…)';
    }
    if (from) sendMsg(s, from, { kind: 'info', from: s.pols[pl.polId].name, role: 'Réponse de l\'autre joueur', subject: 'Alliance refusée', body: `${s.pols[pl.polId].name} refuse ton alliance.` });
    return 'Tu refuses.';
  }
  return '';
}
