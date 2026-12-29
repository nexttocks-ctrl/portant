// Portant : parle à la base Firebase de la personne, avec de simples demandes web. Le même fichier sert sur le Mac et sur le téléphone.
//
// Tout est rangé sous « portant/<son numéro de compte>/… ». Les règles ci-dessous n'y laissent entrer que ce compte.
// La clé « apiKey » de Firebase n'est pas un secret : elle dit seulement à quelle base s'adresser. C'est la connexion et les règles qui protègent.
// Le mot de passe n'est jamais gardé : seulement un jeton de session, sur l'appareil.

export const REGLES = `rules_version = '2';
service cloud.firestore {
  match /databases/{base}/documents {
    match /portant/{compte}/{reste=**} {
      allow read, write: if request.auth != null && request.auth.uid == compte;
    }
    // L'iPhone peut déposer une notification, sans rien lire, avec l'adresse secrète créée dans l'application.
    match /portant/{compte}/entree/{cle}/recus/{recu} {
      allow create: if cle.size() >= 40 && exists(/databases/$(base)/documents/portant/$(compte)/entree/$(cle))
        && request.resource.data.keys().hasOnly(['j']) && request.resource.data.j is string && request.resource.data.j.size() < 1500;
    }
  }
}`;

const ADRESSES = { compte: 'https://identitytoolkit.googleapis.com/v1', jeton: 'https://securetoken.googleapis.com/v1', base: 'https://firestore.googleapis.com/v1' };

export class ErreurNuage extends Error { constructor(code, message) { super(message); this.code = code; } }

const PROJET = /^[a-z][a-z0-9-]{4,29}$/;
const CLE = /^[\w.-]{20,120}$/;
const DEBUT = 'PORTANT2:';

/** Lit le bloc « firebaseConfig » copié depuis Firebase, ou le code donné par le Mac. null si rien d'utilisable. */
export function lireConfig(texte) {
  const t = String(texte ?? '').trim();
  const court = /PORTANT2:([^:\s]+):([^:\s]+)/.exec(t);
  const champ = (nom) => new RegExp(`["']?${nom}["']?\\s*[:=]\\s*["'\`]([^"'\`]+)["'\`]`).exec(t)?.[1]?.trim();
  const projet = court ? court[1] : champ('projectId');
  const cle = court ? court[2] : champ('apiKey');
  return PROJET.test(projet || '') && CLE.test(cle || '') ? { projet, cle } : null;
}
export const codeTelephone = ({ projet, cle }) => `${DEBUT}${projet}:${cle}`;

const PHRASES = {
  EMAIL_EXISTS: 'Cette adresse a déjà un accès. Vérifie le mot de passe.',
  INVALID_LOGIN_CREDENTIALS: 'Adresse ou mot de passe incorrect.', INVALID_PASSWORD: 'Adresse ou mot de passe incorrect.', EMAIL_NOT_FOUND: 'Adresse ou mot de passe incorrect.',
  INVALID_EMAIL: "Cette adresse e-mail n'est pas valable.", MISSING_PASSWORD: 'Écris ton mot de passe.', WEAK_PASSWORD: 'Choisis un mot de passe plus long.', PASSWORD_DOES_NOT_MEET_REQUIREMENTS: 'Choisis un mot de passe plus long.',
  OPERATION_NOT_ALLOWED: "Dans Firebase, active d'abord « Adresse e-mail/Mot de passe » (Authentication).", PASSWORD_LOGIN_DISABLED: "Dans Firebase, active d'abord « Adresse e-mail/Mot de passe » (Authentication).", CONFIGURATION_NOT_FOUND: "Dans Firebase, ouvre Authentication et active « Adresse e-mail/Mot de passe ».",
  ADMIN_ONLY_OPERATION: "Dans Firebase, la création de comptes est fermée. Ajoute l'utilisateur à la main dans Authentication.",
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Trop d\'essais. Attends quelques minutes.', USER_DISABLED: 'Cet accès a été désactivé dans Firebase.',
};
const ILLISIBLE = Symbol('illisible');

async function demander(chercher, url, options) {
  let r;
  try { r = await chercher(url, { ...options, cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(25000) }); } catch { throw new ErreurNuage('hors-ligne', 'Pas de connexion internet.'); }
  const corps = await r.json().catch(() => ILLISIBLE);
  if (r.ok) { if (corps === ILLISIBLE) throw new ErreurNuage('autre', 'Firebase a répondu quelque chose d\'illisible.'); return corps; }
  const e = corps?.error ?? corps?.[0]?.error ?? {};
  throw Object.assign(new ErreurNuage('autre', `Firebase a répondu par une erreur ${r.status}.`), { statut: r.status, raison: String(e.message ?? ''), etat: e.status });
}
const poster = (chercher, url, objet) => demander(chercher, url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(objet) });

/** Ouvre l'accès, ou le crée la première fois. Renvoie { projet, cle, uid, refresh }. */
export async function connecter({ projet, cle }, email, motDePasse, { creer = false, chercher = fetch, adresses = ADRESSES } = {}) {
  try {
    const r = await poster(chercher, `${adresses.compte}/accounts:${creer ? 'signUp' : 'signInWithPassword'}?key=${encodeURIComponent(cle)}`, { email: email.trim(), password: motDePasse, returnSecureToken: true });
    return { projet, cle, uid: r.localId, refresh: r.refreshToken };
  } catch (e) {
    if (!e.statut) throw e;
    const code = e.raison.split(' ')[0];
    if (creer && code === 'EMAIL_EXISTS') return connecter({ projet, cle }, email, motDePasse, { chercher, adresses });
    if (/api key/i.test(e.raison)) throw new ErreurNuage('connexion', 'La clé apiKey n\'est pas reconnue. Recopie le bloc firebaseConfig en entier.');
    throw new ErreurNuage('connexion', PHRASES[code] || `Firebase a refusé la connexion (${code || e.statut}).`);
  }
}

/** Là où l'iPhone dépose les notifications de Vinted. La clé, tirée au hasard, est le seul secret. */
export const adresseDepot = (compte, cle) => `${ADRESSES.base}/projects/${compte.projet}/databases/%28default%29/documents/portant/${compte.uid}/entree/${cle}/recus`;

/** Une base ouverte. Chaque document contient un seul texte JSON : pas de forme à déclarer dans Firebase. */
export class Base {
  constructor(compte, { chercher = (...a) => fetch(...a), adresses = ADRESSES, maintenant = Date.now, surJeton = () => {} } = {}) {
    Object.assign(this, { compte, chercher, adresses, maintenant, surJeton, jeton: null, fin: 0, enCours: null });
    this.racine = `projects/${compte.projet}/databases/(default)/documents/portant/${compte.uid}`;
  }

  async lireJeton() {
    if (this.jeton && this.fin > this.maintenant() + 60000) return this.jeton;
    this.enCours ||= this.renouveler().finally(() => { this.enCours = null; });
    return this.enCours;
  }
  async renouveler() {
    let r;
    try {
      r = await demander(this.chercher, `${this.adresses.jeton}/token?key=${encodeURIComponent(this.compte.cle)}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: this.compte.refresh }) });
    } catch (e) {
      if (e.statut >= 400 && e.statut < 500 && e.statut !== 429) throw new ErreurNuage('connexion', 'Ta connexion a expiré. Reconnecte-toi.');
      throw e;
    }
    this.jeton = r.id_token; this.fin = this.maintenant() + Number(r.expires_in) * 1000;
    if (r.refresh_token && r.refresh_token !== this.compte.refresh) { this.compte = { ...this.compte, refresh: r.refresh_token }; await this.surJeton(r.refresh_token); }
    return this.jeton;
  }

  async appeler(chemin, options = {}) {
    const entetes = { Authorization: `Bearer ${await this.lireJeton()}`, ...(options.body ? { 'Content-Type': 'application/json' } : {}) };
    try { return await demander(this.chercher, `${this.adresses.base}/${chemin}`, { ...options, headers: entetes }); } catch (e) {
      if (!e.statut) throw e;
      if (e.statut === 404 && /database/i.test(e.raison)) throw new ErreurNuage('base', "La base de données n'existe pas encore : crée-la dans Firestore Database.");
      if (e.statut === 403 && /has not been used|disabled/i.test(e.raison)) throw new ErreurNuage('base', "La base de données n'existe pas encore : crée-la dans Firestore Database.");
      if (e.statut === 403) throw new ErreurNuage('regles', 'Firebase refuse l\'accès : les règles ne sont pas encore publiées, ou pas celles de Portant.');
      if (e.statut === 401) { this.jeton = null; throw new ErreurNuage('connexion', 'Ta connexion a expiré. Reconnecte-toi.'); }
      if (e.statut === 429) throw new ErreurNuage('quota', 'La limite gratuite du jour est atteinte. Tout reprendra demain.');
      throw e;
    }
  }

  static contenu(d) { try { return JSON.parse(d.fields.j.stringValue); } catch { return null; } }

  /** Un document, ou null s'il n'existe pas. */
  async lire(chemin) {
    try { return Base.contenu(await this.appeler(`${this.racine}/${chemin}`)); } catch (e) { if (e.statut === 404) return null; throw e; }
  }
  /** Tous les documents d'une collection : [{ id, ...contenu }]. */
  async lister(collection) {
    const tout = [];
    let suite = '';
    do {
      const r = await this.appeler(`${this.racine}/${collection}?pageSize=300${suite && `&pageToken=${encodeURIComponent(suite)}`}`);
      for (const d of r.documents || []) { const c = Base.contenu(d); tout.push({ ...(c && typeof c === 'object' ? c : { illisible: true, brut: d.fields?.j?.stringValue }), id: d.name.split('/').pop(), creeLe: d.createTime }); } // brut : une notification déposée par l'iPhone est un simple texte
      suite = r.nextPageToken || '';
    } while (suite);
    return tout;
  }
  /** Écrit ou supprime (null) plusieurs documents d'un seul coup : tout passe, ou rien. */
  async lot(ecritures) {
    if (!ecritures.length) return;
    await this.appeler(`projects/${this.compte.projet}/databases/(default)/documents:commit`, { method: 'POST', body: JSON.stringify({
      writes: ecritures.map(([chemin, objet]) => (objet === null ? { delete: `${this.racine}/${chemin}` } : { update: { name: `${this.racine}/${chemin}`, fields: { j: { stringValue: JSON.stringify(objet) } } } })),
    }) });
  }
  ecrire(chemin, objet) { return this.lot([[chemin, objet]]); }
  supprimer(chemin) { return this.lot([[chemin, null]]); }
}
