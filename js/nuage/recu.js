// Portant : comprend une notification Vinted recopiée par l'iPhone. Sert au téléphone (page Alertes) et au Mac (qui la fait sonner).

const SORTES = [['offre', /\boffre|propose|négoci/i], ['vente', /\bvendu|a acheté|nouvelle vente|félicitations/i], ['argent', /porte-monnaie|virement|transaction (est )?finalisée|paiement/i], ['colis', /colis|bordereau|livr(é|aison)|expédi|point relais|commande/i], ['message', /message|répond|écrit/i]];
/** Première ligne : le titre. La suite : le texte. */
export function lireRecu({ id, brut, creeLe }) {
  const lignes = String(brut ?? '').split('\n').map((l) => l.trim()).filter(Boolean);
  // Le raccourci a envoyé un texte vide : la notification a bien eu lieu, on la signale sans l'inventer.
  if (!lignes.length) lignes.push('Nouvelle notification Vinted', 'Le texte n’est pas arrivé. Ouvre Vinted pour la lire.');
  const tout = lignes.join(' ');
  return { type: SORTES.find(([, r]) => r.test(tout))?.[0] || 'message', id: `recu-${id}`, titre: lignes[0].slice(0, 120), texte: lignes.slice(1).join(' ').slice(0, 400), lien: 'https://www.vinted.fr/inbox', le: new Date(creeLe).toISOString() };
}
