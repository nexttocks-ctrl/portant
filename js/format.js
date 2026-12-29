// Portant : affichage et lecture des montants, des dates et des coefficients (format français).
// Montants en centimes, dates en AAAA-MM-JJ à l'intérieur ; « 12,50 € » et « 28/12/2026 » à l'écran.

const INSECABLE = '\u00A0';
export const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
  'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const estNombre = (x) => typeof x === 'number' && Number.isFinite(x);
const milliers = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, INSECABLE);

/* ----------------------------------------------------------------- Montants */

/** 1250 → « 12,50 € ». Un montant inconnu s'affiche « — ». */
export function montant(centimes, { signe = false } = {}) {
  if (!estNombre(centimes)) return '—';
  const c = Math.round(centimes);
  const absolu = Math.abs(c);
  const prefixe = c < 0 ? '−' : (signe && c > 0 ? '+' : '');
  return `${prefixe}${milliers(Math.floor(absolu / 100))},${String(absolu % 100).padStart(2, '0')}${INSECABLE}€`;
}

/** Sans les centimes quand ils sont à zéro : « 2 000 € ». Pour les axes et les objectifs. */
export function montantRond(centimes) {
  if (!estNombre(centimes)) return '—';
  return centimes % 100 === 0 ? montant(centimes).replace(/,00/, '') : montant(centimes);
}

/** 1250 → « 12,50 » : ce qui apparaît dans un champ de saisie. */
export function montantSaisie(centimes) {
  if (!estNombre(centimes)) return '';
  const c = Math.round(centimes);
  return `${c < 0 ? '-' : ''}${Math.floor(Math.abs(c) / 100)},${String(Math.abs(c) % 100).padStart(2, '0')}`;
}

/**
 * Lit un montant tapé à la main : « 12 », « 12,5 », « 12.50 », « 1 250,00 € ».
 * Renvoie { valeur } en centimes (null si vide) ou { erreur }.
 */
export function lireMontant(texte) {
  const brut = String(texte ?? '').replace(/[\s\u00A0\u202F€]/g, '');
  if (brut === '') return { valeur: null };
  let t = brut;
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '');       // 1.250,00
  else if (/^\d{1,3}(,\d{3})+\.\d+$/.test(t)) t = t.replace(/,/g, '');   // 1,250.00
  t = t.replace(',', '.');
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(t)) return { erreur: 'Écris un montant comme 12,50' };
  if (/\.\d{3}$/.test(t)) return { erreur: 'Deux chiffres après la virgule, comme 12,50' };
  const valeur = Math.round(Number(t) * 100);
  if (valeur > 100000000) return { erreur: 'Ce montant est trop grand' };
  return { valeur };
}

/** Lit un nombre simple (coefficient, pourcentage, jours) : « 2,5 » → 2.5. */
export function lireNombre(texte) {
  const t = String(texte ?? '').replace(/[\s\u00A0\u202F%x×]/gi, '').replace(',', '.');
  if (t === '') return { valeur: null };
  if (!/^\d+(\.\d+)?$/.test(t)) return { erreur: 'Écris un nombre, par exemple 2,5' };
  return { valeur: Number(t) };
}

/* ------------------------------------------------- Coefficients et pourcentages */

export const nombre = (n, decimales = 2) =>
  String(Number(n.toFixed(decimales))).replace('.', ',').replace('-', '−');

/** 2.5 → « x2,5 ». Tronqué au centième : un coefficient n'est jamais affiché plus beau qu'il n'est. */
export function coef(c) {
  if (!estNombre(c)) return '—';
  return `x${nombre(Math.floor(c * 100 + 1e-6) / 100)}`;
}

export const pourcent = (p, decimales = 0) => (estNombre(p) ? `${nombre(p, decimales)}${INSECABLE}%` : '—');

/** 0, 1, 2… avec le bon accord : pluriel(1, 'article') → « 1 article ». */
export const pluriel = (n, mot, motPluriel = `${mot}s`) =>
  `${milliers(n)}${INSECABLE}${n >= 2 ? motPluriel : mot}`;

/* ------------------------------------------------------------------- Dates */

export function aujourdhui(maintenant = new Date()) {
  const deux = (n) => String(n).padStart(2, '0');
  return `${maintenant.getFullYear()}-${deux(maintenant.getMonth() + 1)}-${deux(maintenant.getDate())}`;
}

/** « 2026-12-28 » → « 28/12/2026 ». */
export function dateFr(date) {
  if (!date) return '';
  const [a, m, j] = date.slice(0, 10).split('-');
  return `${j}/${m}/${a}`;
}

export const dateCourte = (date) => dateFr(date).slice(0, 5);

/** Date et heure locales d'un horodatage : « 28/12/2026 à 14:05 ». */
export function dateHeure(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${dateFr(aujourdhui(d))} à ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** « 2026-12 » → « décembre 2026 ». */
export function moisFr(mois) {
  const [a, m] = mois.split('-');
  return `${MOIS[Number(m) - 1]} ${a}`;
}
export const nomDuMois = (mois) => MOIS[Number(mois.slice(5, 7)) - 1];
export const moisCourt = (mois) => MOIS_COURTS[Number(mois.slice(5, 7)) - 1];

/** « de décembre », « d'avril ». */
export const deMois = (mois) => (/^[ao]/.test(nomDuMois(mois)) ? `d'${nomDuMois(mois)}` : `de ${nomDuMois(mois)}`);

/** Lit « 28/12/2026 », « 28/12/26 », « 28-12-2026 » ou « 2026-12-28 ». Refuse le 31/02. */
export function lireDate(texte) {
  const t = String(texte ?? '').trim();
  if (t === '') return { valeur: null };
  let a, m, j;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (r) [, a, m, j] = r;
  else {
    r = /^(\d{1,2})[/.\- ](\d{1,2})[/.\- ](\d{4}|\d{2})$/.exec(t);
    if (!r) return { erreur: 'Écris la date comme 28/12/2026' };
    [, j, m, a] = r;
  }
  const annee = Number(a) < 100 ? 2000 + Number(a) : Number(a);
  const d = new Date(Date.UTC(annee, Number(m) - 1, Number(j)));
  if (d.getUTCFullYear() !== annee || d.getUTCMonth() !== Number(m) - 1 || d.getUTCDate() !== Number(j)) {
    return { erreur: "Cette date n'existe pas" };
  }
  return { valeur: d.toISOString().slice(0, 10) };
}

/* ------------------------------------------------------------------- Liens */

/** Garde seulement une vraie adresse web (http ou https). */
export function lireLien(texte) {
  const t = String(texte ?? '').trim();
  if (t === '') return { valeur: '' };
  try {
    const url = new URL(/^[a-z]+:/i.test(t) ? t : `https://${t}`);
    if ((url.protocol === 'https:' || url.protocol === 'http:') && url.hostname.includes('.')) return { valeur: url.href };
  } catch { /* adresse illisible : même message que ci-dessous */ }
  return { erreur: 'Colle une adresse qui commence par https://' };
}
