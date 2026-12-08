// Modèles de pièces et liste du mobilier obligatoire d'un meublé.

/** Les 11 éléments du décret n° 2015-981 du 31 juillet 2015. */
export const MEUBLE_OBLIGATOIRE: { code: string; label: string; piece: string; element: string }[] = [
  { code: 'literie', label: 'Literie avec couette ou couverture', piece: 'Chambre', element: 'Lit avec couette ou couverture' },
  { code: 'occultation', label: 'Occultation des fenêtres des chambres', piece: 'Chambre', element: 'Volets ou rideaux occultants' },
  { code: 'plaques', label: 'Plaques de cuisson', piece: 'Cuisine', element: 'Plaques de cuisson' },
  { code: 'four', label: 'Four ou four à micro-ondes', piece: 'Cuisine', element: 'Four ou micro-ondes' },
  { code: 'frigo', label: 'Réfrigérateur avec compartiment à −6 °C ou moins (ou congélateur)', piece: 'Cuisine', element: 'Réfrigérateur avec freezer' },
  { code: 'vaisselle', label: 'Vaisselle en nombre suffisant', piece: 'Cuisine', element: 'Vaisselle (assiettes, verres, couverts)' },
  { code: 'ustensiles', label: 'Ustensiles de cuisine', piece: 'Cuisine', element: 'Ustensiles de cuisine' },
  { code: 'table', label: 'Table et sièges', piece: 'Séjour', element: 'Table et chaises' },
  { code: 'etageres', label: 'Étagères de rangement', piece: 'Séjour', element: 'Étagères de rangement' },
  { code: 'luminaires', label: 'Luminaires', piece: 'Séjour', element: 'Luminaires' },
  { code: 'entretien', label: "Matériel d'entretien ménager adapté", piece: 'Entrée', element: "Matériel d'entretien (aspirateur, balai)" },
]

const BASE = ['Sol', 'Murs', 'Plafond', 'Porte', 'Prises électriques', 'Interrupteurs', 'Éclairage']

/** Éléments posés à la création de chaque pièce. */
export const MODELES_PIECES: Record<string, string[]> = {
  'Entrée': [...BASE, 'Porte palière et serrure', 'Interphone', 'Placard', 'Patère ou portemanteau'],
  'Séjour': [...BASE, 'Fenêtres', 'Volets', 'Rideaux', 'Radiateur', 'Canapé', 'Table basse', 'Meuble TV'],
  'Cuisine': [...BASE, 'Fenêtres', 'Volets', 'Radiateur', 'Évier et robinetterie', 'Plan de travail', 'Placards', 'Hotte', 'Table et chaises', 'Poubelle'],
  'Chambre': [...BASE, 'Fenêtres', 'Radiateur', 'Placard ou armoire', 'Table de chevet', 'Lampe de chevet', 'Bureau et chaise'],
  "Salle d'eau": [...BASE, 'Fenêtre', 'Radiateur ou sèche-serviettes', 'Douche ou baignoire', 'Pare-douche ou rideau', 'Lavabo et robinetterie', 'Miroir', 'Meuble de rangement', 'Ventilation'],
  'WC': ['Sol', 'Murs', 'Plafond', 'Porte', 'Éclairage', 'Cuvette et abattant', "Chasse d'eau", 'Lave-mains', 'Ventilation', 'Dérouleur papier'],
  'Autre': [...BASE, 'Fenêtres', 'Radiateur'],
}

/** Catalogue proposé en un toucher pour compléter une pièce (inventaire et visite). */
export const SUGGESTIONS: Record<string, string[]> = {
  'Toutes': [
    'Sol', 'Murs', 'Plafond', 'Porte', 'Fenêtres', 'Volets', 'Rideaux', 'Stores', 'Radiateur', 'Climatisation',
    'Prises électriques', 'Interrupteurs', 'Éclairage', 'Luminaires', 'Détecteur de fumée', 'Plinthes', 'Placard',
    'Étagères de rangement', 'Table et chaises', 'Miroir', 'Tableau électrique', 'Prise TV / internet',
  ],
  'Entrée': ['Porte palière et serrure', 'Interphone', 'Patère ou portemanteau', 'Meuble à chaussures', 'Aspirateur', 'Balai et serpillière', 'Fer et table à repasser'],
  'Séjour': ['Canapé', 'Fauteuil', 'Table basse', 'Meuble TV', 'Télévision', 'Bibliothèque', 'Tapis', 'Lampadaire', 'Canapé-lit'],
  'Cuisine': [
    'Évier et robinetterie', 'Plan de travail', 'Placards', 'Hotte', 'Plaques de cuisson', 'Four', 'Micro-ondes',
    'Réfrigérateur avec freezer', 'Congélateur', 'Lave-vaisselle', 'Lave-linge', 'Bouilloire', 'Cafetière', 'Grille-pain',
    'Vaisselle (assiettes, verres, couverts)', 'Ustensiles de cuisine', 'Casseroles et poêles', 'Poubelle', 'Crédence', 'Tabourets',
  ],
  'Chambre': ['Lit', 'Matelas', 'Sommier', 'Couette ou couverture', 'Oreillers', 'Protège-matelas', 'Placard ou armoire', 'Commode', 'Table de chevet', 'Lampe de chevet', 'Bureau et chaise', 'Rideaux occultants'],
  "Salle d'eau": ['Douche ou baignoire', 'Pare-douche ou rideau', 'Lavabo et robinetterie', 'Meuble vasque', 'Sèche-serviettes', 'Ventilation', 'Lave-linge', 'Sèche-linge', 'Porte-serviettes', 'WC'],
  'WC': ['Cuvette et abattant', "Chasse d'eau", 'Lave-mains', 'Dérouleur papier', 'Brosse WC', 'Ventilation'],
  'Autre': [],
}

/** Suggestions pour une pièce, sans les éléments qu'elle a déjà. */
export function suggestionsPour(nomPiece: string, dejaLa: string[]): string[] {
  const deja = new Set(dejaLa.map((n) => n.toLowerCase()))
  const liste = [...(SUGGESTIONS[modeleDe(nomPiece)] ?? []), ...SUGGESTIONS['Toutes']]
  return [...new Set(liste)].filter((n) => !deja.has(n.toLowerCase()))
}

export const COMPTEURS_DEFAUT = ['Eau froide', 'Eau chaude', 'Électricité HP', 'Électricité HC', 'Gaz']

export const CLES_DEFAUT: { type: string; destination: string; nombre: number }[] = [
  { type: 'Clé', destination: "Porte d'entrée", nombre: 2 },
  { type: 'Clé', destination: 'Boîte aux lettres', nombre: 1 },
  { type: 'Badge', destination: 'Accès immeuble', nombre: 1 },
]

export const COMMENTAIRES_RAPIDES = [
  'Rayure', 'Trace', 'Trou de cheville', 'Tache', 'Éclat', 'Ne fonctionne pas', 'Propre', 'Sale',
]

/** Retrouve le modèle de base d'un nom de pièce (« Chambre 2 » → « Chambre »). */
export function modeleDe(nom: string): string {
  const n = nom.toLowerCase()
  for (const k of Object.keys(MODELES_PIECES)) if (n.startsWith(k.toLowerCase())) return k
  return 'Autre'
}
