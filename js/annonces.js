// Portant : les textes à copier (titre, description, réponses aux acheteurs) et ce qu'il manque pour les écrire.
//
// Aucun affichage ici. Rien n'est inventé : une information absente n'apparaît pas dans le texte, et elle est demandée.

import * as R from './regles.js';
import * as F from './format.js';

/* ------------------------------------------------------------------------ Mesures */

export const MESURES = {
  largeur: 'Aisselle à aisselle', longueur: 'Longueur du dos', manches: 'Longueur des manches',
  taille: 'Largeur à la taille', entrejambe: 'Entrejambe', longueurTotale: 'Longueur totale', ouverture: 'Bas de jambe',
};

/** [mesures nécessaires, mesures en plus] pour chaque catégorie. */
const HAUT_COURT = [['largeur', 'longueur'], ['manches']];
const HAUT_LONG = [['largeur', 'longueur', 'manches'], []];
const BAS = [['taille', 'entrejambe', 'longueurTotale'], ['ouverture']];
const PAR_CATEGORIE = {
  't-shirt': HAUT_COURT, polo: HAUT_COURT, chemise: HAUT_LONG, pull: HAUT_LONG, sweat: HAUT_LONG, veste: HAUT_LONG, manteau: HAUT_LONG,
  jean: BAS, pantalon: BAS, short: [['taille', 'longueurTotale'], ['entrejambe']], jupe: [['taille', 'longueurTotale'], []],
};

/** Une catégorie que tu as ajoutée toi-même : toutes les mesures sont proposées, il en faut au moins une. */
export function mesuresDe(categorie) {
  const connue = PAR_CATEGORIE[R.normaliser(categorie)];
  return connue ? { necessaires: connue[0], enPlus: connue[1] } : { necessaires: [], enPlus: Object.keys(MESURES) };
}

export function lireMesure(texte) {
  const lu = F.lireNombre(String(texte ?? '').replace(/cm\.?\s*$/i, ''));
  if (lu.erreur) return { erreur: 'Écris une mesure en cm, comme 52,5' };
  if (lu.valeur !== null && (lu.valeur <= 0 || lu.valeur > 300)) return { erreur: 'Entre 1 et 300 cm' };
  return { valeur: lu.valeur === null ? null : Math.round(lu.valeur * 10) / 10 };
}

/* ------------------------------------------------------------------------- Photos */

export const PHOTOS = [
  ['face', 'Face', "Le vêtement entier, bien à plat ou sur cintre"],
  ['dos', 'Dos', 'Même cadrage que la face'],
  ['etiquette', 'Étiquette', 'Marque et taille lisibles'],
  ['matiere', 'Matière', "L'étiquette de composition"],
  ['details', 'Détails', 'Logo, boutons, coutures, poignets'],
  ['defauts', 'Défauts', 'Chaque défaut, de près'],
];

/** La photo des défauts ne compte pas quand tu as vérifié qu'il n'y en a pas. */
export const photosDemandees = (a) => PHOTOS.filter(([cle]) => cle !== 'defauts' || !a.annonce.aucunDefaut);
export const photosFaites = (a) => photosDemandees(a).filter(([cle]) => a.annonce.photos.includes(cle)).length;

/* -------------------------------------------------------------- Titre et description */

const plein = (v) => String(v ?? '').trim();
const phrase = (t) => (/[.!?…]$/.test(t) ? t : `${t}.`);
const majuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const cm = (n) => `${F.nombre(n, 1)} cm`;

/** Ordre du titre : marque, type, modèle, couleur, taille. */
export function titrePropose(a) {
  const n = a.annonce;
  return majuscule([a.marque, a.categorie, n.modele, n.couleur, plein(a.taille) && `taille ${plein(a.taille)}`].map(plein).filter(Boolean).join(' '));
}

export function descriptionProposee(a) {
  const n = a.annonce;
  const debut = [plein(a.categorie), plein(a.marque)].filter(Boolean).join(' ') || plein(a.nom);
  const suite = [plein(n.modele) && `modèle ${plein(n.modele)}`, plein(n.couleur) && `couleur ${plein(n.couleur)}`, plein(a.taille) && `taille ${plein(a.taille)}`].filter(Boolean);
  const { necessaires, enPlus } = mesuresDe(a.categorie);
  const mesures = [...necessaires, ...enPlus].filter((cle) => R.estNombre(n.mesures[cle]));
  return [
    debut && phrase(majuscule([debut, ...suite].join(', '))),
    [
      plein(a.etat) && phrase(`État : ${plein(a.etat).toLowerCase()}`),
      plein(n.defauts) ? phrase(`Défauts : ${plein(n.defauts)}`) : n.aucunDefaut && 'Je n\'ai repéré aucun défaut.',
      plein(n.matiere) && phrase(`Matière : ${plein(n.matiere)}`),
    ].filter(Boolean).join('\n'),
    mesures.length && ['Mesures à plat :', ...mesures.map((cle) => `- ${MESURES[cle]} : ${cm(n.mesures[cle])}`)].join('\n'),
    plein(n.complement),
  ].filter(Boolean).join('\n\n');
}

export const titreDe = (a) => a.annonce.titre ?? titrePropose(a);
export const descriptionDe = (a) => a.annonce.description ?? descriptionProposee(a);

/** Ce qu'il faut encore renseigner avant de publier. */
export function infosManquantes(a) {
  const n = a.annonce;
  const { necessaires } = mesuresDe(a.categorie);
  const liste = [
    !plein(a.marque) && 'marque', !plein(a.categorie) && 'catégorie', !plein(n.couleur) && 'couleur', !plein(a.taille) && 'taille', !plein(a.etat) && 'état',
    ...necessaires.filter((cle) => !R.estNombre(n.mesures[cle])).map((cle) => MESURES[cle].toLowerCase()),
    !necessaires.length && plein(a.categorie) && !Object.values(n.mesures).some(R.estNombre) && 'au moins une mesure',
    !plein(n.defauts) && !n.aucunDefaut && 'défauts',
    !R.estNombre(a.vente) && 'prix de vente',
  ];
  return liste.filter(Boolean);
}

/* --------------------------------------------------- Partir des photos, avec Claude */

const LIGNES_PHOTOS = [['marque', 'Marque'], ['categorie', 'Type'], ['modele', 'Modèle'], ['couleur', 'Couleur'], ['matiere', 'Matière'], ['taille', 'Taille'], ['defauts', 'Défauts']];

/** Texte à coller dans Claude avec les photos. Portant ne regarde pas les photos lui-même : il n'envoie rien sur internet. */
export function demandePhotos(categories) {
  return `Voici les photos d'un vêtement que je vends. Remplis cette fiche à partir de ce que tu vois vraiment sur les photos.

Règles :
- Ne devine rien. Si une information n'est pas visible, écris « ? ».
- Matière et taille : seulement si tu les lis sur une étiquette.
- Modèle : seulement s'il est écrit ou reconnaissable sans aucun doute.
- Type : un seul mot parmi ${categories.join(', ')}.
- Défauts : décris seulement ceux que tu vois. N'écris jamais « aucun », je vérifie moi-même.
- Ne dis pas si l'article est authentique.

Réponds seulement avec ces lignes :
${LIGNES_PHOTOS.map(([, nom]) => `${nom} :`).join('\n')}`;
}

const INCONNU = /^(\?+|-+|—|n\/?a|inconnue?s?|non (visible|lisible|précisée?|identifiable)s?|pas visible|aucune?|aucun défaut.*|rien)\.?$/i;

/**
 * Lit la réponse de Claude. On complète seulement les champs vides : ce que tu as déjà écrit n'est jamais remplacé.
 * Renvoie { ajouts, differents } : ce qui peut être ajouté, et ce qui ne correspond pas à ta fiche.
 */
export function lireFichePhotos(texte, a, categories) {
  const ajouts = {};
  const differents = [];
  for (const ligne of String(texte ?? '').split(/\r?\n/)) {
    const m = /^[\s*•\-–]*([^:*]+?)\s*\**\s*:\s*\**\s*(.*?)\s*\**\s*$/.exec(ligne);
    const champ = m && LIGNES_PHOTOS.find(([, nom]) => R.normaliser(nom) === R.normaliser(m[1]));
    if (!champ) continue;
    const [cle, nom] = champ;
    let valeur = m[2].replace(/^«\s*|\s*»$/g, '').trim();
    if (!valeur || INCONNU.test(valeur)) continue;
    if (cle === 'categorie') { valeur = categories.find((c) => R.normaliser(c) === R.normaliser(valeur)); if (!valeur) continue; }
    const actuel = plein(['marque', 'categorie', 'taille'].includes(cle) ? a[cle] : a.annonce[cle]);
    if (!actuel && !(cle === 'defauts' && a.annonce.aucunDefaut)) ajouts[cle] = valeur;
    else if (R.normaliser(actuel) !== R.normaliser(valeur)) differents.push({ nom, actuel: actuel || 'aucun défaut', lu: valeur });
  }
  return { ajouts, differents };
}
export const NOMS_FICHE = Object.fromEntries(LIGNES_PHOTOS);

/* ------------------------------------------------------------------- Réponses types */

const CHAMPS_REPONSE = ['article', 'prix', 'contre'];

/** Champs écrits entre accolades que Portant ne connaît pas : {pirx}, {nom}… */
export const champsInconnus = (texte) => [...new Set([...String(texte).matchAll(/\{([^{}]*)\}/g)].map((m) => m[1]).filter((c) => !CHAMPS_REPONSE.includes(c)))];

/** Remplace {article}, {prix} et {contre}. Ce qui manque est signalé, jamais inventé. */
export function remplirReponse(texte, { article = null, offre = null, dejaContre = false } = {}, reglages) {
  const verdict = article && R.estNombre(offre) ? R.verdictOffre(offre, article, reglages, { dejaContre }) : null;
  const valeurs = {
    article: plein(article?.nom) || null,
    prix: article && R.estNombre(article.vente) ? F.montantRond(article.vente) : null,
    contre: verdict?.verdict === 'contre' ? F.montantRond(verdict.contreOffre) : null,
  };
  const manque = new Set();
  const rempli = texte.replace(/\{([^{}]*)\}/g, (tout, cle) => {
    if (valeurs[cle]) return valeurs[cle];
    manque.add(cle);
    return tout;
  });
  return { texte: rempli, manque: [...manque] };
}

/** Pourquoi un champ n'est pas rempli, et quoi faire. */
export function raisonManque(cle, { article, offre, dejaContre = false }, reglages) {
  if (!CHAMPS_REPONSE.includes(cle)) return `Je ne connais pas {${cle}}. Utilise {article}, {prix} ou {contre}.`;
  if (!article) return 'Choisis un article.';
  if (cle === 'article') return "Cet article n'a pas de nom.";
  if (cle === 'prix') return "Cet article n'a pas de prix de vente.";
  if (!R.estNombre(offre)) return "Écris l'offre de l'acheteur.";
  const v = R.verdictOffre(offre, article, reglages, { dejaContre });
  if (v.insiste) return 'Tu as déjà fait ta contre-offre : utilise plutôt « Offre trop basse ».';
  return { accepter: "Pas besoin de contre-offre : l'offre est à accepter.", refuser: 'Offre trop basse : utilise plutôt « Offre trop basse ».', inconnu: "Il manque le prix d'achat ou le prix minimum de cet article." }[v.verdict] || "Écris l'offre de l'acheteur.";
}
