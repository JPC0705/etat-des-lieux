import { Table, TablePhotos, transaction } from './lib/store'

// ---------- Types ----------

export type TypeLocation = 'meuble' | 'non_meuble'
export type TypeEdl = 'entree' | 'sortie'
export type Etat = 'neuf' | 'bon' | 'usage' | 'mauvais'

export const ETATS: { value: Etat; label: string }[] = [
  { value: 'neuf', label: 'Neuf' },
  { value: 'bon', label: 'Bon' },
  { value: 'usage', label: 'Usagé' },
  { value: 'mauvais', label: 'Mauvais' },
]
export const etatLabel = (e?: Etat | null) => ETATS.find((x) => x.value === e)?.label ?? '—'
export const etatRang = (e?: Etat | null) => (e ? ETATS.findIndex((x) => x.value === e) : -1)

export interface Personne {
  nom: string
  adresse: string
  contact?: string
}

export interface Logement {
  id: string
  nom: string
  adresse: string
  etage: string
  porte: string
  surface: string
  typeLocation: TypeLocation
  annexes: string
  proprietaire: Personne
  locataire: Personne
  mandataire?: Personne
  createdAt: number
}

export interface Piece {
  id: string
  logementId: string
  nom: string
  ordre: number
}

export interface Element {
  id: string
  logementId: string
  pieceId: string
  nom: string
  quantite: number
  ordre: number
  /** Code d'un des 11 éléments obligatoires du meublé (décret 2015-981) */
  meubleCode?: string
}

export interface CompteurRef {
  id: string
  logementId: string
  type: string
  numero: string
  ordre: number
}

export interface CleRef {
  id: string
  logementId: string
  type: string
  destination: string
  nombre: number
  ordre: number
}

export interface Signature {
  nom: string
  date: number
  png: string // data URL
}

export interface Edl {
  id: string
  logementId: string
  type: TypeEdl
  date: string // AAAA-MM-JJTHH:mm
  entreeId?: string
  nouvelleAdresseLocataire?: string
  proprietaire: Personne
  locataire: Personne
  mandataire?: Personne
  reservesProprietaire: string
  reservesLocataire: string
  sigProprietaire?: Signature
  sigLocataire?: Signature
  statut: 'brouillon' | 'signe'
  /** Contenu figé au verrouillage (JSON) et son empreinte SHA-256 */
  snapshot?: string
  hash?: string
  pdf?: Blob
  createdAt: number
}

export interface Constat {
  id: string // `${edlId}:${elementId}`
  edlId: string
  elementId: string
  present: boolean | null
  quantite: number | null
  etat: Etat | null
  commentaire: string
  photoIds: string[]
  usureNormale?: boolean
}

export interface Releve {
  id: string // `${edlId}:${compteurId}`
  edlId: string
  compteurId: string
  index: string
  photoIds: string[]
}

export interface Remise {
  id: string // `${edlId}:${cleId}`
  edlId: string
  cleId: string
  nombre: number | null
}

/** Bail meublé lié à un état des lieux d'entrée signé. Les champs du formulaire sont dans `champs`. */
export interface Bail {
  id: string
  logementId: string
  /** État des lieux d'entrée rattaché (fait en général après la signature du bail). */
  edlEntreeId?: string
  /** Vrai si l'état des lieux d'entrée était déjà signé et a été inclus dans le PDF du bail au verrouillage. */
  edlInclus?: boolean
  champs: Record<string, string | number | boolean | string[] | undefined>
  sigBailleur?: Signature
  sigLocataire?: Signature
  sigLocataire2?: Signature
  statut: 'brouillon' | 'signe'
  snapshot?: string
  hash?: string
  pdf?: Blob
  createdAt: number
}

export interface Photo {
  id: string
  blob: Blob
  createdAt: number
}

// ---------- Base ----------

/** Données dans Supabase (voir lib/store.ts), avec la même interface qu'avant. */
export const db = {
  logements: new Table<Logement>('logements'),
  pieces: new Table<Piece>('pieces'),
  elements: new Table<Element>('elements'),
  compteurs: new Table<CompteurRef>('compteurs'),
  cles: new Table<CleRef>('cles'),
  edls: new Table<Edl>('edls', true),
  constats: new Table<Constat>('constats'),
  releves: new Table<Releve>('releves'),
  remises: new Table<Remise>('remises'),
  baux: new Table<Bail>('baux', true),
  photos: new TablePhotos(),
  transaction,
  table(nom: string) { return (db as unknown as Record<string, Table<{ id: string }>>)[nom] },
}

export const TABLES_DONNEES = [
  'logements', 'pieces', 'elements', 'compteurs', 'cles', 'edls', 'constats', 'releves', 'remises', 'baux',
] as const
/** Tables dont les lignes portent un PDF (Blob) à sortir en fichier dans la sauvegarde. */
export const TABLES_PDF = ['edls', 'baux'] as const

export const uid = () => crypto.randomUUID()

