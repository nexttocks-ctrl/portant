// Portant : échange entre le Mac et le téléphone, par copier-coller. Aucun serveur entre les deux.
//
// Mac → téléphone : une copie de tout (articles, réglages, porte-monnaie). Elle remplace celle du téléphone.
// Téléphone → Mac : seulement les modifications (« opérations »), jamais tout le stock.
// Une opération dit ce que le champ valait avant et ce qu'il vaut après. Si le Mac a changé ce champ entre-temps,
// c'est un conflit : le Mac garde sa valeur et le dit. Une opération déjà reçue n'est jamais refaite.

import * as R from './regles.js';
import * as A from './actions.js';
import { compresser, decompresser, convertir } from './stockage.js';

const DEBUT = 'PORTANT1:';

/** Champs qu'on peut changer depuis le téléphone. Tout le reste est refusé. */
export const CHAMPS_TELEPHONE = ['nom', 'categorie', 'marque', 'taille', 'etat', 'achat', 'vente', 'minimum', 'frais', 'port', 'notes',
  'statut', 'venduLe', 'envoyeLe', 'payeLe', 'enLigne', 'reserve', 'enLivraison', 'recuLe', 'republierLe', 'enLigneLe', 'masquee', 'achatAuto', 'lienVinted', 'vintedId'];

const ecrire = async (objet) => DEBUT + await compresser(JSON.stringify(objet));

/** Lit un code collé. Les espaces et retours à la ligne ajoutés en route sont ignorés. */
async function lire(code, type) {
  const net = String(code ?? '').replace(/\s+/g, '');
  const i = net.indexOf(DEBUT);
  if (i < 0) throw new Error("Ce texte n'est pas un code de Portant. Copie-le à nouveau en entier.");
  let objet;
  try { objet = JSON.parse(await decompresser(net.slice(i + DEBUT.length))); } catch { throw new Error('Ce code est incomplet. Copie-le à nouveau en entier.'); }
  if (objet?.type !== type) throw new Error(type === 'mac' ? 'Ce code vient du téléphone. Il faut celui du Mac.' : 'Ce code vient du Mac. Il faut celui du téléphone.');
  return objet;
}

/* ------------------------------------------------------------ Mac → téléphone */

export function copiePourTelephone(donnees) {
  const articles = donnees.articles.map((a) => ({ ...a, historique: [], annonce: { ...a.annonce, pro: R.proVide() } })); // l'historique et la publication restent sur le Mac
  return { ...donnees, articles };
}
export const coderPourTelephone = (donnees, quand = new Date().toISOString()) => ecrire({ type: 'mac', le: quand, donnees: copiePourTelephone(donnees) });

export async function lireDuMac(code) {
  const o = await lire(code, 'mac');
  return { le: o.le, donnees: convertir(o.donnees) };
}

/* ------------------------------------------------------------ Téléphone → Mac */

export const coderPourMac = (operations, quand = new Date().toISOString()) => ecrire({ type: 'telephone', le: quand, operations });

export async function lireDuTelephone(code) {
  const { le, operations } = await lire(code, 'telephone');
  if (!Array.isArray(operations)) throw new Error('Ce code est incomplet. Copie-le à nouveau en entier.');
  return { le, operations: operations.filter(valable) };
}

const objet = (x) => x && typeof x === 'object' && !Array.isArray(x);
const DATES = ['venduLe', 'envoyeLe', 'payeLe', 'recuLe', 'republierLe', 'enLigneLe'];
const MONTANTS = ['achat', 'vente', 'minimum', 'frais', 'port'];
const OUI_NON = ['enLigne', 'reserve', 'enLivraison', 'masquee', 'achatAuto'];
function bonneValeur(champ, v) {
  if (MONTANTS.includes(champ)) return v === null || (Number.isInteger(v) && v >= 0 && v <= 100000000);
  if (DATES.includes(champ)) return v === null || /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (OUI_NON.includes(champ)) return typeof v === 'boolean';
  if (champ === 'lienVinted') return v === '' || /^https:\/\/www\.vinted\.fr\/items\/\d{1,20}$/.test(v);
  if (champ === 'vintedId') return v === null || /^[\w-]{1,80}:\d{1,3}$/.test(v);
  if (champ === 'statut') return v === 'stock' || v === 'vendu';
  return typeof v === 'string' && v.length < 5000;
}
export function valable(o) {
  if (!objet(o) || typeof o.id !== 'string' || typeof o.article !== 'string' || !/^\d{4}-\d{2}-\d{2}T/.test(o.quand) || !/^\d{4}-\d{2}-\d{2}$/.test(o.date) || !objet(o.apres)) return false;
  if (o.type !== 'ajout' && !(o.type === 'champs' && objet(o.avant))) return false;
  return Object.entries(o.apres).every(([c, v]) => CHAMPS_TELEPHONE.includes(c) && bonneValeur(c, v));
}

const meme = (a, b) => (a ?? null) === (b ?? null);

/** Prépare une opération « champs » : seulement ce qui change vraiment. null si rien ne change. */
export function operationChamps(article, apres, { id, quand, date }) {
  const champs = Object.entries(apres).filter(([c, v]) => CHAMPS_TELEPHONE.includes(c) && !meme(article[c], v));
  if (!champs.length) return null;
  return { id, quand, date, type: 'champs', article: article.id, avant: Object.fromEntries(champs.map(([c]) => [c, article[c] ?? null])), apres: Object.fromEntries(champs) };
}

/** Champs où le Mac a une autre valeur que celle que le téléphone croyait changer. */
const enConflit = (a, o) => Object.keys(o.apres).filter((c) => !meme(a[c], o.avant[c]) && !meme(a[c], o.apres[c]));

/**
 * Applique les opérations dans l'ordre. Une opération en conflit est écartée en entier : le Mac gagne.
 * Renvoie { appliquees, conflits, deja } pour l'aperçu et le compte rendu.
 */
export function appliquerOperations(d, operations) {
  const vues = new Set(d.operationsTelephone);
  const bilan = { appliquees: [], conflits: [], deja: 0 };
  for (const o of [...operations].sort((a, b) => a.quand.localeCompare(b.quand) || (b.type === 'ajout') - (a.type === 'ajout') || a.id.localeCompare(b.id))) {
    if (vues.has(o.id)) { bilan.deja += 1; continue; }
    vues.add(o.id);
    const ctx = { quand: o.quand, date: o.date };
    const a = d.articles.find((x) => x.id === o.article);
    if (o.type === 'ajout') {
      if (a) { bilan.deja += 1; continue; }
      const cree = A.ajouterArticle(d, { ...o.apres, id: o.article }, ctx);
      bilan.appliquees.push({ operation: o, article: cree });
      continue;
    }
    if (!a) { bilan.conflits.push({ operation: o, article: null, champs: [] }); continue; }
    const champs = enConflit(a, o);
    // Une vente Vinted ne compte qu'une fois : si le Mac l'a déjà reliée ailleurs, il garde la sienne.
    if (o.apres.vintedId && d.articles.some((x) => x.id !== a.id && x.vintedId === o.apres.vintedId)) champs.push('vintedId');
    if (champs.length) { bilan.conflits.push({ operation: o, article: a, champs }); continue; }
    if (o.apres.enLivraison === false && R.estEnLivraison(a)) A.marquerRecus(d, [a.id], { quand: o.quand, date: o.apres.recuLe || o.date });
    const i = d.articles.findIndex((x) => x.id === o.article);
    d.articles[i] = R.modifierArticle(d.articles[i], { ...o.apres, ...('achat' in o.apres ? { achatAuto: false } : {}), ...(o.apres.statut === 'stock' ? { vintedId: null } : {}) }, o.quand, 'téléphone');
    bilan.appliquees.push({ operation: o, article: d.articles[i] });
  }
  d.operationsTelephone = [...vues].slice(-2000);
  return bilan;
}

/** Une phrase courte pour dire ce que fait une opération. */
export function direOperation(o, F) {
  const x = o.apres;
  if (o.type === 'ajout') return `Nouvel article « ${x.nom || 'sans nom'} »`;
  if (x.statut === 'vendu') return `Vendu ${F.montant(x.vente ?? o.avant.vente)}`;
  if (x.statut === 'stock') return 'Vente annulée';
  if (x.enLivraison === false) return 'Reçu';
  if (x.payeLe) return 'Argent reçu';
  if (x.vintedId) return 'Relié à sa vente Vinted';
  if (x.envoyeLe) return 'Colis envoyé';
  return Object.keys(x).filter((c) => c in R.NOMS_CHAMPS).map((c) => {
    const v = x[c];
    return `${R.NOMS_CHAMPS[c]} : ${typeof v === 'number' ? F.montant(v) : v === true ? 'oui' : v === false ? 'non' : /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? F.dateFr(v) : v || 'vide'}`;
  }).join(', ');
}
