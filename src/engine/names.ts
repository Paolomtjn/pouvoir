import type { Rng } from './rng';

const FR_F = ['Camille', 'Léa', 'Manon', 'Chloé', 'Inès', 'Sarah', 'Julie', 'Claire', 'Sophie', 'Nadia', 'Amina', 'Élise', 'Laure', 'Hélène', 'Agathe', 'Yasmine', 'Margaux', 'Pauline', 'Anne', 'Lucie'];
const FR_H = ['Thomas', 'Nicolas', 'Julien', 'Antoine', 'Karim', 'Mehdi', 'Pierre', 'Hugo', 'Louis', 'Maxime', 'Alexandre', 'Yanis', 'Théo', 'Paul', 'Mathieu', 'Olivier', 'Romain', 'Samuel', 'Bastien', 'Rachid'];
const FR_N = ['Martin', 'Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroy', 'Moreau', 'Simon', 'Laurent', 'Lefebvre', 'Michel', 'Garcia', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard', 'André', 'Mercier', 'Dupont', 'Lambert', 'Bonnet', 'François', 'Martinez', 'Benali', 'Haddad', 'Nguyen', 'Diallo', 'Rousseau', 'Faure', 'Chevalier', 'Blanc', 'Guerin', 'Muller', 'Henry', 'Perrin'];

const BY_REGION: Record<string, { f: string[]; h: string[]; n: string[] }> = {
  Europe: { f: ['Anna', 'Maria', 'Elena', 'Katarina', 'Sofia', 'Laura'], h: ['Jan', 'Marco', 'Lukas', 'Pavel', 'Miguel', 'Stefan'], n: ['Novak', 'Rossi', 'Müller', 'Kowalski', 'García', 'Jansen', 'Popescu', 'Horváth'] },
  Amérique: { f: ['María', 'Ana', 'Sarah', 'Jessica', 'Camila', 'Lucía'], h: ['José', 'Carlos', 'John', 'Michael', 'Diego', 'Luis'], n: ['Smith', 'Johnson', 'González', 'Rodríguez', 'Silva', 'Martínez', 'Pérez', 'Brown'] },
  Asie: { f: ['Mei', 'Yuki', 'Priya', 'Aiko', 'Lan', 'Siti'], h: ['Wei', 'Hiroshi', 'Raj', 'Min-jun', 'Arjun', 'Budi'], n: ['Wang', 'Li', 'Tanaka', 'Kim', 'Singh', 'Nguyen', 'Sato', 'Rahman'] },
  'Moyen-Orient': { f: ['Fatima', 'Leila', 'Noor', 'Yasmin', 'Rana', 'Dana'], h: ['Ahmed', 'Omar', 'Ali', 'Youssef', 'Karim', 'Hassan'], n: ['Al-Masri', 'Haddad', 'Khalil', 'Nasser', 'Rahimi', 'Saleh', 'Mansour', 'Aziz'] },
  Afrique: { f: ['Aminata', 'Fatou', 'Grace', 'Ngozi', 'Awa', 'Mariam'], h: ['Moussa', 'Ibrahim', 'Kwame', 'Chinedu', 'Amadou', 'Samuel'], n: ['Diallo', 'Traoré', 'Okafor', 'Mensah', 'Ndiaye', 'Koné', 'Mwangi', 'Banda'] },
  Océanie: { f: ['Olivia', 'Charlotte', 'Mia'], h: ['Jack', 'William', 'Noah'], n: ['Wilson', 'Taylor', 'Walker', 'Thompson'] },
};

/** 2R-07 : les noms générés ne doivent jamais tomber sur une vraie personnalité connue. */
const REAL = new Set(['Pierre Moscovici', 'Nicolas Sarkozy', 'Julien Bayou', 'Paul Martin', 'Pierre Laurent', 'Olivier Faure', 'Antoine Petit', 'Thomas Thévenoud', 'Claire Thomas', 'Sophie Simon', 'Hugo Martin', 'Louis Aliot', 'Laurent Wauquiez', 'Nicolas Dupont', 'Mathieu Lefebvre']);
export function addRealNames(names: string[]) {
  for (const n of names) REAL.add(n);
}
export function genName(R: Rng, g: 'H' | 'F', region = 'France'): string {
  for (let i = 0; i < 6; i++) {
    let n: string;
    if (region === 'France') n = `${R.pick(g === 'F' ? FR_F : FR_H)} ${R.pick(FR_N)}`;
    else {
      const r = BY_REGION[region] ?? BY_REGION.Europe;
      n = `${R.pick(g === 'F' ? r.f : r.h)} ${R.pick(r.n)}`;
    }
    if (!REAL.has(n)) return n;
  }
  return `${R.pick(g === 'F' ? FR_F : FR_H)} ${R.pick(FR_N)}-${R.pick(FR_N)}`;
}
