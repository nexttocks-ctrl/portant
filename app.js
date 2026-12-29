// Portant mobile : les écrans du téléphone.
//
// Les règles viennent des fichiers du Mac (regles.js, actions.js, annonces.js, echange.js), copiés tels quels par outils/preparer-telephone.mjs.
// L'état affiché = la copie du Mac + les modifications du téléphone (voir donnees.js). Rien n'est jamais envoyé à Vinted.
import * as D from './donnees.js';
import { articleDeAlerte, traiterAlerte } from './automatique.js';
import * as R from './js/regles.js';
import * as F from './js/format.js';
import * as A from './js/actions.js';
import * as N from './js/annonces.js';
import * as X from './js/echange.js';
import * as V from './js/vinted/rapprochement.js';
import { donneesExemple } from './js/exemple.js';

const $ = (id) => document.getElementById(id);
const S = D.etat;
let exemple = null; // données inventées, jamais enregistrées ni envoyées
const E = {
  get d() { return exemple ? exemple.d : S.d; }, get vinted() { return exemple ? exemple.vinted : S.vinted; }, get alertes() { return exemple ? exemple.alertes : D.toutesAlertes(); },
  occupe: {}, erreurs: {}, vue: 'accueil', filtre: 'stock', cherche: '', choisi: null, onglet: 'annonces', vend: null,
};
const REPONSE = { article: '', offre: '', deja: false, alerte: null, libre: '' };
const AJOUT_VIDE = { nom: '', marque: '', categorie: '', taille: '', etat: '', achat: '', vente: '' };
const AJOUT = { ...AJOUT_VIDE };
const ENTREE = { code: '', email: '' };

const TRACES = {
  offre: 'M12.600 2.600A2 2 0 0 0 11.200 2H4a2 2 0 0 0-2 2v7.200a2 2 0 0 0 .6 1.400l8.700 8.700a2.400 2.400 0 0 0 3.400 0l6.600-6.600a2.400 2.400 0 0 0 0-3.400zM7.500 7.500h.01',
  message: 'M21 11.500a8.400 8.400 0 0 1-12.300 7.400L3 21l2.100-5.700A8.400 8.400 0 1 1 21 11.500z',
  vente: 'M20 6 9 17l-5-5',
  colis: 'M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
  plus: 'M12 5v14M5 12h14', copie: 'M9 9h11v11H9zM5 15H4V4h11v1', alerte: 'M12 9v4M12 17h.01M10.300 3.900 1.800 18a2 2 0 0 0 1.700 3h17a2 2 0 0 0 1.700-3L13.700 3.900a2 2 0 0 0-3.400 0z',
  maison: 'M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z', retour: 'm15 18-6-6 6-6', droite: 'm9 18 6-6-6-6',
  image: 'M3 4h18v16H3zM3 16l5-5 4 4 3-3 6 6M15.500 8.500h.01', cintre: 'M12 9V7.800a2.400 2.400 0 1 0-2.400-2.400M12 9l9 6.600c1 .8.5 2.400-.8 2.400H3.800c-1.300 0-1.800-1.600-.8-2.400z',
  cloche: 'M6 9a6 6 0 1 1 12 0c0 6 2.500 7.500 2.500 7.500h-17S6 15 6 9M10 20.500a2.300 2.300 0 0 0 4 0', sac: 'M5 8h14l1 13H4zM8.500 8V6.500a3.500 3.500 0 0 1 7 0V8',
  argent: 'M3 6h18v12H3zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM6.500 12h.01M17.500 12h.01', reglages: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  rappel: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', systeme: 'M12 11v5M12 8h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
};
Object.assign(TRACES, { annonce: TRACES.cintre, probleme: TRACES.alerte });

/** Fabrique un élément. Les textes sont toujours posés comme du texte, jamais comme du code. */
function h(nom, props, ...enfants) {
  const e = document.createElement(nom);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'value') e.value = v;
    else if (k === 'c') e.style.setProperty('--c', v);
    else if (k === 'gauche') e.style.left = v + '%';
    else e.setAttribute(k, v === true ? '' : v);
  }
  // En français, un signe double ou un guillemet ne part jamais seul à la ligne.
  e.append(...enfants.flat().filter((x) => x !== null && x !== undefined && x !== false).map((x) => (typeof x === 'string' ? x.replace(/« /g, '«\u00a0').replace(/ ([»?!:;€])/g, '\u00a0$1') : x)));
  return e;
}
function ico(n) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', TRACES[n]); s.append(p);
  return s;
}
/** Le moment d'un changement, toujours après le précédent : créer puis vendre dans le même instant restent dans l'ordre. */
let dernierMoment = 0;
const moment = () => { dernierMoment = Math.max(Date.now(), dernierMoment + 1); return new Date(dernierMoment).toISOString(); };
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/* ------------------------------------------------------------------ Données */

const jour = () => F.aujourdhui();
const reglages = () => E.d.reglages;
const trouver = (id) => E.d.articles.find((a) => a.id === id);
const estNouveau = (a) => !exemple && S.ops.some((o) => o.op.type === 'ajout' && o.op.article === a.id);
const codeDe = (a) => (estNouveau(a) ? 'Nouveau' : a.code);

/** Fait un changement sur un article : on garde seulement ce qui change, avec sa valeur d'avant. */
function faire(id, action, message) {
  const avant = trouver(id);
  if (!avant) return;
  const t = structuredClone(E.d), date = jour(), quand = moment();
  action(t, { quand, date });
  const o = X.operationChamps(avant, t.articles.find((a) => a.id === id), { id: uid(), quand, date });
  // Le Mac efface lui-même le lien d'une vente annulée : un Mac pas encore à jour refuserait ce champ.
  if (o?.apres.statut === 'stock') { delete o.apres.vintedId; delete o.avant.vintedId; }
  if (o) noter(o, message);
}
function noter(op, message) {
  if (exemple) { X.appliquerOperations(exemple.d, [op]); mot('Exemple : rien n\'est enregistré.'); dessiner(); return; }
  D.noter(op).catch(() => mot('Ton téléphone n\'a pas pu garder ce changement. Refais-le.'));
  if (message) mot(message, async () => { if (!(await D.retirer(op.id))) mot('C\'est déjà parti vers le Mac. Refais le changement inverse.'); });
}
function creer(apres, message) {
  const id = crypto.randomUUID();
  noter({ id: uid(), quand: moment(), date: jour(), type: 'ajout', article: id, apres }, message);
  return id;
}

/* ------------------------------------------------------------------ Petits messages */

let minuterie;
function mot(texte, annuler) {
  const z = $('mot');
  z.replaceChildren(h('span', {}, texte), annuler ? h('button', { onclick: () => { z.hidden = true; annuler(); } }, 'Annuler') : '');
  z.hidden = false; clearTimeout(minuterie); minuterie = setTimeout(() => { z.hidden = true; }, annuler ? 8000 : 4500);
}
async function copierSimple(t, message) { try { await navigator.clipboard.writeText(t); mot(message); return true; } catch { mot('Ton téléphone n\'a pas voulu copier. Garde le doigt sur le texte pour le copier.'); return false; } }

/* ------------------------------------------------------------------ Pages */

const PAGES = [['accueil', 'Accueil', 'maison'], ['stock', 'Stock', 'cintre'], ['vinted', 'Vinted', 'sac'], ['livraisons', 'Livraisons', 'colis'], ['alertes', 'Alertes', 'cloche']];
const PARENT = { planning: 'accueil', bilan: 'accueil', article: 'stock', ajouter: 'stock', repondre: 'alertes', reglages: 'accueil' };
function aller(v) { if (location.hash.slice(1) === v) { E.vue = v; dessiner(true); } else location.hash = v; }
function quand(iso) {
  const d = new Date(iso); if (isNaN(d)) return '';
  const j = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const n = Math.round((j(new Date()) - j(d)) / 864e5), hm = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return n === 0 ? `aujourd’hui à ${hm}` : n === 1 ? `hier à ${hm}` : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}
const bandeau = (icone, ...contenu) => h('div', { class: 'etat' }, ico(icone), h('div', { style: 'flex:1' }, ...contenu));
const RETARD = 25 * 60000;
/** Ce qui empêche d'être à jour, du plus grave au moins grave. Une seule chose à la fois. */
function bandes() {
  if (exemple) return [h('div', { class: 'etat', style: 'align-items:center' }, h('span', { style: 'flex:1' }, 'Exemple inventé'), h('button', { onclick: quitterExemple }, 'Quitter l’exemple'))];
  if (S.erreur) return [bandeau('alerte', S.erreur.message, S.erreur.code === 'connexion' ? h('div', {}, h('button', { style: 'margin-top:8px', onclick: () => aller('reglages') }, 'Se reconnecter')) : '')];
  if (!S.enLigne) return [bandeau('alerte', 'Pas de connexion. Tes modifications partiront dès qu’elle revient.')];
  if (!S.macVuLe) return [bandeau('alerte', 'J’attends la première copie de ton Mac. Laisse Chrome ouvert dessus.')];
  if (Date.now() - S.macVuLe > RETARD) return [bandeau('alerte', `Ton Mac n’a rien envoyé depuis ${quand(S.macVuLe)}. Sans Chrome ouvert sur le Mac, pas de nouvelles de Vinted.`)];
  return [];
}
function dessinVide() {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 420 190'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = '<defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#C9D5EE"/><stop offset="1" stop-color="#5A698A"/></linearGradient></defs>' +
    [[92, '#223357', -4], [212, '#FF7A59', 0], [330, '#223357', 4]].map(([x, f, r]) => `<g transform="rotate(${r} ${x} 24)"><path d="M${x} 24v28" stroke="#C9D5EE" stroke-width="3" fill="none"/><path d="M${x - 46} 74l30-22h32l30 22v88a8 8 0 0 1-8 8h-76a8 8 0 0 1-8-8z" fill="${f}"/><circle cx="${x}" cy="66" r="5" fill="#0F1B34"/><path d="M${x - 28} 100h56M${x - 28} 118h56M${x - 28} 136h34" stroke="${f === '#FF7A59' ? '#2b0d04' : '#75819B'}" stroke-width="6" stroke-linecap="round"/></g>`).join('') +
    '<rect x="6" y="16" width="408" height="10" rx="5" fill="url(#g)"/>';
  return s;
}
const retour = (vue, nom) => h('button', { class: 'nu retour', onclick: () => aller(vue) }, ico('retour'), nom);
const ouvrirArticle = (id) => { E.choisi = id; E.vend = null; try { sessionStorage.setItem('portant-article', id); } catch { /* sans gravité */ } aller('article'); };
const filtrer = (f) => { E.filtre = f; E.cherche = ''; aller('stock'); };
const repondreA = (article) => { Object.assign(REPONSE, { article: article || '', offre: '', deja: false, alerte: null, libre: '' }); aller('repondre'); };
/** Alerte de vente : ouvre l'article, prêt à marquer vendu. Rien n'est enregistré sans validation. */
function noterVente(a) {
  const article = articleDeAlerte(a, E.d.articles);
  if (article) { ouvrirArticle(article.id); E.vend = article.id; dessiner(true); } else { filtrer('stock'); mot('Choisis l’article vendu, puis touche « Vendre ».'); }
}
/** Depuis une alerte : l'offre et l'article sont déjà choisis, s'ils sont reconnus sans doute possible. */
function repondreAlerte(a) {
  const prix = [...`${a.titre} ${a.texte}`.matchAll(/(\d+(?:[.,]\d{1,2})?)\s*€/g)].map((m) => m[1]);
  Object.assign(REPONSE, { article: articleDeAlerte(a, E.d.articles)?.id || '', offre: a.type === 'offre' && prix.length === 1 ? prix[0] : '', deja: false, alerte: a, libre: '' });
  aller('repondre');
}
/** Copie la réponse, puis ouvre Vinted. C'est la personne qui colle et envoie. */
async function copierEtOuvrir(texte) {
  if (!(await copierSimple(texte, 'Réponse copiée. Colle-la dans Vinted.'))) return;
  const lien = h('a', { hidden: true, href: versVinted(REPONSE.alerte?.lien) || 'https://www.vinted.fr/inbox', target: '_blank', rel: 'noopener noreferrer' });
  document.body.append(lien); lien.click(); lien.remove();
}
const segments = (options, valeur, choisir) => h('div', { class: 'segments', role: 'group' }, options.map(([c, t]) => h('button', { 'aria-pressed': c === valeur ? 'true' : 'false', onclick: () => choisir(c) }, t)));

/** La photo gardée sur le Mac, sinon celle de l'annonce Vinted, sinon un cintre. */
const annonceDe = (a) => { const n = /\/items\/(\d+)/.exec(a.lienVinted || '')?.[1]; return n ? E.vinted?.annonces.find((x) => x.id === n) : null; };
function photo(a, annonce = a && annonceDe(a), classe = 'photo') {
  const src = (a && !exemple && S.photos[a.id]?.image) || annonce?.photo;
  const vide = () => h('span', { class: 'photo', 'aria-hidden': 'true' }, ico('cintre'));
  if (!src) return classe === 'photo' ? vide() : '';
  const i = h('img', { class: classe, src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer' });
  i.addEventListener('error', () => i.replaceWith(classe === 'photo' ? vide() : ''));
  return i;
}

/* --------------------------------------------------------------- Connexion */

const surIPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installee = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let inviteAndroid = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); inviteAndroid = e; dessiner(); });

function carteInstaller() {
  if (installee) return '';
  return h('section', { class: 'carte' }, h('h3', {}, 'Mets d’abord Portant sur ton écran d’accueil'),
    inviteAndroid ? h('button', { class: 'principal', onclick: async () => { await inviteAndroid.prompt(); inviteAndroid = null; dessiner(true); } }, 'Installer Portant')
      : h('ol', { class: 'pas' }, (surIPhone ? ['Dans Safari, touche le bouton Partager (le carré avec une flèche vers le haut).', 'Choisis « Sur l’écran d’accueil », puis « Ajouter ».', 'Ferme Safari et ouvre Portant depuis ton écran d’accueil. Connecte-toi là-bas.'] : ['Dans Chrome, ouvre le menu à trois points.', 'Choisis « Ajouter à l’écran d’accueil », puis « Installer ».', 'Ouvre Portant depuis ton écran d’accueil.']).map((t) => h('li', {}, t))),
    surIPhone && h('p', { class: 'gris petit' }, 'Sur iPhone, les notifications marchent seulement depuis l’écran d’accueil.'));
}
function formConnexion() {
  const lier = (k) => (e) => { ENTREE[k] = e.target.value; };
  return h('form', { class: 'carte', onsubmit: async (e) => {
    e.preventDefault(); if (E.occupe.entrer) return;
    const mdp = $('c-mdp').value; E.occupe.entrer = true; delete E.erreurs.entrer; $('c-bouton').disabled = true; $('c-bouton').textContent = 'Connexion…';
    try { await D.entrer(ENTREE.code, ENTREE.email, mdp); ENTREE.code = ''; aller('accueil'); } catch (x) { E.erreurs.entrer = x.message; }
    delete E.occupe.entrer; dessiner(true);
  } }, h('h3', {}, 'Connexion'), h('p', { class: 'gris' }, 'Sur ton Mac, dans Portant : Réglages, puis « Portant sur le téléphone ». Copie le code et colle-le ici.'),
    h('label', { for: 'c-code' }, 'Code du Mac', h('input', { id: 'c-code', placeholder: 'PORTANT2:…', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false', value: ENTREE.code, oninput: lier('code') })),
    h('label', { for: 'c-email' }, 'Adresse e-mail', h('input', { id: 'c-email', type: 'email', autocomplete: 'username', value: ENTREE.email, oninput: lier('email') })),
    h('label', { for: 'c-mdp' }, 'Mot de passe de Portant', h('input', { id: 'c-mdp', type: 'password', autocomplete: 'current-password' })),
    E.erreurs.entrer && h('p', { class: 'alerte', role: 'alert' }, ico('alerte'), E.erreurs.entrer),
    h('button', { class: 'principal', id: 'c-bouton', style: 'min-height:54px' }, 'Me connecter'));
}
function pageEntree() {
  return [h('div', { class: 'vide' }, dessinVide(), h('h2', {}, 'Ton stock, dans ta poche')), carteInstaller(), formConnexion(), h('button', { class: 'nu', onclick: voirExemple }, 'Voir un exemple')];
}

/* ---------------------------------------------------------------- Accueil */

const A_FAIRE = {
  envoyer: ['Colis à envoyer', () => aller('livraisons')], livraison: ['Articles à réceptionner', () => aller('livraisons')], 'sans-prix': ['Articles sans prix de vente', () => filtrer('sans-prix')],
  'en-ligne': ['Annonces à mettre en ligne', () => filtrer('hors-ligne')], republier: ['Annonces à republier', () => aller('planning')], masquees: ['Annonces masquées par Vinted', () => filtrer('masquees')],
};
function pageAccueil() {
  const mois = R.moisDe(jour()), r = R.resumeDuMois(E.d.articles, mois, reglages()), but = R.objectifDuMois(reglages(), mois), p = R.porteMonnaie(E.d, jour());
  const part = but > 0 ? Math.min(100, Math.max(0, (r.benefice / but) * 100)) : 0;
  const ligne = (n, nom, f) => h('button', { class: 'tache', onclick: f }, h('b', {}, n), h('span', {}, nom), ico('droite'));
  const nonLus = (E.vinted?.messages || []).filter((m) => m.nonLu).length;
  const aAjouter = annoncesVinted().filter((x) => !x.article).length;
  const aVerif = ventesAVerifier().length;
  const taches = [aVerif && ligne(aVerif, aVerif > 1 ? 'Ventes Vinted à vérifier' : 'Vente Vinted à vérifier', () => { E.onglet = 'ventes'; aller('vinted'); }), nonLus && ligne(nonLus, nonLus > 1 ? 'Messages non lus sur Vinted' : 'Message non lu sur Vinted', () => aller('alertes')), aAjouter && ligne(aAjouter, 'Annonces Vinted à ajouter au stock', () => { E.onglet = 'annonces'; aller('vinted'); }),
    ...R.chosesAFaire(E.d, reglages(), jour()).filter((x) => A_FAIRE[x.cle] && x.nombre).map((x) => ligne(x.nombre, ...A_FAIRE[x.cle]))].filter(Boolean);
  return [bandes(), !exemple && !S.appareil && D.notificationsPossibles() && carteNotifications(),
    h('section', { class: 'grand' }, h('p', { class: 'gris' }, `Bénéfice net ${F.deMois(mois)}`), h('p', { class: 'montant' + (r.benefice < 0 ? ' refuser' : '') }, F.montant(r.benefice)),
      but > 0 && h('div', { class: 'jauge', role: 'img', 'aria-label': `${Math.round(part)} % de l’objectif` }, h('i', { style: `width:${part}%` })), but > 0 && h('p', { class: 'gris petit' }, `Objectif ${F.montantRond(but)}, ${F.pluriel(r.nombre, 'vente')} ce mois-ci`)),
    h('div', { class: 'quatre' }, [['Chiffre d’affaires', F.montant(r.ca)], ['En attente chez Vinted', F.montant(p.enAttente)], ['Porte-monnaie', F.montant(p.disponible)], ['En stock', F.pluriel(E.d.articles.filter(R.estEnStock).length, 'article')]].map(([n, v]) => h('div', {}, h('span', { class: 'gris petit' }, n), h('b', {}, v)))),
    h('h3', { style: 'margin:26px 0 8px' }, 'À faire'),
    taches.length ? h('div', { class: 'taches' }, taches) : h('p', { class: 'gris' }, 'Rien pour le moment.'),
    h('div', { class: 'actions', style: 'margin-top:24px' }, h('button', { class: 'principal', onclick: () => aller('ajouter') }, ico('plus'), 'Ajouter un article'), h('button', { onclick: () => repondreA('') }, 'Répondre à un acheteur'), h('button', { onclick: () => aller('planning') }, 'Planning'), h('button', { onclick: () => aller('bilan') }, 'Bilan')),
    !exemple && h('p', { class: 'gris petit', style: 'margin-top:20px' }, etatEchange())];
}
function etatEchange() {
  const n = S.ops.length;
  return `${S.macVuLe ? `Mac vu ${quand(S.macVuLe)}.` : ''} ${n ? `${F.pluriel(n, 'modification')} en attente du Mac.` : 'Tout est synchronisé.'}`;
}

/* --------------------------------------------------------- Planning et bilan */

const PLAN = { id: null };
/** Le calendrier de republication, au pouce : touche un article, puis le jour. Les règles sont celles du Mac. */
function pagePlanning() {
  const places = R.planning(E.d.articles, jour()), libres = R.aPlanifier(E.d.articles, reglages(), jour());
  const choisi = [...places, ...libres].map((x) => x.article).find((a) => a.id === PLAN.id) || null;
  const prendre = (id) => { PLAN.id = PLAN.id === id ? null : id; dessiner(true); };
  const poser = (date) => {
    if (!choisi) { mot('Touche d’abord un article.'); return; }
    const refus = R.refusPlanning(choisi, date, E.d.articles, reglages(), jour());
    if (refus) { mot(refus); return; }
    PLAN.id = null; faire(choisi.id, (d, c) => A.planifier(d, choisi.id, date, c), `Prévu le ${F.dateFr(date)}.`); dessiner(true);
  };
  const retard = places.filter((x) => x.date < jour());
  const jeton = (a, note) => h('button', { class: 'article', 'aria-pressed': a.id === PLAN.id ? 'true' : 'false', onclick: () => prendre(a.id) }, photo(a), h('span', { class: 'nom' }, h('b', {}, a.nom || 'Sans nom'), h('small', {}, `${codeDe(a)}${note ? `, ${note}` : ''}`)));
  return [bandes(), retour('accueil', 'Accueil'), h('h2', { style: 'margin-bottom:8px' }, 'Planning'),
    !places.length && !libres.length ? h('p', { class: 'gris' }, 'Rien à republier. Les annonces en ligne apparaissent ici.') : [
      h('p', { class: 'gris' }, 'Touche un article, puis le jour où tu veux le republier. Les étapes se font ensuite sur ton Mac.'),
      choisi && h('section', { class: 'carte', style: 'margin-top:16px' }, h('b', {}, `${codeDe(choisi)} ${choisi.nom || 'Sans nom'}`), h('p', { class: 'gris' }, 'Choisis son jour dans le calendrier.'), h('div', { class: 'actions' }, choisi.republierLe && h('button', { onclick: () => { PLAN.id = null; faire(choisi.id, (d, c) => A.planifier(d, choisi.id, null, c), 'Retiré du planning.'); dessiner(true); } }, 'Retirer du planning'), h('button', { onclick: () => ouvrirArticle(choisi.id) }, 'Voir la fiche'), h('button', { class: 'nu', onclick: () => prendre(choisi.id) }, 'Annuler'))),
      retard.length > 0 && [h('h3', { class: 'section' }, 'En retard'), h('div', { class: 'articles' }, retard.map((x) => jeton(x.article, `prévu le ${F.dateFr(x.date)}`)))],
      h('div', { class: 'mois' }, ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j) => h('span', { class: 'gris petit', 'aria-hidden': 'true' }, j)),
        R.joursDuPlanning(R.lundiDe(jour())).map((date) => {
          const ici = places.filter((x) => x.date === date);
          return h('div', { class: `case-jour${date < jour() ? ' passe' : ''}${date === jour() ? ' ce-jour' : ''}` },
            h('button', { class: 'nu', disabled: date < jour(), 'aria-label': `${F.dateFr(date)}${ici.length ? `, ${F.pluriel(ici.length, 'article')}` : ''}`, onclick: () => poser(date) }, String(Number(date.slice(8)))),
            ici.map(({ article: a, reporte }) => h('button', { class: 'mini', 'aria-pressed': a.id === PLAN.id ? 'true' : 'false', 'aria-label': `${codeDe(a)} ${a.nom}${reporte ? ', réservé donc repoussé' : ''}`, onclick: () => prendre(a.id) }, photo(a))));
        })),
      h('h3', { class: 'section' }, 'À placer'), libres.length ? h('div', { class: 'articles' }, libres.slice(0, 60).map((x) => jeton(x.article, x.jours === null ? 'en ligne' : `en ligne depuis ${F.pluriel(x.jours, 'jour')}`))) : h('p', { class: 'gris' }, 'Tout est placé.')]];
}

const BILAN = { duree: 'mois', date: null };
function pageBilan() {
  const date = BILAN.date || jour(), b = R.bilan(E.d, BILAN.duree, date, reglages());
  const titre = { jour: b.debut === jour() ? 'Aujourd’hui' : F.dateFr(b.debut), semaine: `Du ${F.dateCourte(b.debut)} au ${F.dateFr(b.fin)}`, mois: F.moisFr(R.moisDe(b.debut)) }[BILAN.duree];
  const bouger = (n) => { BILAN.date = R.periodeVoisine(BILAN.duree, date, n); dessiner(true); };
  const rang = (nom, f) => h('div', { class: 'rang' }, h('div', {}, nom), h('div', { class: 'droite' }, h('b', {}, f(b)), h('p', { class: 'gris petit' }, `avant : ${f(b.precedent)}`)));
  return [bandes(), retour('accueil', 'Accueil'), h('h2', { style: 'margin-bottom:16px' }, 'Bilan'),
    segments([['jour', 'Jour'], ['semaine', 'Semaine'], ['mois', 'Mois']], BILAN.duree, (c) => { BILAN.duree = c; dessiner(true); }),
    h('div', { class: 'ligne', style: 'margin:16px 0 4px' }, h('button', { 'aria-label': 'Période d’avant', onclick: () => bouger(-1) }, ico('retour')), h('h3', {}, titre), h('button', { class: 'fin', 'aria-label': 'Période d’après', disabled: b.fin >= jour(), onclick: () => bouger(1) }, ico('droite'))),
    rang('Ventes', (x) => F.nombre(x.nombre, 0)), rang('Chiffre d’affaires', (x) => F.montant(x.ca)), rang('Bénéfice net', (x) => F.montant(x.benefice)), rang('Marge moyenne', (x) => F.montant(x.margeMoyenne)), rang('Achats notés', (x) => F.montant(x.achats)),
    b.nbIncomplets > 0 && h('p', { class: 'alerte' }, ico('alerte'), `${F.pluriel(b.nbIncomplets, 'vente')} sans prix d’achat : le bénéfice est incomplet.`),
    h('p', { class: 'gris petit' }, `Le chiffre d’affaires compte les ventes de la période. L’argent encore chez Vinted est à part : ${F.montant(R.porteMonnaie(E.d, jour()).enAttente)} en attente.`),
    h('h3', { class: 'section' }, 'Ventes de la période'), b.ventes.length ? h('div', { class: 'articles' }, b.ventes.map((a) => h('button', { class: 'article', onclick: () => ouvrirArticle(a.id) }, photo(a), h('span', { class: 'nom' }, h('b', {}, a.nom || 'Sans nom'), h('small', {}, `${codeDe(a)}, vendu le ${F.dateFr(a.venduLe)}`)), h('b', {}, F.montant(a.vente))))) : h('p', { class: 'gris' }, 'Aucune vente sur cette période.')];
}

/* ------------------------------------------------------------------ Stock */

const FILTRES = {
  stock: ['En stock', R.estEnStock], envoyer: ['À envoyer', R.aEnvoyer], attente: ['Argent à recevoir', (a) => R.argentEnAttente(a) && a.envoyeLe], livraison: ['En livraison', R.estEnLivraison], vendus: ['Vendus', R.estVendu],
  'hors-ligne': ['Pas en ligne', (a) => R.estEnStock(a) && !a.enLigne], republier: ['À republier', (a) => R.planning([a], jour()).some((x) => x.date <= jour())], masquees: ['Masquées', (a) => R.estEnStock(a) && a.masquee], 'sans-prix': ['Sans prix', (a) => !R.estEnLivraison(a) && !R.estNombre(a.vente)],
};
function pageStock() {
  const norme = (t) => R.normaliser(t), liste = h('div', { class: 'articles' });
  const tous = E.d.articles.filter(FILTRES[E.filtre][1]);
  if (E.filtre === 'vendus') tous.sort((a, b) => (b.venduLe || '').localeCompare(a.venduLe || ''));
  let limite = 60;
  const remplir = () => {
    const l = tous.filter((a) => norme(`${a.code} ${a.nom} ${a.marque} ${a.taille}`).includes(norme(E.cherche)));
    liste.replaceChildren(...l.slice(0, limite).map((a) => h('button', { class: 'article', onclick: () => ouvrirArticle(a.id) }, photo(a), h('span', { class: 'nom' }, h('b', {}, a.nom || 'Sans nom'), h('small', {}, `${codeDe(a)}, ${sousTitre(a).charAt(0).toLowerCase()}${sousTitre(a).slice(1)}`)), h('b', {}, R.estNombre(a.vente) ? F.montantRond(a.vente) : '?'))),
      !l.length ? h('p', { class: 'gris', style: 'padding:18px 0' }, E.cherche ? 'Aucun article ne correspond.' : 'Aucun article ici.') : '', l.length > limite ? h('button', { onclick: () => { limite += 60; remplir(); } }, `Voir la suite (${l.length - limite})`) : '');
  };
  remplir();
  const montres = ['stock', 'envoyer', 'attente', 'livraison', 'vendus', ...(['hors-ligne', 'republier', 'masquees', 'sans-prix'].includes(E.filtre) ? [E.filtre] : [])];
  return [bandes(), h('div', { class: 'tete' }, h('h2', {}, 'Stock'), h('button', { class: 'principal', onclick: () => aller('ajouter') }, ico('plus'), 'Ajouter')),
    h('input', { id: 'cherche', type: 'search', placeholder: 'Numéro, nom ou taille', 'aria-label': 'Chercher un article', value: E.cherche, oninput: (e) => { E.cherche = e.target.value; remplir(); } }),
    h('div', { class: 'filtres' }, montres.map((f) => h('button', { 'aria-pressed': E.filtre === f ? 'true' : 'false', onclick: () => { E.filtre = f; E.cherche = ''; dessiner(true); } }, `${FILTRES[f][0]} ${E.d.articles.filter(FILTRES[f][1]).length}`))), liste];
}
function sousTitre(a) {
  const x = R.aEnvoyer(a) ? (a.venduLe ? `À envoyer avant le ${F.dateFr(R.dateLimiteEnvoi(a.venduLe))}` : 'À envoyer') : R.estVendu(a) ? `Vendu le ${F.dateFr(a.venduLe)}` : a.enLivraison ? 'En livraison' : a.reserve ? 'Réservé' : a.enLigne ? 'En ligne' : 'Pas en ligne';
  return a.taille ? `Taille ${a.taille}, ${x.charAt(0).toLowerCase()}${x.slice(1)}` : x;
}

/* ------------------------------------------------------------------ Un article */

function pageArticle() {
  const a = trouver(E.choisi);
  if (!a) return pageStock();
  const vendu = R.estVendu(a), id = a.id;
  const poser = (champs, message) => faire(id, (d, c) => A.modifierArticles(d, [id], champs, c), message);
  const texte = (cle, nom, long) => h('label', { for: 'f-' + cle }, nom, h(long ? 'textarea' : 'input', { id: 'f-' + cle, rows: long ? 3 : null, autocomplete: 'off', value: a[cle] || '', onchange: (e) => poser({ [cle]: e.target.value.trim() }) }));
  const prix = (cle, nom, aide) => h('label', { for: 'f-' + cle }, nom, aide && h('small', {}, ' ' + aide), h('input', { id: 'f-' + cle, inputmode: 'decimal', autocomplete: 'off', value: F.montantSaisie(a[cle]), onchange: (e) => { const l = F.lireMontant(e.target.value); if (l.erreur) { mot(l.erreur); e.target.focus(); } else poser({ [cle]: l.valeur }); } }));
  const choix = (cle, nom, options) => h('label', { for: 'f-' + cle }, nom, h('select', { id: 'f-' + cle, onchange: (e) => poser({ [cle]: e.target.value }) }, h('option', { value: '' }, 'À choisir'), [...new Set([a[cle], ...options].filter(Boolean))].map((o) => h('option', { value: o, selected: o === a[cle] }, o))));
  const coche = (cle, nom) => h('label', { class: 'coche', for: 'f-' + cle }, h('input', { id: 'f-' + cle, type: 'checkbox', checked: a[cle], onchange: (e) => poser({ [cle]: e.target.checked }) }), nom);
  const minimum = R.prixMinimum(a, reglages()), marge = R.margeNette(a, reglages());
  const chiffre = (n, v, c) => h('div', {}, h('span', { class: 'gris petit' }, n), h('b', { class: c || '' }, v));

  let action;
  if (a.enLivraison) action = h('button', { class: 'principal', onclick: () => faire(id, (d, c) => A.marquerRecus(d, [id], c), 'Passé en stock.') }, 'Marquer reçu');
  else if (!vendu) action = E.vend === id ? formVendre(a) : h('button', { class: 'principal', onclick: () => { E.vend = id; dessiner(true); $('v-prix')?.focus(); } }, 'Vendre');
  else action = h('div', { class: 'actions' }, !a.envoyeLe && !a.payeLe && h('button', { class: 'principal', onclick: () => faire(id, (d, c) => A.marquerEnvoyes(d, [id], c), 'Colis noté comme envoyé.') }, 'Colis envoyé'),
    a.envoyeLe && !a.payeLe && h('button', { class: 'principal', onclick: () => faire(id, (d, c) => A.marquerPayes(d, [id], c), 'Argent reçu.') }, 'Argent reçu'),
    h('button', { onclick: () => faire(id, (d, c) => A.remettreEnStock(d, [id], c), 'De retour en stock.') }, 'Annuler la vente'));

  return [bandes(), retour('stock', 'Stock'),
    h('div', { class: 'titre-article' }, photo(a, annonceDe(a), 'photo-grande'), h('p', { class: 'numero' }, codeDe(a)), h('h2', {}, a.nom || 'Sans nom'), h('p', { class: 'gris' }, sousTitre(a)), estNouveau(a) && h('p', { class: 'gris petit' }, 'Le Mac donnera son numéro à cet article.')),
    h('div', { class: 'trois' }, chiffre(vendu ? 'Vendu' : 'Prix', F.montant(a.vente)), chiffre('Minimum', F.montant(minimum)), chiffre('Marge', marge === null ? 'à compléter' : F.montant(marge), marge < 0 ? 'refuser' : 'accepter')),
    action,
    !vendu && !a.enLivraison && h('button', { onclick: () => repondreA(id) }, ico('message'), 'Répondre à un acheteur'),
    !vendu && h('section', { class: 'formu bloc' }, h('h3', {}, 'Annonce'), h('div', { class: 'actions' }, h('button', { onclick: () => copierSimple(N.titreDe(a), 'Titre copié.') }, ico('copie'), 'Titre'), h('button', { onclick: () => copierSimple(N.descriptionDe(a), 'Description copiée.') }, ico('copie'), 'Description')),
      N.infosManquantes(a).length > 0 && h('p', { class: 'gris petit' }, `Il manque encore : ${N.infosManquantes(a).join(', ')}. Les mesures se complètent sur le Mac.`), !a.enLivraison && coche('enLigne', 'L’annonce est en ligne'), a.enLigne && coche('reserve', 'Réservé pour un acheteur'), /^https:\/\/www\.vinted\.fr\//.test(a.lienVinted || '') && h('a', { class: 'lien', href: a.lienVinted, target: '_blank', rel: 'noopener noreferrer' }, 'Voir l’annonce sur Vinted')),
    h('section', { class: 'formu bloc' }, h('h3', {}, 'Fiche'), texte('nom', 'Nom'), h('div', { class: 'deux' }, prix('vente', vendu ? 'Vendu au prix de' : 'Prix de vente'), prix('minimum', 'Prix minimum', '(vide = calculé)'), prix('achat', 'Prix d’achat'), texte('taille', 'Taille'), texte('marque', 'Marque'), choix('categorie', 'Catégorie', reglages().categories), choix('etat', 'État', reglages().etats)), texte('notes', 'Notes', true))];
}
function formVendre(a) {
  return h('form', { class: 'carte', style: 'margin:0', onsubmit: (e) => {
    e.preventDefault(); const l = F.lireMontant($('v-prix').value), date = $('v-date').value || jour();
    if (l.erreur || !l.valeur) { mot('Écris le prix vraiment payé, comme 12,50.'); return; }
    if (date > jour()) { mot('Cette date est dans le futur.'); return; }
    E.vend = null; faire(a.id, (d, c) => A.vendreArticle(d, a.id, { vente: l.valeur, date }, c), `Vendu ${F.montant(l.valeur)}.`); dessiner(true);
  } }, h('div', { class: 'deux' }, h('label', { for: 'v-prix' }, 'Prix vraiment payé', h('input', { id: 'v-prix', inputmode: 'decimal', autocomplete: 'off', value: F.montantSaisie(a.vente) })), h('label', { for: 'v-date' }, 'Date ', h('small', {}, '(vide = aujourd’hui)'), h('input', { id: 'v-date', type: 'date' }))),
  h('div', { class: 'actions' }, h('button', { class: 'principal' }, 'Enregistrer la vente'), h('button', { type: 'button', onclick: () => { E.vend = null; dessiner(true); } }, 'Annuler')));
}

function pageAjouter() {
  const lier = (k) => (e) => { AJOUT[k] = e.target.value; retenir(); };
  const ch = (k, nom, ex, mode) => h('label', { for: 'n-' + k }, nom, h('input', { id: 'n-' + k, inputmode: mode || 'text', autocomplete: 'off', placeholder: ex ? 'ex. ' + ex : '', value: AJOUT[k], oninput: lier(k) }));
  const li = (k, nom, options) => h('label', { for: 'n-' + k }, nom, h('select', { id: 'n-' + k, onchange: lier(k) }, h('option', { value: '' }, 'À choisir'), options.map((o) => h('option', { value: o, selected: AJOUT[k] === o }, o))));
  return [bandes(), retour('stock', 'Stock'), h('form', { class: 'formu', onsubmit: async (e) => {
    e.preventDefault(); const achat = F.lireMontant(AJOUT.achat), vente = F.lireMontant(AJOUT.vente);
    if (!AJOUT.nom.trim()) { mot('Donne un nom à l’article.'); return; }
    if (achat.erreur || vente.erreur) { mot(achat.erreur || vente.erreur); return; }
    const apres = Object.fromEntries(Object.entries({ nom: AJOUT.nom.trim(), marque: AJOUT.marque.trim(), categorie: AJOUT.categorie, taille: AJOUT.taille.trim(), etat: AJOUT.etat, achat: achat.valeur, vente: vente.valeur }).filter(([, v]) => v !== '' && v !== null));
    Object.assign(AJOUT, AJOUT_VIDE); retenir(); ouvrirArticle(creer(apres, 'Article ajouté.'));
    E.choisi = id; noter({ id: uid(), quand: moment(), date: jour(), type: 'ajout', article: id, apres }, 'Article ajouté.'); ouvrirArticle(id);
  } }, h('h2', {}, 'Nouvel article'), ch('nom', 'Nom', 'Polo coton piqué marine'), h('div', { class: 'deux' }, ch('achat', 'Prix d’achat (€)', '8', 'decimal'), ch('vente', 'Prix de vente (€)', '24', 'decimal'), ch('marque', 'Marque', 'Ralph Lauren'), ch('taille', 'Taille', 'M'), li('categorie', 'Catégorie', reglages().categories), li('etat', 'État', reglages().etats)),
  h('p', { class: 'gris petit' }, 'Pour un lot, note plutôt l’achat sur le Mac : il calcule le coût de chaque pièce.'), h('button', { class: 'principal', style: 'min-height:54px' }, 'Ajouter l’article'))];
}


/* ------------------------------------------------------------------ Vinted */

const ETATS = { 'en-ligne': ['En ligne', 'bon'], bientot: ['Bientôt en ligne', ''], masquee: ['Masquée', 'gare'], reservee: ['Réservée', 'bon'], brouillon: ['Brouillon', ''], inconnu: ['État pas reconnu', ''] };
const STATUTS = { CREATED: ['Achetée', 'gare'], READY_TO_BE_SHIPPED: ['À envoyer', 'gare'], SHIPPED: ['En route', ''], DELIVERED: ['Livrée', 'bon'], COMPLETED: ['Finalisée', 'bon'], PARTIALLY_COMPLETED: ['Finalisée en partie', 'bon'], CANCELED: ['Annulée', ''], LOST: ['Colis perdu', 'gare'], RETURN_REQUESTED: ['Retour demandé', 'gare'], RETURN_INITIATED: ['Retour lancé', 'gare'], RETURN_SHIPPED: ['Retour en route', 'gare'], RETURN_DELIVERED: ['Retour reçu', 'gare'], RETURN_LOST: ['Retour perdu', 'gare'], INCONNU: ['Statut pas reconnu', ''] };
const badge = ([t, c] = ['', '']) => h('span', { class: `badge ${c}` }, t);
const lienAnnonce = (id) => `https://www.vinted.fr/items/${id}`;

/** Les annonces vues chez Vinted, avec l'article du stock qui correspond s'il y en a un. */
function annoncesVinted() {
  const v = E.vinted; if (!v) return [];
  const parLien = new Map(E.d.articles.filter((a) => a.lienVinted).map((a) => [/\/items\/(\d+)/.exec(a.lienVinted)?.[1], a]));
  const lues = new Set(v.annonces.map((a) => a.id));
  // Celles que tu viens de publier sur le Mac, avant même la prochaine lecture.
  const fraiches = v.nouvelles.filter((n) => !n.annonce || !lues.has(n.annonce)).map((n) => ({ id: n.annonce, titre: n.titre, prix: n.prix, etat: 'en-ligne', photo: null }));
  const libres = E.d.articles.filter((a) => R.estEnStock(a) && !a.lienVinted);
  return [...fraiches, ...v.annonces].filter((a) => a.etat !== 'brouillon').map((annonce) => {
    const article = annonce.id ? parLien.get(annonce.id) : null;
    const memes = article ? [] : libres.filter((a) => [N.titreDe(a), a.nom].some((t) => R.normaliser(t) === R.normaliser(annonce.titre)));
    return { annonce, article, meme: memes.length === 1 ? memes[0] : null, dejaCree: !annonce.id && E.d.articles.some((a) => R.normaliser(a.nom) === R.normaliser(annonce.titre)) };
  }).filter((x) => !x.dejaCree);
}
const etatEnLigne = (n) => ({ enLigne: true, masquee: n.etat === 'masquee', ...(n.etat === 'reservee' ? { reserve: true } : {}), ...(n.id ? { lienVinted: lienAnnonce(n.id) } : {}) });
function ligneAnnonce({ annonce: n, article, meme }) {
  const lier = () => faire(meme.id, (d, c) => A.modifierArticles(d, [meme.id], etatEnLigne(n), c), `Relié à ${codeDe(meme)}.`);
  const ajouter = () => creer({ nom: n.titre.slice(0, 200), ...(R.estNombre(n.prix) ? { vente: n.prix } : {}), ...etatEnLigne(n), enLigneLe: jour() }, 'Ajouté au stock. Il te reste le prix d’achat à compléter.');
  return h('div', { class: 'annonce' }, photo(article, n), h('div', {}, h('h3', {}, n.titre), h('p', {}, h('b', {}, F.montant(n.prix)), article ? h('span', { class: 'gris' }, `, ${codeDe(article)}`) : ''), badge(ETATS[n.etat]),
    h('div', { class: 'actions' }, article ? h('button', { onclick: () => ouvrirArticle(article.id) }, 'Voir la fiche') : meme ? h('button', { class: 'principal', onclick: lier }, `Relier à ${codeDe(meme)}`) : h('button', { class: 'principal', onclick: ajouter }, 'Ajouter au stock'),
      n.id && h('a', { class: 'lien', href: lienAnnonce(n.id), target: '_blank', rel: 'noopener noreferrer' }, 'Vinted'))));
}
const venteRelie = (v) => E.d.articles.find((a) => (a.vintedId || '').startsWith(`${v.id}:`));
/** Vendues chez Vinted, à envoyer, mais pas encore notées dans Portant. */
const ventesInconnues = () => (E.vinted?.ventes || []).filter((v) => ['CREATED', 'READY_TO_BE_SHIPPED'].includes(v.statut) && !venteRelie(v));
/** Les ventes lues par le Mac qui demandent un choix. Mêmes règles que « À vérifier » sur le Mac : rien n'est appliqué sans toucher. */
function ventesAVerifier() {
  const ventes = (E.vinted?.ventes || []).filter((v) => Array.isArray(v.articles));
  return ventes.length ? V.aVerifier(E.d, { commandes: Object.fromEntries(ventes.map((v) => [v.id, { ...v, copie: true }])), ignores: E.vinted.ignores || [] }) : [];
}
const CHOIX_VENTE = {};
function ligneVente(l) {
  const { ligne, prix, cle, commande: c } = l, date = V.dateCommande(c, null), id = l.article?.id;
  const nomDe = (a) => `${codeDe(a)} ${a.nom || 'Sans nom'}${a.taille ? `, ${a.taille}` : ''}${R.estVendu(a) ? ' (vendu)' : ''}`;
  const relier = (a) => {
    if (!R.estVendu(a) && !date) { mot('Vinted ne donne pas le jour de cette vente. Marque l’article vendu depuis sa fiche, puis relie-le.'); return; }
    if (!R.estVendu(a) && prix === null && !R.estNombre(a.vente)) { mot('Mets d’abord un prix de vente à cet article.'); return; }
    faire(a.id, (d, x) => V.relier(d, a.id, { cle, prix, date }, x), R.estVendu(a) ? `${codeDe(a)} est relié. Ton prix n’a pas changé.` : `${codeDe(a)} est vendu et relié.`);
  };
  const bouton = (nom, f, genre = 'principal') => h('button', { class: genre, onclick: f }, nom);
  let texte, actions;
  if (l.action === 'relier') {
    const libres = E.d.articles.filter((a) => !a.vintedId && !R.estEnLivraison(a));
    const options = l.possibles.length ? l.possibles : [...libres.filter(R.estEnStock), ...libres.filter(R.estVendu)];
    const vise = l.article || options.find((a) => a.id === CHOIX_VENTE[cle]);
    texte = l.deja ? `Ressemble à une vente déjà reliée, ${nomDe(l.deja)}. Si c’est la même, dis-le pour ne pas la compter deux fois.` : l.article ? `Semble être ${nomDe(l.article)}.` : l.possibles.length ? 'Plusieurs articles portent ce nom : choisis le bon.' : 'Introuvable dans ton stock.';
    actions = [l.deja && bouton('C’est la même', () => faire(l.deja.id, (d) => V.changerLien(d, l.deja.id, cle), 'C’est bien cette vente. Rien d’autre n’a changé.')),
      !l.article && options.length > 0 && h('select', { 'aria-label': `Article pour ${ligne.titre}`, onchange: (e) => { CHOIX_VENTE[cle] = e.target.value; dessiner(true); } }, h('option', { value: '' }, 'Choisir un article'), options.map((a) => h('option', { value: a.id, selected: a.id === CHOIX_VENTE[cle] }, nomDe(a)))),
      vise && bouton(R.estVendu(vise) ? 'Relier' : 'Marquer vendu', () => relier(vise), l.deja ? '' : 'principal'),
      !l.possibles.length && !l.deja && date && bouton('Créer l’article', () => { const nouveau = creer({ nom: (ligne.titre || 'Vente Vinted').slice(0, 200), ...(R.estNombre(prix) ? { vente: prix } : {}) }); faire(nouveau, (d, x) => V.relier(d, nouveau, { cle, prix, date }, x)); mot('Article créé et vendu. Complète son prix d’achat dans sa fiche.'); }, '')];
  } else {
    const cas = {
      envoyee: ['Vinted dit que le colis est parti.', 'Marquer envoyé', (d, x) => A.marquerEnvoyes(d, [id], x), 'Colis noté comme envoyé.'],
      payee: ['La commande est finalisée. Vérifie l’argent dans ton solde avant de valider.', 'Argent reçu', (d, x) => A.marquerPayes(d, [id], x), 'Argent reçu.'],
      annulee: ['Vinted a annulé cette vente.', 'Remettre en stock', (d, x) => A.remettreEnStock(d, [id], x), 'De retour en stock.'],
      'pas-vendu': ['Vendu chez Vinted, mais pas dans Portant.', date && 'Marquer vendu', (d, x) => A.vendreArticle(d, id, { vente: prix ?? l.article.vente, date }, x), 'Article vendu.'],
    }[l.action];
    texte = `${nomDe(l.article)}. ${cas ? cas[0] : 'Ouvre la commande dans Vinted pour voir quoi faire.'}`;
    actions = [cas?.[1] && bouton(cas[1], () => faire(id, cas[2], cas[3])), bouton('Voir la fiche', () => ouvrirArticle(id), '')];
  }
  return h('div', { class: 'annonce' }, photo(l.article), h('div', {}, h('h3', {}, ligne.titre || 'Sans titre'), h('p', {}, h('b', {}, F.montant(prix)), h('span', { class: 'gris' }, date ? `, ${F.dateFr(date)}` : ', jour inconnu')), badge(STATUTS[c.statut] || STATUTS.INCONNU), h('p', { class: 'gris petit' }, texte), h('div', { class: 'actions' }, actions)));
}
function blocAVerifier() {
  const l = ventesAVerifier();
  return l.length > 0 && h('section', {}, h('h3', { class: 'section' }, `À vérifier (${l.length})`), l.slice(0, 30).map(ligneVente), h('h3', { class: 'section' }, 'Toutes les ventes'));
}
function etatLecture() {
  const v = E.vinted;
  if (!v?.actif) return bandeau('alerte', 'La lecture de Vinted n’est pas activée sur ton Mac. Ouvre Portant sur le Mac, puis Réglages.');
  if (v.pauseJusqua > Date.now()) return bandeau('alerte', `Vinted a demandé une pause. Reprise possible après ${new Date(v.pauseJusqua).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}.`);
  if (v.erreur) return bandeau('alerte', v.erreur);
  if (!v.surveille) return bandeau('alerte', 'La surveillance de Vinted est éteinte : cette page se met à jour seulement quand tu cliques sur « Lire Vinted » sur le Mac.');
  return '';
}
function pageVinted() {
  const v = E.vinted, l = annoncesVinted(), vide = (t, p) => h('div', { class: 'vide' }, h('h3', {}, t), h('p', { class: 'gris' }, p));
  const ventes = v?.ventes || [];
  return [bandes(), h('h2', {}, 'Vinted'), h('p', { class: 'gris petit', style: 'margin:6px 0 14px' }, v?.luLe ? `Lu par ton Mac ${quand(v.luLe)}` : 'Rien lu pour le moment'), etatLecture(),
    segments([['annonces', `En vente ${l.length}`], ['ventes', `Ventes ${ventes.length}`]], E.onglet, (c) => { E.onglet = c; dessiner(true); }),
    E.onglet === 'annonces' ? (l.length ? l.sort((a, b) => Boolean(a.article) - Boolean(b.article)).slice(0, 200).map(ligneAnnonce) : vide('Aucune annonce', 'Tes annonces en ligne arrivent ici après la prochaine lecture de Vinted.'))
      : ventes.length ? [blocAVerifier(), ...ventes.map((x) => { const a = venteRelie(x); return h('div', { class: 'annonce' }, photo(a), h('div', {}, h('h3', {}, x.nombre > 1 ? `${x.titre} et ${x.nombre - 1} autre${x.nombre > 2 ? 's' : ''}` : x.titre), h('p', {}, h('b', {}, F.montant(x.prix)), x.creeLe ? h('span', { class: 'gris' }, `, ${quand(x.creeLe)}`) : ''), badge(STATUTS[x.statut] || STATUTS.INCONNU),
        a ? h('div', { class: 'actions' }, h('button', { onclick: () => ouvrirArticle(a.id) }, `Voir ${codeDe(a)}`)) : x.statut !== 'CANCELED' && h('p', { class: 'gris petit' }, 'Pas encore reliée à ton stock.'))); })]
        : vide('Aucune vente', 'Tes ventes arrivent ici après la prochaine lecture de Vinted.')];
}

/* -------------------------------------------------------------- Livraisons */

function pageLivraisons() {
  const statut = (a) => (E.vinted?.ventes || []).find((v) => (a.vintedId || '').startsWith(`${v.id}:`))?.statut;
  const envoyer = R.ventesAEnvoyer(E.d.articles, jour());
  const enRoute = E.d.articles.filter((a) => R.estVendu(a) && a.envoyeLe && !a.payeLe).sort((a, b) => b.envoyeLe.localeCompare(a.envoyeLe));
  const recevoir = E.d.articles.filter(R.estEnLivraison);
  const inconnues = ventesInconnues();
  const ligne = (a, detail, action) => h('div', { class: 'annonce' }, photo(a), h('div', {}, h('h3', {}, `${codeDe(a)} ${a.nom || 'Sans nom'}`), detail, h('div', { class: 'actions' }, action, h('button', { onclick: () => ouvrirArticle(a.id) }, 'Fiche'))));
  const reste = (x) => (x.reste === null ? h('p', { class: 'gris' }, 'Date de vente inconnue') : badge([x.reste < 0 ? `En retard, limite le ${F.dateFr(x.limite)}` : x.reste === 0 ? 'Dernier jour pour envoyer' : x.reste === 1 ? 'À envoyer avant demain soir' : `À envoyer avant le ${F.dateFr(x.limite)}`, x.reste <= 1 ? 'gare' : '']));
  const bloc = (titre, l, vide) => h('section', {}, h('h3', {}, `${titre}${l.length ? ` (${l.length})` : ''}`), l.length ? l : h('p', { class: 'gris' }, vide));
  return [bandes(), h('h2', { style: 'margin-bottom:18px' }, 'Livraisons'),
    bloc('À envoyer', [...envoyer.map((x) => ligne(x.article, reste(x), h('button', { class: 'principal', onclick: () => faire(x.article.id, (d, c) => A.marquerEnvoyes(d, [x.article.id], c), 'Colis noté comme envoyé.') }, 'Colis envoyé'))),
      ...inconnues.map((v) => h('div', { class: 'annonce' }, photo(null), h('div', {}, h('h3', {}, v.titre), badge(['Vu chez Vinted', 'gare']), h('p', { class: 'gris petit' }, v.articles ? 'Cette vente n’est pas encore reliée à ton stock.' : 'Cette vente n’est pas encore reliée à ton stock. Actualise Portant sur ton Mac pour la relier d’ici.'), v.articles && h('div', { class: 'actions' }, h('button', { class: 'principal', onclick: () => { E.onglet = 'ventes'; aller('vinted'); } }, 'La relier')))))], 'Aucun colis à préparer.'),
    bloc('En route vers l’acheteur', enRoute.map((a) => ligne(a, h('div', { class: 'ligne' }, statut(a) ? badge(STATUTS[statut(a)]) : '', h('span', { class: 'gris petit' }, `Envoyé le ${F.dateFr(a.envoyeLe)}`)), h('button', { onclick: () => faire(a.id, (d, c) => A.marquerPayes(d, [a.id], c), 'Argent reçu.') }, 'Argent reçu'))), 'Aucun colis en route.'),
    bloc('Tes achats à recevoir', recevoir.map((a) => ligne(a, h('p', { class: 'gris petit' }, `Ajouté le ${F.dateFr(a.ajouteLe)}`), h('button', { class: 'principal', onclick: () => faire(a.id, (d, c) => A.marquerRecus(d, [a.id], c), 'Passé en stock.') }, 'Marquer reçu'))), 'Aucun achat attendu.')];
}

/* ----------------------------------------------------------------- Alertes */

const versVinted = (l) => (/^https:\/\/www\.vinted\.fr\//.test(l || '') ? l : null);
function pageAlertes() {
  const nonLus = (E.vinted?.messages || []).filter((m) => m.nonLu);
  const ligne = (icone, neuve, titre, texte, le, lien) => h(lien ? 'a' : 'div', { class: `alerte-ligne${neuve ? ' neuve' : ''}`, ...(lien ? { href: lien, target: '_blank', rel: 'noopener noreferrer' } : {}) }, ico(TRACES[icone] ? icone : 'cloche'), h('div', {}, h('b', {}, titre), h('p', {}, texte), h('p', { class: 'gris petit' }, le ? quand(le) : '')));
  const geste = (a) => (a.article && trouver(a.article) ? h('button', { onclick: () => ouvrirArticle(a.article) }, 'Voir l’article') : ['message', 'offre'].includes(a.type) ? h('button', { onclick: () => repondreAlerte(a) }, ico('message'), 'Répondre') : a.type === 'vente' ? h('button', { onclick: () => noterVente(a) }, ico('vente'), 'Noter la vente') : null);
  const avecReponse = (l, a) => { const g = geste(a); return g ? h('div', { class: 'alerte-bloc' }, l, g) : l; };
  const l = E.alertes, seuil = E.seuil ?? '';
  return [bandes(), h('div', { class: 'tete' }, h('h2', {}, 'Alertes'), h('button', { onclick: () => repondreA('') }, ico('message'), 'Répondre')),
    !exemple && !S.appareil && carteNotifications(),
    nonLus.length > 0 && h('section', {}, h('h3', { class: 'section' }, 'Conversations non lues'), nonLus.map((m) => { const a = { type: m.type, titre: m.type === 'offre' ? `Offre${m.montant ? ` de ${F.montant(m.montant)}` : ''}` : 'Message', texte: [m.titre, m.texte].filter(Boolean).join(' : ') || 'Ouvre Vinted pour le lire.', lien: `https://www.vinted.fr/inbox/${encodeURIComponent(m.id)}` }; return avecReponse(ligne(a.type, true, a.titre, a.texte, m.le, a.lien), a); })),
    h('section', {}, h('h3', { class: 'section' }, 'Reçues'), l.length ? l.map((a) => avecReponse(ligne(a.type, a.le > seuil, a.titre, [a.texte, a.fait].filter(Boolean).join('. '), a.le, versVinted(a.lien)), a)) : h('p', { class: 'gris' }, 'Messages, offres, ventes, colis : tout arrivera ici.'))];
}

function pageRepondre() {
  const choix = [...E.d.articles.filter(R.estEnStock), ...E.d.articles.filter(R.estVendu).sort((a, b) => (b.venduLe || '').localeCompare(a.venduLe || '')).slice(0, 40)];
  const a = trouver(REPONSE.article) || null, zone = h('div', {});
  const remplir = () => {
    const l = F.lireMontant(REPONSE.offre), offre = l.erreur ? null : l.valeur;
    const v = a && !R.estVendu(a) && R.estNombre(offre) ? R.verdictOffre(offre, a, reglages(), { dejaContre: REPONSE.deja }) : null;
    const dire = v && { accepter: ['accepter', 'Tu peux accepter'], contre: ['contre', `Propose ${F.montantRond(v.contreOffre)}`], refuser: ['refuser', v.insiste ? 'Refuse : tu as déjà fait ta contre-offre' : 'Offre trop basse'], inconnu: ['gris', 'Il manque le prix d’achat ou le prix minimum'] }[v.verdict];
    zone.replaceChildren(...[l.erreur && REPONSE.offre ? h('p', { class: 'alerte' }, ico('alerte'), l.erreur) : '', dire ? h('p', { class: `verdict ${dire[0]}`, style: 'margin:16px 0' }, dire[1]) : '',
      ...reglages().reponses.map((r) => {
        const { texte, manque } = N.remplirReponse(r.texte, { article: a, offre, dejaContre: REPONSE.deja }, reglages());
        return h('section', { class: 'carte', style: 'margin-top:14px' }, h('h3', {}, r.nom), h('p', { class: 'reponse' }, texte.split(/(\{[^{}]*\})/).filter(Boolean).map((t) => (/^\{.*\}$/.test(t) ? h('mark', {}, t) : t))),
          manque.length ? h('p', { class: 'gris petit' }, [...new Set(manque.map((c) => N.raisonManque(c, { article: a, offre, dejaContre: REPONSE.deja }, reglages())))].join(' ')) : h('div', { class: 'actions' }, h('button', { class: 'principal', onclick: () => copierEtOuvrir(texte) }, ico('copie'), 'Copier et ouvrir Vinted')));
      })].filter(Boolean));
  };
  remplir();
  return [bandes(), retour('alertes', 'Alertes'), h('h2', { style: 'margin-bottom:16px' }, 'Répondre à un acheteur'),
    REPONSE.alerte && h('section', { class: 'carte' }, h('b', {}, REPONSE.alerte.titre), h('p', { class: 'reponse' }, REPONSE.alerte.texte)),
    h('div', { class: 'formu' }, h('label', { for: 'r-libre' }, 'Ta réponse', h('textarea', { id: 'r-libre', rows: 3, value: REPONSE.libre, placeholder: 'Écris ici, ou choisis une réponse prête plus bas', oninput: (e) => { REPONSE.libre = e.target.value; $('r-envoi').disabled = !REPONSE.libre.trim(); } })),
      h('button', { id: 'r-envoi', class: 'principal', disabled: !REPONSE.libre.trim(), onclick: () => copierEtOuvrir(REPONSE.libre.trim()) }, ico('copie'), 'Copier et ouvrir Vinted')),
    h('h3', { class: 'section' }, 'Réponses prêtes'),
    h('div', { class: 'formu' }, h('label', { for: 'r-article' }, 'Article', h('select', { id: 'r-article', onchange: (e) => { REPONSE.article = e.target.value; REPONSE.deja = false; dessiner(true); } }, h('option', { value: '' }, 'Choisis un article'), choix.map((x) => h('option', { value: x.id, selected: x.id === REPONSE.article }, [codeDe(x), x.nom, x.taille].filter(Boolean).join(', '))))),
      h('label', { for: 'r-offre' }, 'Son offre en euros ', h('small', {}, '(seulement s’il négocie)'), h('input', { id: 'r-offre', inputmode: 'decimal', autocomplete: 'off', placeholder: 'ex. 25', value: REPONSE.offre, oninput: (e) => { REPONSE.offre = e.target.value; remplir(); } })),
      h('label', { class: 'coche', for: 'r-deja' }, h('input', { id: 'r-deja', type: 'checkbox', checked: REPONSE.deja, onchange: (e) => { REPONSE.deja = e.target.checked; remplir(); } }), 'J’ai déjà fait une contre-offre à cette personne')),
    zone, h('p', { class: 'gris petit', style: 'margin-top:14px' }, 'Portant prépare le texte. C’est toi qui l’envoies dans Vinted.')];
}

/* ---------------------------------------------------------------- Réglages */

function carteNotifications() {
  if (!D.notificationsPossibles()) return surIPhone && !installee ? carteInstaller() : h('section', { class: 'carte' }, h('h3', {}, 'Notifications'), h('p', { class: 'gris' }, 'Ce navigateur ne sait pas recevoir de notifications. Il faut iOS 16.4 ou plus récent, ou Chrome sur Android.'));
  if (S.appareil) return '';
  return h('section', { class: 'carte' }, h('h3', {}, 'Reçois tes alertes sur ce téléphone'), h('p', { class: 'gris' }, 'Messages, offres, ventes et colis, même quand Portant est fermé.'),
    E.erreurs.notif && h('p', { class: 'alerte', role: 'alert' }, ico('alerte'), E.erreurs.notif),
    h('button', { class: 'principal', disabled: E.occupe.notif, onclick: async () => {
      E.occupe.notif = true; delete E.erreurs.notif;
      try { await D.activerNotifications(); mot('Notifications activées.'); } catch (x) { E.erreurs.notif = x.message || 'Ça n’a pas marché. Réessaie dans un instant.'; }
      delete E.occupe.notif; dessiner(true);
    } }, 'Activer les notifications'));
}
/** Un raccourci de l'iPhone recopie ici chaque notification de Vinted. L'iPhone ne laisse aucune application le faire elle-même. */
function carteDepot() {
  if (!surIPhone && !S.porte) return '';
  const agir = (f, m) => async () => { delete E.erreurs.porte; try { await f(); if (m) mot(m); } catch (x) { E.erreurs.porte = x.code === 'regles' ? 'Firebase refuse. Publie les nouvelles règles, à copier dans Portant sur ton Mac.' : x.message; } dessiner(true); };
  return h('section', { class: 'carte' }, h('h3', {}, 'Notifications Vinted, tout de suite'), h('p', { class: 'gris' }, 'Ton iPhone recopie chaque notification de l’application Vinted dans Alertes, même si ton Mac est éteint. Il faut iOS 27. Avec ton Mac allumé et Chrome ouvert, Portant sonne aussi, en une minute environ.'),
    E.erreurs.porte && h('p', { class: 'alerte', role: 'alert' }, ico('alerte'), E.erreurs.porte),
    !S.porte ? h('button', { class: 'principal', onclick: agir(D.ouvrirPorte) }, 'Commencer') : [
      h('p', {}, S.recuLe ? `Dernière reçue ${quand(S.recuLe)}.` : 'Rien reçu pour le moment.'),
      h('p', {}, 'Ton raccourci « Vinted vers Portant » est prêt ? Ouvre-le dans Raccourcis et ajoute le déclencheur « Lorsque je reçois une notification », application Vinted. C’est tout.'),
      h('details', {}, h('summary', {}, 'Le refaire à la main'), h('ol', { class: 'pas' }, ['Ouvre l’application Raccourcis et touche +.', 'Ajoute l’action « Obtenir le contenu de l’URL ». Colle l’adresse copiée ci-dessous.', 'Déplie l’action. Méthode : POST. Corps de la requête : JSON.', 'Ajoute un champ Dictionnaire nommé fields. Dedans, un Dictionnaire nommé j. Dedans, un Texte nommé stringValue.', 'Dans ce Texte, mets la variable Titre de la notification, va à la ligne, puis mets la variable Corps.', 'Touche Automatisation, choisis Notification, puis l’application Vinted. Autorise l’exécution sans demander et écran verrouillé.'].map((t) => h('li', {}, t)))),
      h('div', { class: 'actions' }, h('button', { onclick: () => copierSimple(D.adresse(), 'Adresse copiée. Ne la donne à personne.') }, ico('copie'), 'Copier l’adresse'), h('button', { class: 'nu', onclick: agir(D.fermerPorte, 'L’adresse ne marche plus.') }, 'Arrêter')),
      h('p', { class: 'gris petit' }, 'Garde les notifications de Vinted activées. Le nom des menus peut changer un peu.')]);
}
function pageReglages() {
  const v = E.vinted, a = S.appareil, essayer = (f, m) => async () => { try { await f(); if (m) mot(m); } catch (x) { mot(x.message); } };
  if (exemple) return [bandes(), retour('accueil', 'Accueil'), h('h2', {}, 'Réglages'), h('p', { class: 'gris', style: 'margin-top:12px' }, 'Tu y choisiras tes notifications, une fois connecté à ton Mac.')];
  return [retour('accueil', 'Accueil'), h('h2', { style: 'margin-bottom:16px' }, 'Réglages'),
    S.erreur?.code === 'connexion' && formConnexion(),
    a ? h('section', { class: 'carte' }, h('h3', {}, 'Ce que tu veux recevoir'), Object.entries(D.TYPES).map(([t, nom]) => h('label', { class: 'coche', for: 't-' + t }, h('input', { id: 't-' + t, type: 'checkbox', checked: a.types[t] !== false, onchange: (e) => { const oui = e.target.checked; e.target.blur(); D.choisirType(t, oui).catch(() => { mot('Pas enregistré. Vérifie ta connexion.'); dessiner(true); }); } }), nom)),
      h('div', { class: 'actions' }, h('button', { onclick: essayer(D.demanderEssai, 'Demandé. La notification arrive en une minute si ton Mac est allumé.') }, 'Envoyer un essai'), h('button', { class: 'nu', onclick: essayer(D.couperNotifications, 'Notifications coupées.') }, 'Tout couper'))) : carteNotifications(),
    carteDepot(),
    h('section', { class: 'carte' }, h('h3', {}, 'Ton Mac et Vinted'), h('p', {}, etatEchange()), h('p', { class: 'gris' }, v?.surveille ? `Ton Mac regarde Vinted ${v.minutes === 60 ? 'une fois par heure' : `toutes les ${v.minutes === 120 ? '2 heures' : '30 minutes'}`}, de 8 h à 22 h, quand Chrome est ouvert. Les alertes ont donc du retard. Pour être prévenu à la seconde, garde aussi les notifications de l’application Vinted.` : 'La surveillance de Vinted est éteinte. Elle s’active sur le Mac, dans Réglages.'),
      h('button', { onclick: async () => { await D.actualiser(); mot(S.enLigne && !S.erreur ? 'À jour.' : 'Pas de connexion.'); } }, 'Synchroniser maintenant')),
    h('section', { class: 'carte' }, h('h3', {}, 'Déconnexion'), h('p', { class: 'gris' }, `Efface Portant de ce téléphone. Rien ne change sur le Mac.${S.ops.length ? ` Attention : ${F.pluriel(S.ops.length, 'modification')} pas encore reçue${S.ops.length > 1 ? 's' : ''} par le Mac ${S.ops.length > 1 ? 'seraient perdues' : 'serait perdue'}.` : ''}`),
      E.sortir ? h('div', { class: 'actions' }, h('button', { class: 'principal', onclick: async () => { E.sortir = false; await D.sortir(); aller('accueil'); dessiner(true); } }, 'Oui, me déconnecter'), h('button', { onclick: () => { E.sortir = false; dessiner(true); } }, 'Annuler')) : h('button', { onclick: () => { E.sortir = true; dessiner(true); } }, 'Me déconnecter')),
    h('p', { class: 'gris petit' }, 'Version 1.17.0-73aed1')];
}

/* ------------------------------------------------------------------ Affichage */

let doigt = false, prevu = 0;
addEventListener('pointerdown', () => { doigt = true; }, true);
for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { doigt = false; }, true);
/** Sans « force », on attend un instant : un bouton ne doit pas disparaître pendant qu'on appuie dessus. */
function dessiner(force) {
  clearTimeout(prevu);
  if (force) peindre(true); else prevu = setTimeout(() => (doigt ? dessiner() : peindre(false)), 90);
}
let retard = false;
function peindre(force) {
  if (!S.pret) return;
  const dedans = Boolean(S.compte || exemple), vue = $('vue'), actif = document.activeElement;
  const compte = { alertes: exemple ? exemple.alertes.length : D.nonLues(), livraisons: dedans ? E.d.articles.filter(R.aEnvoyer).length + ventesInconnues().length : 0 };
  $('nav').hidden = !dedans; $('reglages').hidden = !dedans;
  $('nav').replaceChildren(...PAGES.map(([v, t, i]) => h('a', { href: '#' + v, 'aria-current': (PARENT[E.vue] || E.vue) === v && 'page' }, ico(i), t, compte[v] ? h('b', {}, compte[v]) : '')));
  if (!force && vue.contains(actif) && /^(INPUT|TEXTAREA|SELECT)$/.test(actif.tagName)) { retard = true; return; } // on ne touche pas à ce que tu es en train d'écrire
  retard = false;
  const p = !dedans ? pageEntree : { accueil: pageAccueil, planning: pagePlanning, bilan: pageBilan, stock: pageStock, article: pageArticle, ajouter: pageAjouter, vinted: pageVinted, livraisons: pageLivraisons, alertes: pageAlertes, repondre: pageRepondre, reglages: pageReglages }[E.vue];
  const y = scrollY; vue.replaceChildren(...[p()].flat(4).filter(Boolean)); if (!force) scrollTo(0, y);
  if (dedans && !exemple && E.vue === 'alertes' && document.visibilityState === 'visible') { D.toutLu(); navigator.clearAppBadge?.().catch(() => {}); }
}
$('vue').addEventListener('submit', () => document.activeElement?.blur(), true);
$('vue').addEventListener('focusout', () => setTimeout(() => { if (retard && !$('vue').contains(document.activeElement)) dessiner(); }, 250));
$('reglages').append(ico('reglages')); $('reglages').addEventListener('click', () => aller('reglages'));
function route() {
  const v = location.hash.slice(1);
  E.vue = PAGES.some(([x]) => x === v) || PARENT[v] ? v : 'accueil';
  if (E.vue === 'article' && S.pret && !trouver(E.choisi)) E.vue = 'stock';
  if (E.vue === 'alertes') E.seuil = exemple ? '' : S.luJusqua; // les nouvelles restent marquées pendant que tu lis
  dessiner(true); scrollTo(0, 0);
}
addEventListener('hashchange', route);

function retenir() { try { localStorage.setItem('portant-ajout', JSON.stringify(AJOUT)); } catch { /* sans mémoire locale, on continue */ } }
try { const b = JSON.parse(localStorage.getItem('portant-ajout') || '{}'); for (const k in AJOUT) if (typeof b[k] === 'string') AJOUT[k] = b[k]; E.choisi = sessionStorage.getItem('portant-article'); } catch { /* idem */ }

function voirExemple() {
  const d = donneesExemple(jour()), t = (min) => new Date(Date.now() - min * 6e4).toISOString(), stock = d.articles.filter(R.estEnStock);
  const enVente = stock.slice(0, 3).map((a, i) => { a.lienVinted = lienAnnonce(900 + i); a.enLigne = true; return { id: String(900 + i), titre: a.nom, prix: a.vente, etat: 'en-ligne', photo: null }; });
  exemple = { d, alertes: [{ type: 'offre', id: 'e1', titre: 'Nouvelle offre : 25,00 €', texte: `${stock[0].nom} : Bonjour, vous la feriez à 25 € ?`, le: t(4) }, { type: 'vente', id: 'e2', titre: 'Nouvelle vente', texte: 'Polo marine, 24,00 €', le: t(130) }, { type: 'colis', id: 'e3', titre: 'Colis livré', texte: 'Veste en toile beige, 62,00 €', le: t(1500) }],
    vinted: { actif: true, surveille: true, minutes: 60, luLe: t(12), pauseJusqua: 0, erreur: null, nouvelles: [], messages: [{ id: 'm1', nonLu: true, le: t(4), type: 'offre', montant: 2500, titre: stock[0].nom, texte: 'Bonjour, vous la feriez à 25 € ?' }],
      annonces: [{ id: '999', titre: 'Cardigan laine camel', prix: 3500, etat: 'en-ligne', photo: null }, ...enVente], ventes: [{ id: 'v1', titre: 'Polo marine', nombre: 1, prix: 2400, statut: 'READY_TO_BE_SHIPPED', creeLe: t(130), devise: 'EUR', articles: [{ titre: 'Polo marine', prix: 2400, annonce: null, reference: '' }] }, { id: 'v2', titre: 'Veste en toile beige', nombre: 1, prix: 6200, statut: 'DELIVERED', creeLe: t(9000) }] } };
  aller('accueil'); dessiner(true);
}
function quitterExemple() { exemple = null; aller('accueil'); dessiner(true); }

D.surveiller(() => dessiner());
D.surRecu(async (a) => {
  const r = await traiterAlerte(a);
  if (r?.op) mot(`${r.fait} : ${a.type === 'annonce' ? a.texte : trouver(r.article)?.nom || 'article'}.`, async () => { if (await D.retirer(r.op)) await D.oublierFait(a.id); else mot('C’est déjà enregistré. Ouvre l’article pour corriger.'); });
  return r && { fait: r.fait, article: r.article };
});
route();
D.demarrer().then(() => { route(); D.actualiser(); }).catch(() => $('vue').replaceChildren(h('div', { class: 'vide' }, h('h2', {}, 'Portant ne s’ouvre pas'), h('p', { class: 'gris' }, 'Ton navigateur empêche Portant de garder ses données. Quitte la navigation privée, puis réessaie.'))));
// À jour toutes les 20 secondes quand l'écran est allumé, et dès que tu reviens.
setInterval(() => { if (document.visibilityState === 'visible') D.actualiser(); }, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { D.actualiser(); dessiner(); } else D.partirMaintenant(); });
addEventListener('online', () => D.actualiser());
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.page) aller(e.data.page); D.actualiser(); });
}
