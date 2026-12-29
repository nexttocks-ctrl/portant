// Portant : lecture et écriture des données dans Chrome (chrome.storage.local).
//
// - « portant » : toutes les données (articles, commandes, réglages, compteur de numéros).
// - « portant_revision » : un numéro qui augmente à chaque écriture. Un onglet qui n'a pas le bon
//   numéro est en retard : il recharge les données au lieu de les écraser.
// - « portant_instantanes » + « portant_instantane_… » : sauvegardes automatiques, compressées.
// - « portant_brouillons » : commandes en cours de saisie.
// - « portant_suivi » : date de la dernière sauvegarde dans un fichier.
// - « portant_vinted_cle » et « portant_vinted_lecture » : voir vinted/connexion.js. Jamais dans une sauvegarde.

import { VERSION_DONNEES, REGLAGES_PAR_DEFAUT, annonceVide, proVide, suiviVide } from './regles.js';

const CLE_DONNEES = 'portant';
const CLE_REVISION = 'portant_revision';
const CLE_BROUILLONS = 'portant_brouillons';
const CLE_SUIVI = 'portant_suivi';
const CLE_INDEX = 'portant_instantanes';
const PREFIXE_INSTANTANE = 'portant_instantane_';

/** Combien de sauvegardes automatiques garder : avant un gros changement, et une par jour. */
const A_GARDER = { changement: 12, jour: 14 };

export class ErreurDonnees extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function donneesVides() {
  return {
    versionDonnees: VERSION_DONNEES, prochainCode: 1, articles: [], commandes: [], mouvements: [], operationsTelephone: [],
    reglages: structuredClone(REGLAGES_PAR_DEFAUT),
  };
}

/* ------------------------------------------------------- Conversion des données */

/**
 * Conversions d'une version à la suivante. Pour en ajouter une : augmenter VERSION_DONNEES et ajouter une ligne.
 */
export const CONVERSIONS = {
  // Étape 2 : chaque article reçoit de quoi écrire son annonce. Rien d'autre ne change.
  1: (d) => ({ ...d, articles: d.articles.map((a) => ({ ...a, annonce: annonceVide() })) }),
  // Étapes 3 à 5 : suivi des envois, porte-monnaie, planning, échanges avec le téléphone. Les anciennes ventes restent à classer.
  2: (d) => ({ ...d, mouvements: [], operationsTelephone: [], articles: d.articles.map((a) => ({ ...a, ...suiviVide() })) }),
  // Lien avec une commande lue par l'accès officiel Vinted Pro (« commande:ligne »).
  3: (d) => ({ ...d, articles: d.articles.map((a) => ({ ...a, vintedId: a.vintedId ?? null })) }),
  // Publication par l'accès officiel : choix de Vinted, photos en ligne, jour prévu.
  4: (d) => ({ ...d, articles: d.articles.map((a) => ({ ...a, annonce: { ...a.annonce, pro: a.annonce.pro ?? proVide() } })) }),
};

export function convertir(donnees, { conversions = CONVERSIONS, cible = VERSION_DONNEES } = {}) {
  if (!donnees || typeof donnees !== 'object' || !Array.isArray(donnees.articles)
    || !Array.isArray(donnees.commandes) || !Number.isInteger(donnees.versionDonnees)) {
    throw new ErreurDonnees('illisibles', 'Ces données ne ressemblent pas à celles de Portant.');
  }
  if (donnees.versionDonnees > cible) {
    throw new ErreurDonnees('trop-recentes', 'Ces données viennent d\'une version plus récente de Portant. Mets l\'extension à jour avant de les ouvrir.');
  }
  let d = structuredClone(donnees);
  while (d.versionDonnees < cible) {
    const etape = conversions[d.versionDonnees];
    if (!etape) throw new ErreurDonnees('conversion', `Je ne sais pas convertir la version ${d.versionDonnees} des données.`);
    d = { ...etape(d), versionDonnees: d.versionDonnees + 1 };
  }
  d.reglages = { ...structuredClone(REGLAGES_PAR_DEFAUT), ...d.reglages };
  const plusGrandCode = d.articles.reduce((max, a) => Math.max(max, Number(a.code) || 0), 0);
  d.prochainCode = Math.max(Number(d.prochainCode) || 1, plusGrandCode + 1);
  return d;
}

/* ------------------------------------------------------------------ Compression */

export async function compresser(texte) {
  const flux = new Blob([texte]).stream().pipeThrough(new CompressionStream('gzip'));
  const octets = new Uint8Array(await new Response(flux).arrayBuffer());
  let binaire = '';
  for (let i = 0; i < octets.length; i += 0x8000) binaire += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(binaire);
}

export async function decompresser(base64) {
  const octets = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(flux).text();
}

/* --------------------------------------------------------------------- Stockage */

export class Stockage {
  /**
   * @param zone    chrome.storage.local, ou une zone en mémoire (exemple et tests)
   * @param options.verrou  empêche deux onglets d'écrire en même temps
   * @param options.ecoute  s'abonne aux changements faits par un autre onglet
   */
  constructor(zone, { verrou, ecoute } = {}) {
    this.zone = zone;
    let file = Promise.resolve();
    this.verrou = verrou || ((action) => {
      const suite = file.then(action, action);
      file = suite.catch(() => {});
      return suite;
    });
    this.ecoute = ecoute || (() => {});
  }

  async lire() {
    const brut = await this.zone.get([CLE_DONNEES, CLE_REVISION, CLE_BROUILLONS, CLE_SUIVI, CLE_INDEX]);
    const existe = brut[CLE_DONNEES] !== undefined;
    return {
      premiereFois: !existe,
      aConvertir: existe && brut[CLE_DONNEES].versionDonnees !== VERSION_DONNEES,
      brut: brut[CLE_DONNEES],
      donnees: existe ? convertir(brut[CLE_DONNEES]) : donneesVides(),
      revision: brut[CLE_REVISION] || 0,
      brouillons: brut[CLE_BROUILLONS] || {},
      suivi: brut[CLE_SUIVI] || {},
      instantanes: brut[CLE_INDEX] || [],
    };
  }

  /**
   * Écrit les données, sauf si un autre onglet a écrit entre-temps.
   * Renvoie { ok: true, revision } ou { ok: false } (onglet en retard : rien n'a été écrit).
   */
  enregistrer(donnees, revisionConnue) {
    return this.verrou(async () => {
      const actuelle = (await this.zone.get(CLE_REVISION))[CLE_REVISION] || 0;
      if (actuelle !== revisionConnue) return { ok: false };
      const revision = actuelle + 1;
      await this.zone.set({ [CLE_DONNEES]: donnees, [CLE_REVISION]: revision });
      return { ok: true, revision };
    });
  }

  /** Range une copie complète, avant un changement important ou une fois par jour. */
  creerInstantane(donnees, motif, type = 'changement', quand = new Date().toISOString()) {
    return this.verrou(async () => {
      const id = nouvelIdentifiant();
      const contenu = await compresser(JSON.stringify(donnees));
      const index = (await this.zone.get(CLE_INDEX))[CLE_INDEX] || [];
      const complet = [
        { id, le: quand, motif, type, articles: donnees.articles.length, commandes: donnees.commandes.length },
        ...index,
      ];
      const compte = { changement: 0, jour: 0 };
      const gardes = complet.filter((x) => (compte[x.type] += 1) <= A_GARDER[x.type]);
      await this.zone.set({ [PREFIXE_INSTANTANE + id]: contenu, [CLE_INDEX]: gardes });
      const perimes = complet.filter((x) => !gardes.includes(x)).map((x) => PREFIXE_INSTANTANE + x.id);
      if (perimes.length) await this.zone.remove(perimes);
      return gardes;
    });
  }

  async lireInstantane(id) {
    const cle = PREFIXE_INSTANTANE + id;
    const contenu = (await this.zone.get(cle))[cle];
    if (!contenu) throw new ErreurDonnees('absente', "Cette sauvegarde automatique n'existe plus.");
    return convertir(JSON.parse(await decompresser(contenu)));
  }

  ecrireBrouillons(brouillons) { return this.zone.set({ [CLE_BROUILLONS]: brouillons }); }
  ecrireSuivi(suivi) { return this.zone.set({ [CLE_SUIVI]: suivi }); }

  /** Prévient quand quelque chose change dans le stockage, depuis cet onglet ou un autre. */
  surveiller(rappel) {
    this.ecoute((changements) => {
      const valeur = (cle) => changements[cle]?.newValue;
      rappel({
        donnees: valeur(CLE_DONNEES), revision: valeur(CLE_REVISION), brouillons: valeur(CLE_BROUILLONS),
        suivi: valeur(CLE_SUIVI), instantanes: valeur(CLE_INDEX),
      });
    });
  }
}

const nouvelIdentifiant = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

/** Le vrai stockage de l'extension. */
export function stockageChrome() {
  return new Stockage(chrome.storage.local, {
    verrou: (action) => navigator.locks.request('portant-ecriture', action),
    ecoute: (rappel) => chrome.storage.onChanged.addListener((changements, zone) => {
      if (zone === 'local') rappel(changements);
    }),
  });
}

/** Un stockage en mémoire : rien n'est gardé. Sert au mode exemple et aux tests. */
export function zoneMemoire(contenu = {}) {
  const memoire = new Map(Object.entries(structuredClone(contenu)));
  return {
    async get(cles) {
      const liste = [].concat(cles);
      return Object.fromEntries(liste.filter((c) => memoire.has(c)).map((c) => [c, structuredClone(memoire.get(c))]));
    },
    async set(objet) { for (const [c, v] of Object.entries(objet)) memoire.set(c, structuredClone(v)); },
    async remove(cles) { for (const c of [].concat(cles)) memoire.delete(c); },
    cles: () => [...memoire.keys()],
  };
}
