// Portant : ce que l'on peut faire avec les données (ajouter, vendre, recevoir, modifier…).
//
// Chaque action modifie une COPIE des données, préparée par magasin.js. Si une action échoue en
// route, rien n'est enregistré. Les calculs viennent tous de regles.js.

import * as R from './regles.js';
import { aujourdhui } from './format.js';

export const nouvelId = () => crypto.randomUUID();
export const maintenant = () => ({ quand: new Date().toISOString(), date: aujourdhui() });

/** Donne le prochain numéro. Le compteur ne recule jamais : un numéro n'est jamais réutilisé. */
function prendreCode(d) {
  const code = R.formaterCode(d.prochainCode);
  d.prochainCode += 1;
  return code;
}

function changer(d, id, champs, ctx, motif) {
  const i = d.articles.findIndex((a) => a.id === id);
  if (i < 0) throw new Error("Cet article n'existe plus.");
  d.articles[i] = R.modifierArticle(d.articles[i], champs, ctx.quand, motif);
  return d.articles[i];
}

/* ----------------------------------------------------------------- Articles */

export function ajouterArticle(d, champs, ctx = maintenant()) {
  const article = R.nouvelArticle(champs, { id: nouvelId(), code: prendreCode(d), date: ctx.date });
  d.articles.push(article);
  return article;
}

/** Modifie un ou plusieurs articles. Un prix d'achat tapé à la main n'est plus recalculé par la commande. */
export function modifierArticles(d, ids, champs, ctx = maintenant()) {
  for (const id of ids) {
    const a = d.articles.find((x) => x.id === id);
    const achatChange = a && 'achat' in champs && champs.achat !== a.achat;
    const ligneChange = a && 'enLigne' in champs && champs.enLigne !== a.enLigne;
    changer(d, id, {
      ...champs, ...(achatChange ? { achatAuto: false } : {}),
      // La date de mise en ligne suit la case « en ligne ». Hors ligne : plus rien à republier.
      ...(ligneChange ? (champs.enLigne ? { enLigneLe: ctx.date } : { enLigneLe: null, republierLe: null, reserve: false, masquee: false }) : {}),
    }, ctx);
  }
}

/** Change la préparation de l'annonce (couleur, mesures, photos…). Les autres champs passent par modifierArticles. */
export function modifierAnnonce(d, id, champs) {
  const i = d.articles.findIndex((a) => a.id === id);
  if (i < 0) throw new Error("Cet article n'existe plus.");
  d.articles[i] = { ...d.articles[i], annonce: { ...R.annonceVide(), ...d.articles[i].annonce, ...champs } };
}

/** Change la publication par l'accès officiel. champs : un objet, ou une fonction qui reçoit l'état actuel. */
export function modifierPro(d, id, champs) {
  const pro = d.articles.find((a) => a.id === id)?.annonce.pro;
  modifierAnnonce(d, id, { pro: { ...R.proVide(), ...pro, ...(typeof champs === 'function' ? champs(pro) : champs) } });
}

/** Un article vendu sort du planning, et l'envoi commence à zéro. */
const VENTE_FAITE = { republierLe: null, reserve: false, envoyeLe: null, payeLe: null };

export function vendreArticle(d, id, { vente, date, frais, port }, ctx = maintenant()) {
  const champs = { statut: 'vendu', vente, venduLe: date || ctx.date, ...VENTE_FAITE };
  if (frais !== undefined) champs.frais = frais;
  if (port !== undefined) champs.port = port;
  return changer(d, id, champs, ctx);
}

/** Vente en lot : le total est réparti selon le prix de vente de chaque article. */
export function vendreEnLot(d, ids, { total, date }, ctx = maintenant()) {
  const articles = ids.map((id) => d.articles.find((a) => a.id === id));
  const parts = R.repartirLot(total, articles.map((a) => a.vente));
  if (!parts) throw new Error('Il manque un prix de vente pour répartir le total.');
  ids.forEach((id, i) => changer(d, id, { statut: 'vendu', vente: parts[i], venduLe: date || ctx.date, ...VENTE_FAITE }, ctx, 'vente en lot'));
  return parts;
}

export function remettreEnStock(d, ids, ctx = maintenant()) {
  for (const id of ids) changer(d, id, { statut: 'stock', venduLe: null, envoyeLe: null, payeLe: null, vintedId: null }, ctx);
}

/* ------------------------------------------------------- Envois et porte-monnaie */

export function marquerEnvoyes(d, ids, ctx = maintenant()) {
  for (const id of ids) changer(d, id, { envoyeLe: ctx.date }, ctx);
}

/** Argent passé en « disponible » dans le porte-monnaie. Le colis est forcément parti. */
export function marquerPayes(d, ids, ctx = maintenant()) {
  for (const id of ids) {
    const a = d.articles.find((x) => x.id === id);
    changer(d, id, { payeLe: ctx.date, envoyeLe: a?.envoyeLe || ctx.date }, ctx);
  }
}

/** Argent sorti du porte-monnaie : virement vers la banque, ou achat payé avec. */
export function ajouterMouvement(d, { date, montant, motif }) {
  d.mouvements.push({ id: nouvelId(), date, montant, motif });
}
export function supprimerMouvement(d, id) {
  d.mouvements = d.mouvements.filter((m) => m.id !== id);
}

/* ------------------------------------------------------------------ Planning */

export const planifier = (d, id, date, ctx = maintenant()) => changer(d, id, { republierLe: date }, ctx);

/** La nouvelle annonce est en ligne et l'ancienne supprimée. */
export const republier = (d, id, lien, ctx = maintenant()) =>
  changer(d, id, { enLigne: true, enLigneLe: ctx.date, republierLe: null, masquee: false, lienVinted: lien }, ctx, 'republication');

/** Supprime des articles. La commande d'origine s'en souvient, pour ne pas les recréer. */
export function supprimerArticles(d, ids) {
  for (const id of ids) {
    const article = d.articles.find((a) => a.id === id);
    if (!article) continue;
    const c = d.commandes.findIndex((x) => x.id === article.commandeId);
    if (c >= 0) d.commandes[c] = R.noterSuppression(d.commandes[c], article, d.articles);
    d.articles = d.articles.filter((a) => a.id !== id);
  }
}

/** Baisse conseillée sur un article dormant. On note la date pour ne pas en reproposer une tout de suite. */
export const appliquerBaisse = (d, id, prix, ctx = maintenant()) =>
  changer(d, id, { vente: prix, baisseLe: ctx.date }, ctx, 'baisse conseillée');

export const appliquerPrixConseille = (d, id, prix, ctx = maintenant()) =>
  changer(d, id, { vente: prix }, ctx, 'prix conseillé');

/** « Garder ce prix » : l'article ne revient plus dans les prix à réajuster tant que son prix ne change pas. */
export function garderPrix(d, id, ctx = maintenant()) {
  const article = d.articles.find((a) => a.id === id);
  return changer(d, id, { prixGarde: article.vente }, ctx);
}

/* ---------------------------------------------------------------- Commandes */

export function commandeVide(type = 'gros', ctx = maintenant()) {
  return {
    id: nouvelId(), type, fournisseur: '', date: ctx.date, montant: null,
    statut: type === 'unite' ? 'recue' : 'attente', recueLe: null, lignes: [ligneVide()],
  };
}

export const ligneVide = () => ({
  id: nouvelId(), nom: '', categorie: '', marque: '', taille: '', quantite: 1, ventePrevue: null, supprimes: 0,
});

/**
 * Enregistre une commande, nouvelle ou modifiée.
 * Seuls les articles manquants sont créés ; rien n'est jamais supprimé ni recréé en double.
 */
export function enregistrerCommande(d, saisie, ctx = maintenant()) {
  const avant = d.commandes.find((c) => c.id === saisie.id);
  const plan = R.preparerCommande(saisie, d.articles);
  const recue = saisie.statut === 'recue';
  const commande = { ...saisie, lignes: plan.lignes, recueLe: recue ? (saisie.recueLe || ctx.date) : null };

  for (const a of plan.aRecalculer) changer(d, a.id, { achat: plan.cout }, ctx, 'commande modifiée');

  if (avant && avant.statut !== commande.statut) {
    for (const a of d.articles.filter((x) => x.commandeId === commande.id && !R.estVendu(x))) {
      if (recue && a.enLivraison) changer(d, a.id, { enLivraison: false, recuLe: commande.recueLe }, ctx);
      if (!recue && !a.enLivraison) changer(d, a.id, { enLivraison: true, recuLe: null }, ctx);
    }
  } else if (avant && recue && avant.recueLe !== commande.recueLe) {
    // Date de réception corrigée : elle suit pour les articles reçus ce jour-là.
    for (const a of d.articles.filter((x) => x.commandeId === commande.id && x.recuLe === avant.recueLe)) {
      changer(d, a.id, { recuLe: commande.recueLe }, ctx);
    }
  }

  const crees = [];
  for (const { ligne, nombre } of plan.aCreer) {
    for (let i = 0; i < nombre; i++) {
      crees.push(ajouterArticle(d, {
        nom: ligne.nom, categorie: ligne.categorie, marque: ligne.marque, taille: ligne.taille,
        achat: plan.cout, achatAuto: true, vente: ligne.ventePrevue,
        enLivraison: !recue, recuLe: recue ? commande.recueLe : null,
        commandeId: commande.id, ligneId: ligne.id,
      }, ctx));
    }
  }

  const i = d.commandes.findIndex((c) => c.id === commande.id);
  if (i >= 0) d.commandes[i] = commande; else d.commandes.push(commande);
  return { commande, crees, recalcules: plan.aRecalculer.length, enTrop: plan.enTrop };
}

/** « Marquer reçu ». Quand tout est arrivé, la commande passe toute seule en « reçue ». */
export function marquerRecus(d, ids, ctx = maintenant()) {
  const touchees = new Set();
  for (const id of ids) {
    const a = d.articles.find((x) => x.id === id);
    if (!a || !R.estEnLivraison(a)) continue;
    changer(d, id, { enLivraison: false, recuLe: ctx.date }, ctx);
    if (a.commandeId) touchees.add(a.commandeId);
  }
  const terminees = [];
  for (const id of touchees) {
    const c = d.commandes.find((x) => x.id === id);
    const reste = d.articles.some((a) => a.commandeId === id && R.estEnLivraison(a));
    if (c && !reste && c.statut !== 'recue') {
      Object.assign(c, { statut: 'recue', recueLe: ctx.date });
      terminees.push(c);
    }
  }
  return terminees;
}

/** Une commande marquée « reçue » fait passer tous ses articles en stock. */
export function marquerCommandeRecue(d, id, ctx = maintenant()) {
  const commande = d.commandes.find((c) => c.id === id);
  Object.assign(commande, { statut: 'recue', recueLe: ctx.date });
  const ids = d.articles.filter((a) => a.commandeId === id && R.estEnLivraison(a)).map((a) => a.id);
  marquerRecus(d, ids, ctx);
  return ids.length;
}

/** Supprime une commande. Les articles vendus restent toujours, avec leur prix d'achat. */
export function supprimerCommande(d, id, { avecArticles = false } = {}, ctx = maintenant()) {
  if (avecArticles) d.articles = d.articles.filter((a) => a.commandeId !== id || R.estVendu(a));
  for (const a of d.articles.filter((x) => x.commandeId === id)) {
    changer(d, a.id, { commandeId: null, ligneId: null, achatAuto: false }, ctx);
  }
  d.commandes = d.commandes.filter((c) => c.id !== id);
}

/* ----------------------------------------------------------------- Réglages */

export function changerReglages(d, champs) {
  Object.assign(d.reglages, champs);
}

export function changerObjectif(d, montant, ctx = maintenant()) {
  d.reglages = R.changerObjectif(d.reglages, R.moisDe(ctx.date), montant);
}
