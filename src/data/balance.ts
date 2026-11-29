// ÉQUILIBRAGE (idée X-04) — les chiffres importants des mécaniques, réunis au même endroit.
// Les valeurs sont dans json/balance.json (idée X-01) : change-les là pour régler le jeu sans fouiller le code.
import data from './json/balance.json';

const { _doc, ...values } = data;
void _doc;
export const BALANCE = values;
