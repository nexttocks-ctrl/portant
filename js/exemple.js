// Portant : données d'EXEMPLE, entièrement inventées. Elles servent au mode « Essayer avec un exemple »
// et aux tests. Elles ne sont jamais enregistrées et ne se mélangent jamais à tes vraies données.

import * as R from './regles.js';
import * as A from './actions.js';
import { donneesVides } from './stockage.js';

const POLO = { categorie: 'Polo', marque: 'Ralph Lauren' };
const CHEMISE = { categorie: 'Chemise', marque: 'Ralph Lauren' };
const PULL = { categorie: 'Pull', marque: 'Ralph Lauren' };
const SWEAT = { categorie: 'Sweat', marque: 'Carhartt' };
const TSHIRT = { categorie: 'T-shirt', marque: 'Carhartt' };
const PANTALON = { categorie: 'Pantalon', marque: 'Carhartt' };
const VESTE = { categorie: 'Veste', marque: 'Carhartt' };
const JEAN = { categorie: 'Jean', marque: 'Carhartt' };

// [jours avant aujourd'hui, jours de livraison, fournisseur, montant en €, lignes : [modèle, nom, taille, quantité, prix prévu]]
const COMMANDES = [
  [158, 8, 'Grossiste Exemple', 120, [[POLO, 'Polo coton piqué marine', 'M', 4, 24], [POLO, 'Polo coton piqué blanc', 'L', 3, 24], [CHEMISE, 'Chemise Oxford bleu ciel', 'M', 5, 26], [CHEMISE, 'Chemise à carreaux verte', 'L', 4, 22]]],
  [121, 9, 'Friperie Modèle', 118, [[SWEAT, 'Sweat à capuche gris', 'L', 4, 32], [PANTALON, 'Pantalon de travail brun', 'W32', 5, 34], [TSHIRT, 'T-shirt poche noir', 'M', 5, 15]]],
  [84, 7, 'Grossiste Exemple', 150, [[PULL, 'Pull torsadé crème', 'M', 3, 38], [PULL, 'Pull col zippé gris', 'L', 4, 34], [CHEMISE, 'Chemise en lin blanche', 'M', 4, 27], [POLO, 'Polo manches longues bordeaux', 'L', 4, 25]]],
  [47, 6, 'Friperie Modèle', 156, [[VESTE, 'Veste en toile beige', 'L', 3, 62], [SWEAT, 'Sweat zippé vert', 'M', 4, 34], [JEAN, 'Jean droit brut', 'W31', 5, 31]]],
  [22, 5, 'Grossiste Exemple', 100, [[POLO, 'Polo rayé marine et blanc', 'M', 5, 24], [CHEMISE, 'Chemise Oxford rose', 'L', 5, 25], [TSHIRT, 'T-shirt écru logo brodé', 'S', 3, 15]]],
  [4, null, 'Friperie Modèle', 156, [[VESTE, 'Veste matelassée noire', 'M', 3, 58], [PULL, 'Pull col rond bleu nuit', 'M', 5, 32], [PANTALON, 'Pantalon double genou noir', 'W30', 4, 36]]],
];

/** Suite de nombres « au hasard » mais toujours identique : l'exemple ne change pas d'un jour à l'autre. */
function hasard(graine) {
  let g = graine;
  return () => { g = (g * 48271) % 2147483647; return g / 2147483647; };
}

export function donneesExemple(aujourdhui, objectif = 30000) {
  const d = donneesVides();
  const alea = hasard(2026);
  const ctx = (date) => ({ date, quand: `${date}T09:${String(Math.floor(alea() * 50) + 10)}:00.000Z` });
  const le = (jours) => R.ajouterJours(aujourdhui, -jours);
  d.reglages.objectifs = [{ depuis: '2000-01', montant: objectif }];

  for (const [age, delai, fournisseur, montant, lignes] of COMMANDES) {
    const c = A.commandeVide('gros', ctx(le(age)));
    Object.assign(c, {
      fournisseur, montant: montant * 100,
      statut: delai === null ? 'attente' : 'recue', recueLe: delai === null ? null : le(age - delai),
      lignes: lignes.map(([modele, nom, taille, quantite, prix]) => ({ ...A.ligneVide(), ...modele, nom, taille, quantite, ventePrevue: prix * 100 })),
    });
    A.enregistrerCommande(d, c, ctx(le(age)));
  }

  // Un achat à l'unité, chiné en vide-grenier.
  const seul = A.commandeVide('unite', ctx(le(12)));
  Object.assign(seul, { fournisseur: 'Vide-grenier (exemple)', montant: 1200, recueLe: le(12), lignes: [{ ...A.ligneVide(), ...VESTE, nom: 'Veste vintage doublée', taille: 'XL', quantite: 1, ventePrevue: 7500 }] });
  A.enregistrerCommande(d, seul, ctx(le(12)));

  const etats = d.reglages.etats;
  for (const a of d.articles) {
    a.etat = etats[2 + Math.floor(alea() * 1.7)];
    a.enLigne = R.estEnStock(a) && alea() < 0.86;
  }

  // Des ventes, au prix négocié la plupart du temps.
  const tauxDeVente = [0.9, 0.82, 0.68, 0.56, 0.4];
  d.commandes.filter((c) => c.statut === 'recue' && c.type === 'gros').forEach((c, rang) => {
    for (const a of d.articles.filter((x) => x.commandeId === c.id)) {
      if (alea() > tauxDeVente[rang]) continue;
      const enStock = R.joursEntre(a.recuLe, aujourdhui);
      const quand = Math.floor(alea() ** 1.25 * Math.min(enStock, 62));
      const remise = [1, 1, 0.95, 0.9, 0.85, 0.8][Math.floor(alea() * 6)];
      const date = R.ajouterJours(a.recuLe, quand);
      A.vendreArticle(d, a.id, { vente: Math.round(a.vente * remise / 50) * 50, date, port: 0, frais: alea() < 0.2 ? 60 : 0 }, ctx(date));
    }
  });

  // Quelques trous et quelques prix à revoir, pour montrer le contrôle qualité.
  const stock = d.articles.filter(R.estEnStock);
  const vendus = d.articles.filter(R.estVendu);
  stock.at(-2).taille = '';
  stock.at(-5).taille = '';
  stock.at(-4).vente = null;
  Object.assign(stock.at(-6), { vente: 1400 });
  Object.assign(stock.at(-9), { vente: 1700 });
  Object.assign(vendus.at(-3), { achat: null, achatAuto: false });
  Object.assign(vendus.at(-8), { vente: 500, notes: 'Tache au col, vendu en l\'état' });
  Object.assign(stock.at(-1), { notes: 'Bouton de poignet à recoudre' });
  // Des ventes à différents stades, un virement et un planning commencé.
  const parVente = d.articles.filter(R.estVendu).sort((a, b) => b.venduLe.localeCompare(a.venduLe));
  parVente.forEach((a, i) => { if (i >= 2) a.envoyeLe = R.ajouterJours(a.venduLe, 1) > aujourdhui ? aujourdhui : R.ajouterJours(a.venduLe, 1); if (i >= 6) a.payeLe = R.ajouterJours(a.venduLe, 6) > aujourdhui ? aujourdhui : R.ajouterJours(a.venduLe, 6); });
  d.mouvements.push({ id: 'exemple-1', date: le(20), montant: 25000, motif: 'Virement vers ma banque' });
  const enLigne = d.articles.filter((a) => R.estEnStock(a) && a.enLigne);
  for (const a of enLigne) a.enLigneLe = R.dateEnStock(a);
  enLigne.slice(0, 3).forEach((a, i) => { a.republierLe = R.ajouterJours(aujourdhui, [0, 2, 5][i]); });

  // Deux annonces prêtes et une commencée, pour montrer la page Annonces.
  const aEcrire = d.articles.filter((a) => R.estEnStock(a) && !a.enLigne && a.taille && a.vente);
  const mesures = { largeur: 54, longueur: 71.5, manches: 63, taille: 41, entrejambe: 78, longueurTotale: 104 };
  aEcrire.slice(0, 3).forEach((a, i) => {
    Object.assign(a.annonce, { couleur: ['bleu', 'gris', 'noir'][i], photos: i === 0 ? ['face', 'dos', 'etiquette', 'matiere', 'details'] : ['face', 'dos'], ...(i < 2 ? { mesures, aucunDefaut: i === 0, defauts: i === 1 ? 'légère usure au col' : '' } : {}) });
  });
  for (const a of d.articles) a.historique = a.historique.slice(0, 3);
  return d;
}
