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

export const MODELES_PIECES: Record<string, string[]> = {
  'Entrée': [...BASE, 'Porte palière et serrure', 'Interphone'],
  'Séjour': [...BASE, 'Fenêtres', 'Volets', 'Radiateur', 'Canapé'],
  'Cuisine': [...BASE, 'Fenêtres', 'Évier et robinetterie', 'Plan de travail', 'Placards', 'Hotte'],
  'Chambre': [...BASE, 'Fenêtres', 'Radiateur', 'Placard', 'Table de chevet'],
  "Salle d'eau": [...BASE.filter((x) => x !== 'Prises électriques'), 'Douche ou baignoire', 'Lavabo et robinetterie', 'Miroir', 'Ventilation'],
  'WC': ['Sol', 'Murs', 'Plafond', 'Porte', 'Éclairage', 'Cuvette et abattant', 'Chasse d\'eau'],
  'Autre': [...BASE],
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
