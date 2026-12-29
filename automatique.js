// Portant mobile : ce qui se note tout seul, sans le Mac et sans lire Vinted. Choix de la personne du 29/12/2026.
//
// Une vente annoncée par une notification est notée si UN SEUL article du stock correspond. Une annonce partagée est ajoutée au stock.
// Au moindre doute, rien n'est changé : l'alerte garde son bouton.
import * as D from './donnees.js';
import * as R from './js/regles.js';
import * as F from './js/format.js';
import * as A from './js/actions.js';
import * as N from './js/annonces.js';
import * as X from './js/echange.js';
import { venteSure } from './js/nuage/recu.js';

/** L'article en stock dont parle une alerte, ou null au moindre doute. */
export function articleDeAlerte(a, articles) {
  const mots = (t) => ` ${R.normaliser(t).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const texte = mots(`${a.titre} ${a.texte}`);
  const l = articles.filter((x) => R.estEnStock(x) && [N.titreDe(x), x.nom].some((t) => mots(t).length > 7 && texte.includes(mots(t))));
  return l.length === 1 ? l[0] : null;
}
const operation = (article, date, action) => {
  const d = structuredClone(D.etat.d), quand = new Date().toISOString();
  action(d, { quand, date });
  return X.operationChamps(article, d.articles.find((x) => x.id === article.id), { id: crypto.randomUUID(), quand, date });
};

/** Renvoie ce qui a été fait : { fait, article, op }, ou null. */
export async function traiterAlerte(a) {
  const articles = D.etat.d.articles, date = F.aujourdhui(new Date(a.le));
  if (a.type === 'annonce' && a.annonce) {
    const { nom, lien, prix } = a.annonce;
    const deja = lien && articles.find((x) => x.lienVinted === lien);
    if (deja) return { fait: 'Déjà dans ton stock', article: deja.id };
    const enLigne = { enLigne: true, enLigneLe: date, ...(lien ? { lienVinted: lien } : {}) };
    const memes = articles.filter((x) => R.estEnStock(x) && !x.lienVinted && [N.titreDe(x), x.nom].some((t) => R.normaliser(t) === R.normaliser(nom)));
    if (memes.length === 1) {
      const op = operation(memes[0], date, (d, c) => A.modifierArticles(d, [memes[0].id], enLigne, c));
      if (op) await D.noter(op);
      return { fait: 'Reliée à ton article', article: memes[0].id, op: op?.id };
    }
    const op = { id: crypto.randomUUID(), quand: new Date().toISOString(), date, type: 'ajout', article: crypto.randomUUID(), apres: { nom, ...enLigne, ...(prix ? { vente: prix } : {}) } };
    await D.noter(op);
    return { fait: 'Ajoutée au stock, à compléter', article: op.article, op: op.id };
  }
  if (!venteSure(a)) return null;
  const article = articleDeAlerte(a, articles);
  if (!article || !R.estNombre(article.vente)) return null;
  const vus = [...`${a.titre} ${a.texte}`.matchAll(/(\d{1,5})(?:[.,](\d{2}))?\s*€/g)].map((m) => Number(m[1]) * 100 + Number(m[2] || 0));
  const vente = vus.length === 1 && vus[0] > 0 && vus[0] <= article.vente ? vus[0] : article.vente;
  const op = operation(article, date, (d, c) => A.vendreArticle(d, article.id, { vente, date }, c));
  await D.noter(op);
  return { fait: `Notée vendue ${F.montant(vente)}, vérifie le prix`, article: article.id, op: op.id };
}
