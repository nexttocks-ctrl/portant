// Portant : compare les commandes lues chez Vinted avec le stock. Aucun réseau, aucun affichage ici.
//
// Tes données sont la vérité : rien n'est appliqué tout seul. Chaque ligne « À vérifier » propose UNE action, que tu valides ou non.

import * as R from '../regles.js';
import * as F from '../format.js';
import * as A from '../actions.js';
import { titreDe } from '../annonces.js';

export const STATUTS = {
  CREATED: 'Achetée', READY_TO_BE_SHIPPED: 'À envoyer', SHIPPED: 'Envoyée', DELIVERED: 'Livrée', LOST: 'Colis perdu',
  RETURN_REQUESTED: 'Retour demandé', RETURN_INITIATED: 'Retour lancé', RETURN_SHIPPED: 'Retour en route', RETURN_DELIVERED: 'Retour reçu', RETURN_LOST: 'Retour perdu',
  CANCELED: 'Annulée', COMPLETED: 'Finalisée', PARTIALLY_COMPLETED: 'Finalisée en partie', CLOSED: 'Fermée', INCONNU: 'Statut pas reconnu',
};
const PARTIES = ['SHIPPED', 'DELIVERED', 'COMPLETED', 'PARTIALLY_COMPLETED'];
const A_SURVEILLER = ['LOST', 'RETURN_REQUESTED', 'RETURN_INITIATED', 'RETURN_SHIPPED', 'RETURN_DELIVERED', 'RETURN_LOST', 'PARTIALLY_COMPLETED', 'CLOSED'];

export const cleLigne = (commande, i) => `${commande.id}:${i}`;
export const dateCommande = (c, repli) => { const d = new Date(c.creeLe); return Number.isNaN(d.getTime()) ? repli : F.aujourdhui(d); };

/** Numéro d'une annonce dans son lien vinted.fr, ou null. */
export const numeroAnnonce = (lien) => /\/items\/(\d+)/.exec(lien || '')?.[1] ?? null;

/** Articles qui peuvent correspondre : par numéro ou par annonce d'abord, sinon par titre exact. Jamais « à peu près ». */
export function candidats(ligne, articles) {
  const libres = articles.filter((a) => !a.vintedId && !R.estEnLivraison(a));
  const parNumero = ligne.reference ? libres.filter((a) => a.code === ligne.reference.trim()) : [];
  if (parNumero.length) return parNumero;
  const parAnnonce = ligne.annonce ? libres.filter((a) => numeroAnnonce(a.lienVinted) === ligne.annonce) : [];
  if (parAnnonce.length) return parAnnonce;
  const titre = R.normaliser(ligne.titre);
  return titre ? libres.filter((a) => R.normaliser(titreDe(a)) === titre || R.normaliser(a.nom) === titre) : [];
}

/** D'où vient un lien : page collée, session, ou accès officiel. */
const source = (cle) => /^(copie|session)-/.exec(cle)?.[1] ?? 'pro';
/** La même vente déjà reliée par un autre moyen de lecture : même titre, même prix. Évite de la compter deux fois. */
const dejaReliee = (cle, ligne, articles) => articles.find((a) => a.vintedId && R.estVendu(a) && source(a.vintedId) !== source(cle) && a.vente === ligne.prix
  && (ligne.annonce && numeroAnnonce(a.lienVinted) === ligne.annonce || [titreDe(a), a.nom].some((t) => R.normaliser(t) === R.normaliser(ligne.titre)))) || null;

/** Liste « À vérifier ». Une ligne par article vendu qui demande quelque chose. */
export function aVerifier(donnees, lecture) {
  const lies = new Map(donnees.articles.filter((a) => a.vintedId).map((a) => [a.vintedId, a]));
  const lignes = [];
  for (const c of Object.values(lecture.commandes).sort((a, b) => (a.copie ? a.rang - b.rang : Number(b.id) - Number(a.id)))) {
    c.articles.forEach((ligne, i) => {
      const cle = cleLigne(c, i);
      const base = { cle, commande: c, ligne, prix: c.devise === 'EUR' ? ligne.prix : null };
      const a = lies.get(cle);
      if (!a) {
        if (c.statut === 'CANCELED' || lecture.ignores.includes(cle)) return;
        const possibles = candidats(ligne, donnees.articles);
        const deja = dejaReliee(cle, ligne, donnees.articles);
        lignes.push({ ...base, action: 'relier', possibles, deja, article: !deja && possibles.length === 1 ? possibles[0] : null });
        return;
      }
      const demande = (action) => { if (!lecture.ignores.includes(`${cle}:${action}`)) lignes.push({ ...base, action, article: a }); };
      if (c.statut === 'CANCELED') { if (R.estVendu(a)) demande('annulee'); return; }
      if (!R.estVendu(a)) { demande('pas-vendu'); return; }
      if (A_SURVEILLER.includes(c.statut)) demande(`suivi-${c.statut}`);
      else if (c.statut === 'COMPLETED' && !a.payeLe) demande('payee');
      else if (PARTIES.includes(c.statut) && !a.envoyeLe) demande('envoyee');
    });
  }
  return lignes;
}

/** Relie une vente Vinted à un article. Un article déjà vendu garde son prix ; un article en stock passe en vendu au prix choisi. */
export function relier(d, id, { cle, prix, date }, ctx = A.maintenant()) {
  const a = d.articles.find((x) => x.id === id);
  if (!a) throw new Error("Cet article n'existe plus.");
  if (d.articles.some((x) => x.vintedId === cle)) throw new Error('Cette vente est déjà reliée à un article.');
  if (!R.estVendu(a)) A.vendreArticle(d, id, { vente: prix ?? a.vente, date }, ctx);
  d.articles.find((x) => x.id === id).vintedId = cle;
}

/** « C'est la même vente » : le lien change de numéro, rien d'autre. */
export function changerLien(d, id, cle) {
  const a = d.articles.find((x) => x.id === id);
  if (!a?.vintedId || d.articles.some((x) => x.vintedId === cle)) throw new Error('Cette vente ne peut plus être reliée comme ça.');
  a.vintedId = cle;
}

/* -------------------------------------------------------------------- Annonces */

const lienAnnonce = (id) => `https://www.vinted.fr/items/${id}`;
/** Ce que l'état chez Vinted change dans la fiche. « Bientôt en ligne » et un état inconnu ne disent rien. */
const CHAMPS_ETAT = { 'en-ligne': { enLigne: true, masquee: false }, reservee: { enLigne: true, masquee: false, reserve: true }, masquee: { enLigne: true, masquee: true } };

/** Annonces lues chez Vinted à relier, ou dont l'état a changé. Rien n'est appliqué ici. */
export function annoncesAVerifier(donnees, { annonces, ignores }) {
  const parLien = new Map(donnees.articles.filter((a) => numeroAnnonce(a.lienVinted)).map((a) => [numeroAnnonce(a.lienVinted), a]));
  return annonces.filter((n) => !['vendue', 'fermee', 'brouillon'].includes(n.etat)).flatMap((n) => {
    const a = parLien.get(n.id);
    const cle = `annonce-${n.id}`;
    if (!a) {
      if (ignores.includes(cle)) return [];
      const titre = R.normaliser(n.titre);
      const libres = donnees.articles.filter((x) => R.estEnStock(x) && !x.lienVinted);
      const possibles = libres.filter((x) => R.normaliser(titreDe(x)) === titre || R.normaliser(x.nom) === titre);
      return [{ cle, annonce: n, action: 'relier', possibles, libres, article: possibles.length === 1 ? possibles[0] : null }];
    }
    const champs = CHAMPS_ETAT[n.etat];
    if (!champs || !R.estEnStock(a) || ignores.includes(`${cle}:${n.etat}`) || Object.entries(champs).every(([c, v]) => a[c] === v)) return [];
    return [{ cle: `${cle}:${n.etat}`, annonce: n, action: 'etat', article: a }];
  });
}
/** Ce que le détail lu ajoute à une fiche : seulement les cases vides, et un état seulement s'il fait partie de tes états. */
export function champsDuDetail(a, detail, etats) {
  if (!detail) return { fiche: {}, annonce: {} };
  const etat = etats.find((e) => R.normaliser(e) === R.normaliser(detail.etat)) || '';
  const fiche = Object.fromEntries(Object.entries({ marque: detail.marque, taille: detail.taille, etat }).filter(([c, v]) => v && !a?.[c]));
  const annonce = Object.fromEntries(Object.entries({ titre: detail.titre, description: detail.description }).filter(([c, v]) => v && (a?.annonce?.[c] ?? null) === null));
  return { fiche, annonce };
}
/** À faire après « Relier » ou « Créer l'article », dans le même changement : Annuler retire tout. */
export function completerAvecDetail(d, id, detail, ctx = A.maintenant()) {
  const { fiche, annonce } = champsDuDetail(d.articles.find((x) => x.id === id), detail, d.reglages.etats);
  if (Object.keys(fiche).length) A.modifierArticles(d, [id], fiche, ctx);
  if (Object.keys(annonce).length) A.modifierAnnonce(d, id, annonce);
}
export const relierAnnonce = (d, id, n, ctx) => A.modifierArticles(d, [id], { lienVinted: lienAnnonce(n.id), ...CHAMPS_ETAT[n.etat] }, ctx);
export const suivreAnnonce = (d, id, n, ctx) => A.modifierArticles(d, [id], CHAMPS_ETAT[n.etat], ctx);
/** Annonce sans article : la fiche est créée sans prix d'achat, à compléter. */
export function creerDepuisAnnonce(d, n, ctx = A.maintenant()) {
  const a = A.ajouterArticle(d, { nom: n.titre, vente: n.prix }, ctx);
  relierAnnonce(d, a.id, n, ctx);
  return a;
}

/** Vente introuvable : crée l'article sans prix d'achat, à compléter. Rien n'est inventé. */
export function creerDepuisVente(d, { cle, ligne, prix, date }, ctx = A.maintenant()) {
  const a = A.ajouterArticle(d, { nom: ligne.titre || 'Vente Vinted', vente: prix }, ctx);
  relier(d, a.id, { cle, prix, date }, ctx);
  return d.articles.find((x) => x.id === a.id);
}
