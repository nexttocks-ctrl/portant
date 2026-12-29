// Portant : comprend une notification Vinted recopiée par l'iPhone. Sert au téléphone (page Alertes) et au Mac (qui la fait sonner).

const SORTES = [['offre', /\boffre|propose|négoci/i], ['vente', /\bvendu|a acheté|nouvelle vente|félicitations/i], ['argent', /porte-monnaie|virement|transaction (est )?finalisée|paiement/i], ['colis', /colis|bordereau|livr(é|aison)|expédi|point relais|commande/i], ['message', /message|répond|écrit/i]];

/** Une annonce envoyée avec Partager. Le nom vient de l'adresse de l'annonce, sinon du texte partagé. null si ce n'en est pas une. */
export function lirePartage(brut) {
  const tout = String(brut ?? '');
  if (!/^Partage Portant\b/.test(tout)) return null;
  const [, id, slug] = /vinted\.[a-z.]{2,6}\/items\/(\d{1,20})(?:-([\w%-]+))?/i.exec(tout) || [];
  const reste = tout.replace(/^Partage Portant/, '').replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  let mots = (slug || '').replace(/-/g, ' ').trim();
  try { mots = decodeURIComponent(mots); } catch { /* adresse abîmée : on garde tel quel */ }
  const nom = (mots || reste).slice(0, 120);
  if (!id && !nom) return null;
  const prix = [...reste.matchAll(/(\d{1,5})(?:[.,](\d{2}))?\s*€/g)];
  return { nom: nom ? nom[0].toUpperCase() + nom.slice(1) : 'Annonce Vinted', lien: id ? `https://www.vinted.fr/items/${id}` : '', prix: prix.length === 1 ? Number(prix[0][1]) * 100 + Number(prix[0][2] || 0) : null };
}
/** Une vente sûre, assez pour la noter toute seule. Au moindre doute, le bouton « Noter la vente » suffit. */
export const venteSure = (a) => {
  const t = `${a.titre} ${a.texte}`;
  return a.type === 'vente' && /(tu as|vous avez|a été|est|article|c.est) vendu|a acheté|nouvelle vente/i.test(t) && !/\b(pas|plus|jamais|annul\S*|rembours\S*|si|quand|bientôt|similaire\S*)\b/i.test(t);
};
/** Première ligne : le titre. La suite : le texte. */
export function lireRecu({ id, brut, creeLe }) {
  const annonce = lirePartage(brut);
  if (annonce) return { type: 'annonce', id: `recu-${id}`, titre: 'Annonce partagée', texte: annonce.nom, lien: annonce.lien || null, le: new Date(creeLe).toISOString(), annonce };
  const lignes = String(brut ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  // Le raccourci a envoyé un texte vide : la notification a bien eu lieu, on la signale sans l'inventer.
  if (!lignes.length) lignes.push('Nouvelle notification Vinted', 'Le texte n’est pas arrivé. Ouvre Vinted pour la lire.');
  const tout = lignes.join(' ');
  return { type: SORTES.find(([, r]) => r.test(tout))?.[0] || 'message', id: `recu-${id}`, titre: lignes[0].slice(0, 120), texte: lignes.slice(1).join(' ').slice(0, 400), lien: 'https://www.vinted.fr/inbox', le: new Date(creeLe).toISOString() };
}
