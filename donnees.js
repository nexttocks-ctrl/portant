// Portant mobile : ce que le téléphone sait, et ce qu'il envoie au Mac.
//
// Tout est gardé sur le téléphone : l'application s'ouvre sans connexion, et les modifications attendent leur tour.
// Le téléphone envoie seulement ses modifications. Il ne parle jamais à Vinted.

import { Base, adresseDepot, connecter, lireConfig } from './js/nuage/firebase.js';
import { convertir, decompresser, donneesVides } from './js/stockage.js';
import * as X from './js/echange.js';
import { lireRecu } from './js/nuage/recu.js';

/* ------------------------------------------------------- Mémoire du téléphone */

let ouverture;
const ouvrir = () => (ouverture ||= new Promise((ok, non) => {
  const r = indexedDB.open('portant', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('tout');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => non(r.error);
}));
async function faire(mode, action) {
  const t = (await ouvrir()).transaction('tout', mode);
  const r = action(t.objectStore('tout'));
  return new Promise((ok, non) => { t.oncomplete = () => ok(r?.result); t.onerror = () => non(t.error); t.onabort = () => non(t.error); });
}
const lire = (cle) => faire('readonly', (s) => s.get(cle));
const garder = (cle, v) => faire('readwrite', (s) => (v === null ? s.delete(cle) : s.put(v, cle)));

/* ------------------------------------------------------------------ L'état */

export const etat = {
  pret: false, compte: null, mac: null, ops: [], vinted: null, alertes: [], photos: {}, versions: {},
  macVuLe: null, cle: null, appareil: null, porte: null, recus: [], recuLe: null, luJusqua: '', enLigne: true, erreur: null, d: donneesVides(),
};
let prevenir = () => {};
export const surveiller = (f) => { prevenir = f; };
let base = null;

export function recalculer() {
  const d = structuredClone(etat.mac?.donnees || donneesVides());
  X.appliquerOperations(d, etat.ops.map((o) => o.op));
  etat.d = d;
}

function brancher() {
  base = etat.compte && new Base(etat.compte, { surJeton: async (refresh) => { etat.compte = { ...etat.compte, refresh }; await garder('compte', etat.compte); } });
}

export async function demarrer() {
  const cles = ['compte', 'mac', 'ops', 'vinted', 'alertes', 'photos', 'versions', 'macVuLe', 'cle', 'appareil', 'porte', 'recus', 'recuLe', 'luJusqua'];
  const lus = await Promise.all(cles.map(lire));
  cles.forEach((c, i) => { if (lus[i] !== undefined) etat[c] = lus[i]; });
  // Une nouvelle version de Portant peut ranger les données autrement.
  if (etat.mac) { try { etat.mac.donnees = convertir(etat.mac.donnees); } catch { etat.mac = null; etat.versions = {}; } }
  recalculer(); brancher();
  etat.pret = true; prevenir();
}

export async function entrer(code, email, motDePasse) {
  const config = lireConfig(code);
  if (!config) throw new Error('Ce code n\'est pas celui de Portant. Copie-le à nouveau sur le Mac, dans Réglages.');
  const compte = await connecter(config, email, motDePasse);
  await new Base(compte).lire('mac/etat'); // vérifie que la base répond
  etat.compte = compte; await garder('compte', compte);
  brancher(); etat.erreur = null; prevenir();
  await actualiser();
}
/** Efface tout du téléphone. Le Mac et la base ne changent pas. */
export async function sortir() {
  if (base && etat.appareil) await base.supprimer(`appareils/${etat.appareil.id}`).catch(() => {});
  if (base && etat.porte) await base.supprimer(`entree/${etat.porte}`).catch(() => {});
  await faire('readwrite', (s) => s.clear());
  Object.assign(etat, { compte: null, mac: null, ops: [], vinted: null, alertes: [], photos: {}, versions: {}, macVuLe: null, cle: null, appareil: null, porte: null, recus: [], recuLe: null, luJusqua: '', erreur: null });
  recalculer(); brancher(); prevenir();
}

/* ------------------------------------------------------------ Mac → téléphone */

async function lireCopie(n, copie) {
  const p = await Promise.all(Array.from({ length: n }, (_, i) => base.lire(`mac/p${i}`)));
  if (p.some((x) => x?.copie !== copie)) return null; // une copie plus récente arrive : on la prendra au prochain tour
  return convertir(JSON.parse(await decompresser(p.map((x) => x.texte).join(''))));
}

let enCours = null;
export const actualiser = () => (enCours ||= tour().finally(() => { enCours = null; }));
async function tour() {
  if (!base) return;
  const b = base;
  try {
    await envoyer();
    await releverDepot(b);
    const e = await b.lire('mac/etat');
    if (b !== base) return; // déconnecté pendant la lecture
    etat.enLigne = true; etat.erreur = null;
    if (e) {
      etat.macVuLe = e.le; etat.cle = e.cle;
      const v = { ...etat.versions };
      if (e.copie && e.copie !== v.copie) {
        const donnees = await lireCopie(e.morceaux, e.copie);
        if (donnees) {
          const vues = new Set(donnees.operationsTelephone);
          etat.mac = { le: e.copieLe, donnees };
          etat.ops = etat.ops.filter((o) => !vues.has(o.op.id));
          recalculer(); v.copie = e.copie;
          await garder('mac', etat.mac); await garder('ops', etat.ops);
        }
      }
      if (e.vinted !== v.vinted) { etat.vinted = await b.lire('mac/vinted'); v.vinted = e.vinted; await garder('vinted', etat.vinted); }
      if (e.alertes !== v.alertes) { etat.alertes = (await b.lire('mac/alertes'))?.liste || []; v.alertes = e.alertes; await garder('alertes', etat.alertes); }
      etat.versions = v;
      await Promise.all([garder('versions', v), garder('macVuLe', etat.macVuLe), garder('cle', etat.cle)]);
      prevenir();
      await photos(b, e.photos || {});
    }
    if (b === base) await traiterRecus();
    if (b === base) await verifierNotifications();
  } catch (e) {
    if (b !== base) return;
    etat.enLigne = e.code !== 'hors-ligne';
    etat.erreur = e.code === 'hors-ligne' ? null : { code: e.code || 'autre', message: e.message };
  }
  prevenir();
}
/** Seulement les photos nouvelles ou changées. */
async function photos(b, voulues) {
  const aLire = Object.entries(voulues).filter(([id, v]) => etat.photos[id]?.v !== v);
  const enTrop = Object.keys(etat.photos).filter((id) => !(id in voulues));
  if (!aLire.length && !enTrop.length) return;
  const p = { ...etat.photos };
  for (const id of enTrop) delete p[id];
  for (let i = 0; i < aLire.length; i += 6) {
    await Promise.all(aLire.slice(i, i + 6).map(async ([id, v]) => { const x = await b.lire(`photos/${id}`); if (/^data:image\/jpeg;base64,/.test(x?.image || '')) p[id] = { v, image: x.image }; }));
  }
  if (b !== base) return;
  etat.photos = p; await garder('photos', p);
}

/* ------------------------------------------------------------ Téléphone → Mac */

const ATTENTE = 9000; // le temps de toucher « Annuler »
let minuterie;
export async function noter(op) {
  etat.ops = [...etat.ops, { op, le: Date.now(), parti: false }];
  recalculer(); prevenir();
  await garder('ops', etat.ops);
  clearTimeout(minuterie); minuterie = setTimeout(actualiser, ATTENTE + 200);
}
/** Possible tant que la modification n'est pas partie. */
export async function retirer(id) {
  const o = etat.ops.find((x) => x.op.id === id);
  if (!o || o.parti || etat.ops.some((x) => x.op.article === o.op.article && x.le > o.le)) return false;
  etat.ops = etat.ops.filter((x) => x !== o);
  recalculer(); prevenir();
  await garder('ops', etat.ops);
  return true;
}
async function envoyer(tout = false) {
  const prets = etat.ops.filter((o) => !o.parti && (tout || Date.now() - o.le >= ATTENTE));
  if (!prets.length) return;
  for (const o of prets) o.parti = true; // plus annulable dès que l'envoi commence
  try { await base.lot(prets.map((o) => [`operations/${o.op.id}`, o.op])); } catch (e) { for (const o of prets) o.parti = false; throw e; }
  await garder('ops', etat.ops);
}
/** L'application passe à l'arrière-plan : on n'attend plus. */
export const partirMaintenant = () => { if (base) envoyer(true).catch(() => {}); };

/* ------------------------------------------------------------------- Alertes */

/** Les alertes du Mac et les notifications recopiées par l'iPhone, les plus récentes d'abord. */
export const toutesAlertes = () => [...etat.recus, ...etat.alertes].sort((a, b) => (a.le < b.le ? 1 : -1));
export const nonLues = () => toutesAlertes().filter((a) => a.le > etat.luJusqua).length;
export async function toutLu() {
  const dernier = toutesAlertes().reduce((m, a) => (a.le > m ? a.le : m), etat.luJusqua);
  if (dernier === etat.luJusqua) return;
  etat.luJusqua = dernier; await garder('luJusqua', dernier); prevenir();
}

/* ----------------------- Notifications de Vinted, recopiées par l'iPhone */

let traiter = null;
/** Ce que l'application fait seule d'une alerte neuve : f(alerte) renvoie { fait, article } ou null. */
export const surRecu = (f) => { traiter = f; };
/** Annulé : l'alerte reprend son bouton. */
export async function oublierFait(id) { etat.recus = etat.recus.map(({ fait, article, ...a }) => (a.id === id ? a : { ...a, ...(fait ? { fait, article } : {}) })); await garder('recus', etat.recus); prevenir(); }
async function traiterRecus() {
  if (!traiter || !etat.recus.some((a) => a.aFaire)) return;
  // La plus ancienne d'abord : une annonce partagée puis vendue se suivent dans l'ordre.
  const faits = new Map();
  for (const a of [...etat.recus].reverse()) if (a.aFaire) { try { faits.set(a.id, await traiter(a)); } catch { faits.set(a.id, null); } }
  etat.recus = etat.recus.map(({ aFaire, ...a }) => (aFaire ? { ...a, ...faits.get(a.id) } : a));
  await garder('recus', etat.recus);
}
async function releverDepot(b) {
  if (!etat.porte) return;
  const l = await b.lister(`entree/${etat.porte}/recus`);
  if (!l.length || b !== base) return;
  const connus = new Set(etat.recus.map((a) => a.id));
  etat.recus = [...l.map(lireRecu).filter((a) => a && !connus.has(a.id)).map((a) => ({ ...a, aFaire: true })), ...etat.recus].sort((x, y) => (x.le < y.le ? 1 : -1)).slice(0, 100);
  etat.recuLe = etat.recus[0]?.le ?? etat.recuLe;
  await garder('recus', etat.recus); await garder('recuLe', etat.recuLe); // gardé ici avant d'effacer là-bas
  for (let i = 0; i < l.length; i += 300) await b.lot(l.slice(i, i + 300).map((d) => [`entree/${etat.porte}/recus/${d.id}`, null]));
}
export const adresse = () => (etat.compte && etat.porte ? adresseDepot(etat.compte, etat.porte) : null);
export async function ouvrirPorte() {
  const cle = b64(crypto.getRandomValues(new Uint8Array(32)));
  await base.ecrire(`entree/${cle}`, { le: Date.now() });
  etat.porte = cle; await garder('porte', cle); prevenir();
}
/** L'ancienne adresse ne marche plus. Les alertes déjà reçues restent. */
export async function fermerPorte() {
  await releverDepot(base).catch(() => {});
  await base.supprimer(`entree/${etat.porte}`);
  etat.porte = null; await garder('porte', null); prevenir();
}

/* -------------------------------------------------------------- Notifications */

export const TYPES = { message: 'Messages', offre: 'Offres', vente: 'Ventes', colis: 'Colis et livraisons', argent: 'Argent reçu', annonce: 'Nouvelles annonces', probleme: 'Problèmes', rappel: 'Rappels du matin', systeme: 'Infos de Portant' };
export const notificationsPossibles = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const octets = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const b64 = (o) => btoa(String.fromCharCode(...new Uint8Array(o))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const memeCle = (a, cle) => !a.options?.applicationServerKey || b64(a.options.applicationServerKey) === cle;

async function abonner() {
  const sw = await navigator.serviceWorker.ready;
  let a = await sw.pushManager.getSubscription();
  if (a && !memeCle(a, etat.cle)) { await a.unsubscribe(); a = null; }
  return a || sw.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: octets(etat.cle) });
}
const nomAppareil = () => (/iPhone/.test(navigator.userAgent) ? 'iPhone' : /iPad/.test(navigator.userAgent) ? 'iPad' : /Android/.test(navigator.userAgent) ? 'Android' : 'Ordinateur');
async function ranger(champs) {
  const suite = { types: Object.fromEntries(Object.keys(TYPES).map((t) => [t, true])), ...etat.appareil, ...champs };
  const { id, ...reste } = suite;
  await base.ecrire(`appareils/${id}`, reste);
  const { essai, ...garde } = suite;
  etat.appareil = garde; await garder('appareil', garde); prevenir();
}
/** À appeler directement depuis un toucher : l'iPhone l'exige. */
export async function activerNotifications() {
  if (!etat.cle) throw new Error('Attends que le Mac soit relié, puis réessaie.');
  if (await Notification.requestPermission() !== 'granted') throw new Error('Les notifications sont refusées. Autorise-les dans les réglages du téléphone, à « Portant ».');
  const a = (await abonner()).toJSON();
  await ranger({ id: etat.appareil?.id || crypto.randomUUID(), nom: nomAppareil(), endpoint: a.endpoint, p256dh: a.keys.p256dh, auth: a.keys.auth, le: new Date().toISOString() });
}
export async function couperNotifications() {
  const sw = await navigator.serviceWorker.ready;
  await (await sw.pushManager.getSubscription())?.unsubscribe();
  await base.supprimer(`appareils/${etat.appareil.id}`);
  etat.appareil = null; await garder('appareil', null); prevenir();
}
export const choisirType = (type, oui) => ranger({ types: { ...etat.appareil.types, [type]: oui } });
export const demanderEssai = () => ranger({ essai: Date.now() });

/** Le téléphone peut changer d'adresse de notification, ou le Mac de clé : on remet la bonne. */
async function verifierNotifications() {
  if (!etat.appareil || !etat.cle || !notificationsPossibles() || Notification.permission !== 'granted') return;
  const a = (await abonner()).toJSON();
  if (a.endpoint !== etat.appareil.endpoint) await ranger({ endpoint: a.endpoint, p256dh: a.keys.p256dh, auth: a.keys.auth, le: new Date().toISOString() });
}
