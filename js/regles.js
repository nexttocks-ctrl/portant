// Portant : TOUTES les règles de calcul sont dans ce fichier.
//
// Ici, aucun affichage et aucun accès à Chrome : seulement des calculs, vérifiés par
// tests/regles.tests.js. Pour changer une règle, on la change ici et on relance les tests.
//
// Conventions
// - Un montant est un nombre ENTIER DE CENTIMES : 7,69 € s'écrit 769. Ça évite les erreurs d'arrondi.
// - null veut dire « pas renseigné ». On ne remplace jamais null par 0 en silence.
// - Une date s'écrit AAAA-MM-JJ (l'affichage JJ/MM/AAAA est dans format.js).

export const VERSION_DONNEES = 5;
export const TAILLE_HISTORIQUE = 15;

// Seuil de la contre-offre : entre 85 % et 100 % du prix minimum.
export const SEUIL_CONTRE_OFFRE = 85;
// Deux prix sont « proches » à 0,50 € près (recherche de doublons).
export const ECART_DOUBLON = 50;
// Il faut au moins 5 ventes comparables pour donner une fourchette de prix.
export const VENTES_POUR_FOURCHETTE = 5;

export const REGLAGES_PAR_DEFAUT = Object.freeze({
  // Objectif de bénéfice : une ligne par changement, pour que les anciens mois gardent leur objectif.
  objectifs: [{ depuis: '2000-01', montant: 200000 }],
  coefVise: 3,
  coefMinimum: 2,
  dormantJours: 60,
  baisseDormant: 10,
  delaiEntreBaisses: 15,
  cotisationsActives: false,
  tauxCotisations: 12.3,
  etiquetteLargeur: 50,
  etiquetteHauteur: 30,
  etiquetteSupport: 'a4',
  rappelSauvegardeJours: 7,
  categories: ['T-shirt', 'Polo', 'Chemise', 'Pull', 'Sweat', 'Jean', 'Pantalon', 'Short', 'Jupe', 'Veste', 'Manteau'],
  marques: ['Ralph Lauren', 'Carhartt'],
  etats: ['Neuf avec étiquette', 'Neuf sans étiquette', 'Très bon état', 'Bon état', 'Satisfaisant'],
  // Offres : 'minimum' suit ton prix minimum, 'baisse' accepte une baisse limitée sur le prix affiché.
  regleOffre: 'baisse',
  baisseSeuil: 5000, // à partir de ce prix affiché, la première baisse s'applique, sinon la seconde
  baisseChere: 20,
  baissePetite: 10,
  republicationsParJour: 3,
  reponses: [
    { id: 'disponible', nom: 'Disponible', texte: "Bonjour, oui, l'article « {article} » est toujours disponible, à {prix}. N'hésitez pas si vous avez une question." },
    { id: 'negociation', nom: 'Négociation', texte: "Bonjour, merci pour votre offre. Je peux vous laisser l'article « {article} » à {contre}." },
    { id: 'accord', nom: 'Offre acceptée', texte: "Bonjour, d'accord pour votre offre sur l'article « {article} ». Merci !" },
    { id: 'refus', nom: 'Offre trop basse', texte: 'Bonjour, merci pour votre offre, mais elle est trop basse pour moi. Le prix est de {prix}.' },
    { id: 'lot', nom: 'Lot', texte: 'Bonjour, si vous prenez plusieurs articles, je peux vous proposer un prix pour le lot. Lesquels vous intéressent ?' },
    { id: 'envoi', nom: 'Envoi', texte: "Bonjour, l'article « {article} » est envoyé. Vous pouvez suivre le colis dans notre conversation." },
    { id: 'remerciement', nom: 'Remerciement', texte: "Bonjour, merci pour votre achat ! Je prépare l'article « {article} » avec soin." },
  ],
});

/* ------------------------------------------------------------------ Outils */

export const estNombre = (x) => typeof x === 'number' && Number.isFinite(x);
const somme = (liste, f) => liste.reduce((total, x) => total + (f(x) || 0), 0);

/** Arrondit aux 0,50 € supérieurs : 23,07 € devient 23,50 €. */
export function arrondiSuperieur50(centimes) {
  return Math.ceil(centimes / 50 - 1e-9) * 50;
}

/** Pour comparer deux textes sans tenir compte des majuscules, des accents et des espaces. */
export function normaliser(texte) {
  return String(texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

/* ------------------------------------------------------------------- Dates */

const enJours = (date) => {
  const [a, m, j] = date.split('-').map(Number);
  return Math.round(Date.UTC(a, m - 1, j) / 86400000);
};
const depuisJours = (n) => new Date(n * 86400000).toISOString().slice(0, 10);

export const joursEntre = (debut, fin) => enJours(fin) - enJours(debut);
export const ajouterJours = (date, n) => depuisJours(enJours(date) + n);
export const moisDe = (date) => date.slice(0, 7);

export function moisPlus(mois, n) {
  const [a, m] = mois.split('-').map(Number);
  const total = a * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

export const dernierJourDuMois = (mois) => ajouterJours(`${moisPlus(mois, 1)}-01`, -1);

/** Lundi de la semaine qui contient cette date. */
export function lundiDe(date) {
  const n = enJours(date);
  return depuisJours(n - ((n + 3) % 7)); // le 1er janvier 1970 était un jeudi
}

export const trimestreDe = (date) => Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1;

/* ----------------------------------------------------------- États d'un article */

export const estVendu = (a) => a.statut === 'vendu';
export const estEnLivraison = (a) => a.statut !== 'vendu' && a.enLivraison === true;
/** En stock = reçu et pas vendu. Un article en livraison n'est JAMAIS compté dans le stock. */
export const estEnStock = (a) => a.statut !== 'vendu' && a.enLivraison !== true;

/** Jour où l'article est vraiment entré en stock (réception, sinon ajout). */
export const dateEnStock = (a) => a.recuLe || a.ajouteLe;

/** 1 → « 00001 ». */
export const formaterCode = (n) => String(n).padStart(5, '0');

/* ---------------------------------------------------------- Prix et coefficients */

export const quantiteTotale = (lignes) => somme(lignes, (l) => l.quantite);

/**
 * Coût d'un article acheté en lot = montant payé ÷ nombre TOTAL d'articles de la commande.
 * 100 € pour 13 articles = 7,69 €. Jamais ÷ par le nombre de lignes.
 */
export function coutUnitaire(montant, lignes) {
  const quantite = quantiteTotale(lignes);
  if (!estNombre(montant) || quantite <= 0) return null;
  return Math.round(montant / quantite);
}

/** Prix de vente ÷ prix d'achat. null si l'un des deux manque (ou si l'achat est à 0 €). */
export function coefficient(vente, achat) {
  if (!estNombre(vente) || !estNombre(achat) || achat <= 0) return null;
  return vente / achat;
}

/** Prix conseillé = achat × coefficient visé, arrondi aux 0,50 € supérieurs. */
export function prixConseille(achat, reglages) {
  if (!estNombre(achat) || achat <= 0) return null;
  return arrondiSuperieur50(achat * reglages.coefVise);
}

/** Prix minimum calculé = achat × coefficient minimum, arrondi aux 0,50 € supérieurs. */
export function prixMinimumCalcule(achat, reglages) {
  if (!estNombre(achat) || achat <= 0) return null;
  return arrondiSuperieur50(achat * reglages.coefMinimum);
}

/** Prix minimum d'un article : celui que tu as fixé à la main, sinon celui du calcul. */
export function prixMinimum(article, reglages) {
  if (estNombre(article.minimum)) return article.minimum;
  return prixMinimumCalcule(article.achat, reglages);
}

/** 'vert' à partir du coefficient visé, 'orange' entre minimum et visé, 'rouge' en dessous. */
export function niveauCoefficient(vente, achat, reglages) {
  if (coefficient(vente, achat) === null) return null;
  if (vente + 1e-6 >= achat * reglages.coefVise) return 'vert';
  if (vente + 1e-6 >= achat * reglages.coefMinimum) return 'orange';
  return 'rouge';
}

/* ------------------------------------------------------------------- Marges */

/** Cotisations : sur le CHIFFRE D'AFFAIRES, pas sur le bénéfice. 0 si elles sont désactivées. */
export function cotisations(chiffreAffaires, reglages) {
  if (!reglages.cotisationsActives || !estNombre(chiffreAffaires)) return 0;
  return Math.round(chiffreAffaires * reglages.tauxCotisations / 100);
}

/**
 * Marge nette = vente − achat − frais − port (− cotisations si elles sont activées).
 * null (« à compléter ») si le prix d'achat ou le prix de vente manque : jamais de fausse marge.
 */
export function margeNette(article, reglages) {
  if (!estNombre(article.vente) || !estNombre(article.achat)) return null;
  return article.vente - article.achat - (article.frais || 0) - (article.port || 0)
    - cotisations(article.vente, reglages);
}

/* ------------------------------------------------------------ Simulateur d'offre */

/**
 * Réponse à une offre d'acheteur.
 * - au moins le minimum : 'accepter'
 * - entre 85 % et 100 % du minimum : 'contre', avec une contre-offre jamais sous le minimum
 * - moins de 85 % : 'refuser'
 * - prix d'achat inconnu : 'inconnu' (pas de verdict)
 */
/** dejaContre : tu as déjà fait une contre-offre à cette personne. Avec la baisse limitée, il n'y en a pas de deuxième. */
export function verdictOffre(offre, article, reglages, { dejaContre = false } = {}) {
  if (!estNombre(offre) || offre <= 0) return { verdict: 'attente' };
  if (!estNombre(article.achat)) return { verdict: 'inconnu', raison: 'achat' };
  const minimum = prixMinimum(article, reglages);
  if (minimum === null || minimum <= 0) return { verdict: 'inconnu', raison: 'minimum' };
  const marge = margeNette({ ...article, vente: offre }, reglages);
  if (reglages.regleOffre === 'baisse' && estNombre(article.vente)) {
    // Une baisse limitée sur le prix affiché, jamais sous le minimum. En dessous : une seule contre-offre, à la limite.
    const limite = arrondiSuperieur50(article.vente * (1 - (article.vente >= reglages.baisseSeuil ? reglages.baisseChere : reglages.baissePetite) / 100));
    const plancher = Math.max(limite, minimum);
    const infos = { minimum, marge, regle: 'baisse', releve: limite < minimum };
    if (offre >= plancher) return { verdict: 'accepter', ...infos };
    return dejaContre ? { verdict: 'refuser', insiste: true, limite: plancher, ...infos } : { verdict: 'contre', contreOffre: plancher, ...infos };
  }
  if (offre >= minimum) return { verdict: 'accepter', minimum, marge };
  if (offre * 100 >= minimum * SEUIL_CONTRE_OFFRE) {
    return { verdict: 'contre', minimum, marge, contreOffre: contreOffre(offre, minimum, article.vente) };
  }
  return { verdict: 'refuser', minimum, marge };
}

/** À mi-chemin entre l'offre et le prix affiché, sans jamais descendre sous le minimum. */
export function contreOffre(offre, minimum, prixAffiche) {
  if (!estNombre(prixAffiche) || prixAffiche <= minimum) return minimum;
  const milieu = arrondiSuperieur50((offre + prixAffiche) / 2);
  return Math.max(minimum, Math.min(prixAffiche, milieu));
}

/* ------------------------------------------------------------------ Vente en lot */

/**
 * Répartit un prix total selon le prix de vente de chaque article.
 * Le dernier article absorbe l'arrondi : la somme des parts est toujours exactement le total.
 * Renvoie null s'il manque un prix : on te le demande, on ne l'invente pas.
 */
export function repartirLot(total, prix) {
  if (!estNombre(total) || total < 0 || prix.length === 0) return null;
  if (prix.some((p) => !estNombre(p) || p < 0)) return null;
  const sommePrix = somme(prix, (p) => p);
  if (sommePrix <= 0) return null;
  const parts = prix.map((p) => Math.round(total * p / sommePrix));
  const dernier = parts.length - 1;
  parts[dernier] = total - somme(parts.slice(0, dernier), (p) => p);
  // Cas extrême (total de quelques centimes) : aucune part ne doit être négative.
  while (parts[dernier] < 0) {
    parts[parts.indexOf(Math.max(...parts.slice(0, dernier)))] -= 1;
    parts[dernier] += 1;
  }
  return parts;
}

/* --------------------------------------------------------------------- Doublons */

/** Articles non vendus avec le même nom, la même marque et un prix de vente à 0,50 € près. */
export function trouverDoublons(candidat, articles) {
  const nom = normaliser(candidat.nom);
  if (!nom || !estNombre(candidat.vente)) return [];
  const marque = normaliser(candidat.marque);
  return articles.filter((a) => a.id !== candidat.id && !estVendu(a)
    && normaliser(a.nom) === nom && normaliser(a.marque) === marque
    && estNombre(a.vente) && Math.abs(a.vente - candidat.vente) <= ECART_DOUBLON);
}

/* ------------------------------------------------------------ Création et historique */

export const NOMS_CHAMPS = {
  nom: 'Nom', categorie: 'Catégorie', marque: 'Marque', taille: 'Taille', etat: 'État',
  achat: "Prix d'achat", vente: 'Prix de vente', frais: 'Frais', port: 'Port', minimum: 'Prix minimum',
  notes: 'Notes', enLigne: 'En ligne', statut: 'Statut', enLivraison: 'En livraison',
  venduLe: 'Date de vente', recuLe: 'Date de réception', ajouteLe: "Date d'ajout", lienVinted: 'Lien Vinted',
  envoyeLe: 'Envoyé le', payeLe: 'Argent reçu le', reserve: 'Réservé', republierLe: 'Republication prévue', masquee: 'Annonce masquée',
};

/** Ce qu'il faut pour écrire l'annonce. Vide = pas renseigné. titre et description : null tant que tu gardes le texte proposé. */
export const annonceVide = () => ({
  modele: '', couleur: '', matiere: '', mesures: {}, defauts: '', aucunDefaut: false, complement: '',
  titre: null, description: null, photos: [], pro: proVide(),
});
/** Publication par l'accès officiel Vinted Pro (voir vinted/publication.js). */
export const proVide = () => ({
  catalogue: null, taille: null, couleurs: [], attributs: {}, colis: null, photos: [],
  publierLe: null, valide: null, envoi: null,
});

/** Suivi de la vente et de l'annonce. null = pas encore fait, ou pas noté. */
export const suiviVide = () => ({ envoyeLe: null, payeLe: null, reserve: false, enLigneLe: null, republierLe: null, masquee: false, vintedId: null });

export function nouvelArticle(champs, { id, code, date }) {
  return {
    id,
    code,
    nom: '', categorie: '', marque: '', taille: '', etat: '',
    achat: null, achatAuto: false, vente: null, frais: null, port: null, minimum: null,
    notes: '', enLigne: false, statut: 'stock', enLivraison: false,
    ajouteLe: date, recuLe: champs.enLivraison ? null : date, venduLe: null,
    commandeId: null, ligneId: null, lienVinted: '',
    baisseLe: null, prixGarde: null, annonce: annonceVide(), ...suiviVide(),
    historique: [],
    ...champs,
  };
}

/** Applique des changements et garde les 15 dernières modifications. */
export function modifierArticle(article, champs, quand, motif = '') {
  const suivi = [];
  for (const [champ, apres] of Object.entries(champs)) {
    const avant = article[champ];
    if (avant === apres || !(champ in NOMS_CHAMPS)) continue;
    suivi.push({ le: quand, champ, avant: avant ?? null, apres: apres ?? null, ...(motif ? { motif } : {}) });
  }
  return {
    ...article,
    ...champs,
    historique: [...suivi.reverse(), ...article.historique].slice(0, TAILLE_HISTORIQUE),
  };
}

/* --------------------------------------------------------------------- Commandes */

/**
 * Compare une commande à ses articles existants, sans rien modifier.
 * - On ne crée QUE les articles manquants : jamais de doublon, même si la commande est réenregistrée.
 * - Réduire une quantité ne supprime rien : les articles en plus sont comptés dans enTrop.
 * - Un article que tu as supprimé à la main n'est pas recréé (compteur « supprimes » de la ligne).
 * - Le coût unitaire est recalculé, sauf sur les articles dont tu as changé le prix d'achat à la main.
 */
export function preparerCommande(commande, articles) {
  const lies = articles.filter((a) => a.commandeId === commande.id);
  const nombreExistants = (ligne) => lies.filter((a) => a.ligneId === ligne.id).length;
  // « supprimes » ne peut pas dépasser ce qui manque vraiment sur la ligne.
  const lignes = commande.lignes.map((ligne) => ({
    ...ligne,
    supprimes: Math.max(0, Math.min(ligne.supprimes || 0, ligne.quantite - nombreExistants(ligne))),
  }));
  const surUneLigne = lies.filter((a) => lignes.some((l) => l.id === a.ligneId));
  const cout = coutUnitaire(commande.montant, lignes);
  const aCreer = [];
  let enTrop = lies.length - surUneLigne.length; // articles dont la ligne a été retirée
  for (const ligne of lignes) {
    const existants = nombreExistants(ligne);
    const nombre = ligne.quantite - existants - ligne.supprimes;
    if (nombre > 0) aCreer.push({ ligne, nombre });
    enTrop += Math.max(0, existants - ligne.quantite);
  }
  return {
    lignes,
    cout,
    aCreer,
    nombreACreer: somme(aCreer, (x) => x.nombre),
    aRecalculer: surUneLigne.filter((a) => a.achatAuto && a.achat !== cout),
    enTrop,
  };
}

/**
 * Suppression d'un article venu d'une commande : on s'en souvient pour ne pas le recréer
 * au prochain enregistrement. Si l'article était déjà en trop, il n'y a rien à retenir.
 */
export function noterSuppression(commande, article, articles) {
  const lignes = commande.lignes.map((ligne) => {
    if (ligne.id !== article.ligneId) return ligne;
    const existants = articles.filter((a) => a.commandeId === commande.id && a.ligneId === ligne.id).length;
    const enTrop = existants + (ligne.supprimes || 0) > ligne.quantite;
    return enTrop ? ligne : { ...ligne, supprimes: (ligne.supprimes || 0) + 1 };
  });
  return { ...commande, lignes };
}

/** Rentabilité d'une commande = ventes de ses articles ÷ montant payé. */
export function rentabiliteCommande(commande, articles) {
  const lies = articles.filter((a) => a.commandeId === commande.id);
  const vendus = lies.filter(estVendu);
  const ventes = somme(vendus, (a) => a.vente);
  const connu = estNombre(commande.montant) && commande.montant > 0;
  return {
    ventes,
    ratio: connu ? ventes / commande.montant : null,
    gain: estNombre(commande.montant) ? ventes - commande.montant : null,
    nbVendus: vendus.length,
    nbArticles: lies.length,
    nbEnLivraison: lies.filter(estEnLivraison).length,
  };
}

/* --------------------------------------------------------------- Tableau de bord */

const ventesEntre = (articles, debut, fin) =>
  articles.filter((a) => estVendu(a) && a.venduLe && a.venduLe >= debut && a.venduLe <= fin);

/** Chiffre d'affaires, bénéfice, marge et délai de vente d'une liste d'articles vendus. */
export function resumerVentes(ventes, reglages) {
  const connues = ventes.map((a) => ({ a, marge: margeNette(a, reglages) })).filter((x) => x.marge !== null);
  const benefice = somme(connues, (x) => x.marge);
  const caConnu = somme(connues, (x) => x.a.vente);
  // Un article ajouté dans Portant après sa vente n'a pas de délai connu : on ne le compte pas.
  const delais = ventes.filter((a) => dateEnStock(a) && dateEnStock(a) <= a.venduLe)
    .map((a) => joursEntre(dateEnStock(a), a.venduLe));
  return {
    nombre: ventes.length,
    ca: somme(ventes, (a) => a.vente),
    benefice,
    nbIncomplets: ventes.length - connues.length,
    margeMoyenne: connues.length ? Math.round(benefice / connues.length) : null,
    margePourcent: caConnu > 0 ? benefice / caConnu * 100 : null,
    delaiMoyen: delais.length ? somme(delais, (j) => j) / delais.length : null,
  };
}

export const resumeDuMois = (articles, mois, reglages) =>
  resumerVentes(ventesEntre(articles, `${mois}-01`, dernierJourDuMois(mois)), reglages);

/** Objectif en vigueur pour ce mois : un nouvel objectif ne change pas les mois passés. */
export function objectifDuMois(reglages, mois) {
  const liste = [...reglages.objectifs].sort((a, b) => a.depuis.localeCompare(b.depuis));
  const valables = liste.filter((o) => o.depuis <= mois);
  return (valables.at(-1) || liste[0]).montant;
}

export function changerObjectif(reglages, mois, montant) {
  const autres = reglages.objectifs.filter((o) => o.depuis !== mois);
  return { ...reglages, objectifs: [...autres, { depuis: mois, montant }].sort((a, b) => a.depuis.localeCompare(b.depuis)) };
}

/**
 * Combien de ventes encore pour atteindre l'objectif, d'après ta vraie marge moyenne des
 * 90 derniers jours. null tant qu'il y a moins de 5 ventes : trop peu pour estimer.
 */
export function ventesRestantes(articles, reste, reglages, aujourdhui) {
  if (reste <= 0) return 0;
  const recentes = resumerVentes(ventesEntre(articles, ajouterJours(aujourdhui, -90), aujourdhui), reglages);
  if (recentes.nombre - recentes.nbIncomplets < 5 || recentes.margeMoyenne <= 0) return null;
  return Math.ceil(reste / recentes.margeMoyenne);
}

/** Points du graphique : jours du mois choisi, 12 semaines ou 12 mois jusqu'au mois choisi. */
export function serieDansLeTemps(articles, granularite, mois, aujourdhui, reglages) {
  const finMois = dernierJourDuMois(mois);
  const periodes = [];
  if (granularite === 'jour') {
    for (let j = `${mois}-01`; j <= finMois; j = ajouterJours(j, 1)) periodes.push([j, j]);
  } else if (granularite === 'semaine') {
    const lundi = lundiDe(finMois < aujourdhui ? finMois : aujourdhui);
    for (let i = 11; i >= 0; i--) {
      const debut = ajouterJours(lundi, -7 * i);
      periodes.push([debut, ajouterJours(debut, 6)]);
    }
  } else {
    for (let i = 11; i >= 0; i--) {
      const m = moisPlus(mois, -i);
      periodes.push([`${m}-01`, dernierJourDuMois(m)]);
    }
  }
  return periodes.map(([debut, fin]) => {
    const r = resumerVentes(ventesEntre(articles, debut, fin), reglages);
    return { debut, fin, ca: r.ca, benefice: r.benefice, nombre: r.nombre, nbIncomplets: r.nbIncomplets };
  });
}

/** Coefficient moyen (total des ventes ÷ total des achats), meilleur coefficient, répartition. */
export function resumeCoefficients(articles, reglages) {
  const r = { vert: 0, orange: 0, rouge: 0, aCompleter: 0, moyen: null, meilleur: null };
  let ventes = 0;
  let achats = 0;
  for (const a of articles) {
    const niveau = niveauCoefficient(a.vente, a.achat, reglages);
    if (niveau === null) { r.aCompleter += 1; continue; }
    r[niveau] += 1;
    ventes += a.vente;
    achats += a.achat;
    const c = coefficient(a.vente, a.achat);
    if (!r.meilleur || c > r.meilleur.coefficient) r.meilleur = { article: a, coefficient: c };
  }
  if (achats > 0) r.moyen = ventes / achats;
  return r;
}

/** Nombre de jours en stock à la date donnée. */
export const joursEnStock = (article, aujourdhui) => Math.max(0, joursEntre(dateEnStock(article), aujourdhui));

export const estDormant = (article, reglages, aujourdhui) =>
  estEnStock(article) && joursEnStock(article, aujourdhui) >= reglages.dormantJours;

/** Baisse conseillée pour un article dormant : jamais sous le prix minimum. */
export function baisseConseillee(article, reglages) {
  if (!estNombre(article.vente)) return { prix: null, raison: 'sans-prix' };
  const minimum = prixMinimum(article, reglages);
  if (minimum === null) return { prix: null, raison: estNombre(article.achat) ? 'sans-minimum' : 'sans-achat' };
  let prix = arrondiSuperieur50(article.vente * (1 - reglages.baisseDormant / 100));
  if (prix >= article.vente) prix = article.vente - 50; // petit prix : l'arrondi aurait annulé la baisse
  prix = Math.max(prix, minimum);
  if (prix >= article.vente) return { prix: null, raison: 'au-minimum' };
  return { prix, raison: null };
}

/** Stock dormant, du plus ancien au plus récent. Après une baisse, on attend avant d'en conseiller une autre. */
export function stockDormant(articles, reglages, aujourdhui) {
  return articles.filter((a) => estDormant(a, reglages, aujourdhui)).map((article) => ({
    article,
    jours: joursEnStock(article, aujourdhui),
    baisseRecente: Boolean(article.baisseLe) && joursEntre(article.baisseLe, aujourdhui) < reglages.delaiEntreBaisses,
    ...baisseConseillee(article, reglages),
  })).sort((a, b) => b.jours - a.jours);
}

/**
 * Prix à réajuster : articles en stock vendus sous le prix conseillé.
 * Les dormants n'y sont pas (on leur conseille déjà une baisse), ni les prix que tu as choisi de garder.
 */
export function prixAReajuster(articles, reglages, aujourdhui) {
  return articles.filter((a) => estEnStock(a) && !estDormant(a, reglages, aujourdhui))
    .map((article) => ({
      article,
      niveau: niveauCoefficient(article.vente, article.achat, reglages),
      conseille: prixConseille(article.achat, reglages),
    }))
    .filter((x) => x.conseille !== null && (x.article.vente === null || x.conseille > x.article.vente))
    .filter((x) => x.article.vente === null || x.article.vente !== x.article.prixGarde)
    .sort((a, b) => (a.niveau === b.niveau ? 0 : a.niveau === 'rouge' ? -1 : b.niveau === 'rouge' ? 1 : 0)
      || (b.conseille - (b.article.vente || 0)) - (a.conseille - (a.article.vente || 0)));
}

/** Contrôle qualité : ce qui fausse tes chiffres ou reste à compléter. */
export function controleQualite(articles, reglages) {
  const stock = articles.filter(estEnStock);
  return {
    ventesSansAchat: articles.filter((a) => estVendu(a) && !estNombre(a.achat)),
    margesNegatives: articles.filter((a) => !estEnLivraison(a) && margeNette(a, reglages) < 0),
    sansPrix: articles.filter((a) => !estEnLivraison(a) && !estNombre(a.vente)),
    sansTaille: stock.filter((a) => !String(a.taille || '').trim()),
    ventesSansDate: articles.filter((a) => estVendu(a) && !a.venduLe), // n'entrent dans aucun mois
  };
}

/** Classement par bénéfice des catégories ('categorie') ou des marques ('marque'), sur les ventes. */
export function classement(articles, champ, reglages) {
  const groupes = new Map();
  for (const a of articles) {
    if (!estVendu(a)) continue;
    const nom = String(a[champ] || '').trim();
    const cle = normaliser(nom);
    if (!groupes.has(cle)) groupes.set(cle, { nom, ventes: [] });
    groupes.get(cle).ventes.push(a);
  }
  return [...groupes.values()].map(({ nom, ventes }) => ({ nom, ...resumerVentes(ventes, reglages) }))
    .filter((g) => g.nombre > g.nbIncomplets)
    .sort((a, b) => b.benefice - a.benefice);
}

/** Chiffre d'affaires par trimestre, avec les cotisations estimées si elles sont activées. */
export function recapTrimestres(articles, annee, reglages) {
  const finDeclaration = [`${annee}-04-30`, `${annee}-07-31`, `${annee}-10-31`, `${annee + 1}-01-31`];
  return [1, 2, 3, 4].map((t) => {
    const premierMois = `${annee}-${String(t * 3 - 2).padStart(2, '0')}`;
    const ventes = ventesEntre(articles, `${premierMois}-01`, dernierJourDuMois(moisPlus(premierMois, 2)));
    const ca = somme(ventes, (a) => a.vente);
    return { trimestre: t, ca, nombre: ventes.length, cotisations: cotisations(ca, reglages), aDeclarerAvant: finDeclaration[t - 1] };
  });
}

/** Ce que rapporterait le stock si tout se vendait au prix affiché. */
export function valeurDuStock(articles, reglages) {
  const stock = articles.filter(estEnStock);
  const marges = stock.map((a) => margeNette(a, reglages));
  return {
    nombre: stock.length,
    ca: somme(stock, (a) => a.vente),
    benefice: somme(marges, (m) => m),
    investi: somme(stock, (a) => a.achat),
    nbSansPrix: stock.filter((a) => !estNombre(a.vente)).length,
    nbSansAchat: stock.filter((a) => !estNombre(a.achat)).length,
  };
}

/* -------------------------------------------------------------- Fourchette de prix */

/** Valeur située à une part donnée d'une liste triée (0,25 = le quart des ventes est en dessous). */
function quantile(triees, part) {
  const rang = (triees.length - 1) * part;
  const bas = Math.floor(rang);
  return triees[bas] + ((triees[bas + 1] ?? triees[bas]) - triees[bas]) * (rang - bas);
}

function resumerPrix(ventes) {
  const prix = ventes.map((a) => a.vente).sort((a, b) => a - b);
  return { nombre: prix.length, bas: Math.floor(quantile(prix, 0.25) / 50) * 50, haut: arrondiSuperieur50(quantile(prix, 0.75)) };
}

/**
 * Fourchette basse et haute d'après TES ventes : la moitié du milieu, pour qu'un prix exceptionnel ne la fausse pas.
 * Même catégorie et même état si possible, sinon toute la catégorie. Moins de 5 ventes : pas de fourchette.
 */
export function fourchettePrix(article, articles) {
  const categorie = normaliser(article.categorie);
  if (!categorie) return { base: null, raison: 'categorie', nombre: 0 };
  const ventes = articles.filter((a) => a.id !== article.id && estVendu(a) && estNombre(a.vente) && a.vente > 0 && normaliser(a.categorie) === categorie);
  const etat = normaliser(article.etat);
  const memeEtat = etat ? ventes.filter((a) => normaliser(a.etat) === etat) : [];
  if (memeEtat.length >= VENTES_POUR_FOURCHETTE) return { base: 'etat', ...resumerPrix(memeEtat) };
  if (ventes.length >= VENTES_POUR_FOURCHETTE) return { base: 'categorie', ...resumerPrix(ventes) };
  return { base: null, raison: 'trop-peu', nombre: ventes.length };
}

/** Toutes les fourchettes connues, par catégorie puis par état. */
export function toutesLesFourchettes(articles) {
  const vendus = articles.filter((a) => estVendu(a) && estNombre(a.vente) && a.vente > 0 && normaliser(a.categorie));
  const grouper = (liste, champ) => {
    const g = new Map();
    for (const a of liste) { const c = normaliser(a[champ]); if (!g.has(c)) g.set(c, { nom: String(a[champ] || '').trim(), ventes: [] }); g.get(c).ventes.push(a); }
    return [...g.values()];
  };
  const resumer = ({ nom, ventes }) => ({ nom, ...(ventes.length >= VENTES_POUR_FOURCHETTE ? resumerPrix(ventes) : { nombre: ventes.length, bas: null, haut: null }) });
  return grouper(vendus, 'categorie').map((g) => ({ ...resumer(g), etats: grouper(g.ventes.filter((a) => normaliser(a.etat)), 'etat').map(resumer).filter((e) => e.bas !== null) }))
    .sort((a, b) => b.nombre - a.nombre || a.nom.localeCompare(b.nom, 'fr'));
}

/* ------------------------------------------------------------------------- Bilan */

/** Début et fin du jour, de la semaine (lundi à dimanche) ou du mois qui contient cette date. */
export function periodeDe(granularite, date) {
  if (granularite === 'jour') return { debut: date, fin: date };
  if (granularite === 'semaine') { const debut = lundiDe(date); return { debut, fin: ajouterJours(debut, 6) }; }
  return { debut: `${moisDe(date)}-01`, fin: dernierJourDuMois(moisDe(date)) };
}

/** Une date dans la période d'avant (-1) ou d'après (1). */
export function periodeVoisine(granularite, date, sens) {
  const { debut, fin } = periodeDe(granularite, date);
  return sens < 0 ? periodeDe(granularite, ajouterJours(debut, -1)).debut : ajouterJours(fin, 1);
}

export function bilan(donnees, granularite, date, reglages) {
  const resume = ({ debut, fin }) => {
    const ventes = ventesEntre(donnees.articles, debut, fin);
    const commandes = donnees.commandes.filter((c) => c.date >= debut && c.date <= fin);
    return { ...resumerVentes(ventes, reglages), ventes, achats: somme(commandes, (c) => c.montant), nbAchats: commandes.length, achatsSansMontant: commandes.filter((c) => !estNombre(c.montant)).length };
  };
  const periode = periodeDe(granularite, date);
  const r = resume(periode);
  r.ventes = [...r.ventes].sort((a, b) => b.venduLe.localeCompare(a.venduLe) || b.code.localeCompare(a.code));
  return { ...periode, ...r, precedent: resume(periodeDe(granularite, periodeVoisine(granularite, date, -1))) };
}

/** Choses à faire aujourd'hui, seulement celles qui existent vraiment. */
export function chosesAFaire(donnees, reglages, aujourdhui) {
  const { articles } = donnees;
  const planifies = planning(articles, aujourdhui);
  const c = controleQualite(articles, reglages);
  return [
    { cle: 'envoyer', nombre: articles.filter(aEnvoyer).length },
    { cle: 'republier', nombre: planifies.filter((x) => x.date <= aujourdhui).length },
    { cle: 'masquees', nombre: articles.filter((a) => estEnStock(a) && a.masquee).length },
    { cle: 'en-ligne', nombre: articles.filter((a) => estEnStock(a) && !a.enLigne).length },
    { cle: 'baisses', nombre: stockDormant(articles, reglages, aujourdhui).filter((x) => !x.baisseRecente && x.prix !== null).length },
    { cle: 'reajuster', nombre: prixAReajuster(articles, reglages, aujourdhui).length },
    { cle: 'livraison', nombre: articles.filter(estEnLivraison).length },
    { cle: 'sans-prix', nombre: c.sansPrix.length },
    { cle: 'ventes-sans-achat', nombre: c.ventesSansAchat.length },
  ].filter((x) => x.nombre > 0);
}

/* ------------------------------------------------------- Envois et porte-monnaie */

export const aEnvoyer = (a) => estVendu(a) && !a.envoyeLe && !a.payeLe;
export const argentEnAttente = (a) => estVendu(a) && !a.payeLe;

/** Vinted laisse 5 jours ouvrés pour envoyer. Les jours fériés ne sont pas retirés : la date est donc prudente. */
export const JOURS_POUR_ENVOYER = 5;
export function dateLimiteEnvoi(venduLe) {
  let date = venduLe;
  for (let reste = JOURS_POUR_ENVOYER; reste > 0;) {
    date = ajouterJours(date, 1);
    if (joursEntre(lundiDe(date), date) < 5) reste -= 1;
  }
  return date;
}

/** Ventes à envoyer, la plus pressée d'abord. Une vente sans date passe en premier : on ne connaît pas sa limite. */
export function ventesAEnvoyer(articles, aujourdhui) {
  return articles.filter(aEnvoyer).map((article) => {
    const limite = article.venduLe ? dateLimiteEnvoi(article.venduLe) : null;
    return { article, limite, reste: limite ? joursEntre(aujourdhui, limite) : null };
  }).sort((a, b) => (a.limite || '').localeCompare(b.limite || '') || a.article.code.localeCompare(b.article.code));
}

/**
 * Le porte-monnaie n'est pas le chiffre d'affaires : il compte l'argent encore chez Vinted, tous mois confondus.
 * disponible = argent des ventes reçu − ce que tu as sorti (virement ou achat).
 */
export function porteMonnaie(donnees, aujourdhui) {
  const attente = donnees.articles.filter(argentEnAttente);
  const recu = somme(donnees.articles.filter((a) => estVendu(a) && a.payeLe), (a) => a.vente);
  const sorties = somme(donnees.mouvements, (m) => m.montant);
  const debutMois = `${moisDe(aujourdhui)}-01`;
  return {
    enAttente: somme(attente, (a) => a.vente), nbEnAttente: attente.length,
    attenteAncienne: somme(attente.filter((a) => a.venduLe && a.venduLe < debutMois), (a) => a.vente),
    recu, sorties, disponible: recu - sorties,
  };
}

/* ------------------------------------------------- Planning de republication */

/**
 * Jour où un article est prévu. Un article vendu sort du planning. Un article réservé est repoussé à demain
 * tant qu'il est réservé : on ne supprime pas l'annonce d'un acheteur qui attend.
 */
export function planning(articles, aujourdhui) {
  return articles.filter((a) => estEnStock(a) && a.enLigne && a.republierLe).map((article) => {
    const demain = ajouterJours(aujourdhui, 1);
    const reporte = article.reserve && article.republierLe < demain;
    return { article, date: reporte ? demain : article.republierLe, reporte };
  }).sort((a, b) => a.date.localeCompare(b.date) || a.article.code.localeCompare(b.article.code));
}

/** Articles en ligne à placer dans le planning, les plus anciens d'abord. */
export function aPlanifier(articles, reglages, aujourdhui) {
  return articles.filter((a) => estEnStock(a) && a.enLigne && !a.republierLe && !a.reserve)
    .map((article) => ({ article, jours: article.enLigneLe ? Math.max(0, joursEntre(article.enLigneLe, aujourdhui)) : null, dormant: estDormant(article, reglages, aujourdhui) }))
    .sort((a, b) => Number(b.dormant) - Number(a.dormant) || (b.jours ?? -1) - (a.jours ?? -1) || a.article.code.localeCompare(b.article.code));
}

/** Pourquoi on ne peut pas prévoir cet article ce jour-là. null si c'est possible. */
export function refusPlanning(article, date, articles, reglages, aujourdhui) {
  if (date < aujourdhui) return 'Ce jour est déjà passé.';
  if (!estEnStock(article) || !article.enLigne) return "Cet article n'est pas en ligne.";
  if (article.reserve) return 'Cet article est réservé.';
  const deja = planning(articles, aujourdhui).filter((x) => x.date === date && x.article.id !== article.id).length;
  return deja >= reglages.republicationsParJour ? `Déjà ${deja} ce jour-là : c'est ton maximum.` : null;
}

/** Cinq semaines complètes à partir du lundi donné. */
export const SEMAINES_PLANNING = 5;
export const joursDuPlanning = (lundi) => Array.from({ length: SEMAINES_PLANNING * 7 }, (_, i) => ajouterJours(lundi, i));

/* -------------------------------------------------------------------- Sauvegarde */

/** Faut-il rappeler de sauvegarder ? Oui après 7 jours, ou si rien n'a jamais été sauvegardé. */
export function rappelSauvegarde(derniere, aujourdhui, reglages, nbArticles) {
  if (nbArticles === 0) return { rappeler: false, jours: null };
  if (!derniere) return { rappeler: true, jours: null };
  const jours = Math.max(0, joursEntre(derniere, aujourdhui));
  return { rappeler: jours >= reglages.rappelSauvegardeJours, jours };
}
