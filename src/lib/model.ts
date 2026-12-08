import {
  db, uid, etatRang,
  type Logement, type Edl, type Element, type Constat, type Etat, type Personne, type Signature, type TypeEdl,
} from '../db'
import { MODELES_PIECES, MEUBLE_OBLIGATOIRE, COMPTEURS_DEFAUT, CLES_DEFAUT, modeleDe } from '../templates'
import { sha256Hex } from './hash'

// ---------- Création ----------

export function logementVide(): Logement {
  return {
    id: uid(), nom: '', adresse: '', etage: '', porte: '', surface: '',
    typeLocation: 'meuble', annexes: '',
    proprietaire: { nom: '', adresse: '' },
    locataire: { nom: '', adresse: '', contact: '' },
    createdAt: Date.now(),
  }
}

/** Ajoute une pièce depuis un modèle, avec ses éléments (et le mobilier obligatoire s'il y a lieu). */
export async function ajouterPiece(logementId: string, nom: string, avecMeuble: boolean) {
  const ordre = await db.pieces.where('logementId').equals(logementId).count()
  const piece = { id: uid(), logementId, nom, ordre }
  const modele = modeleDe(nom)
  const noms = MODELES_PIECES[modele] ?? MODELES_PIECES['Autre']
  const elements: Element[] = noms.map((n, i) => ({ id: uid(), logementId, pieceId: piece.id, nom: n, quantite: 1, ordre: i }))
  if (avecMeuble) {
    // Ne pose chaque élément obligatoire qu'une fois dans le logement.
    const deja = new Set(
      (await db.elements.where('logementId').equals(logementId).toArray()).map((e) => e.meubleCode).filter(Boolean),
    )
    for (const m of MEUBLE_OBLIGATOIRE) {
      if (m.piece === modele && !deja.has(m.code)) {
        elements.push({ id: uid(), logementId, pieceId: piece.id, nom: m.element, quantite: 1, ordre: elements.length, meubleCode: m.code })
      }
    }
  }
  await db.transaction('rw', db.pieces, db.elements, async () => {
    await db.pieces.add(piece)
    await db.elements.bulkAdd(elements)
  })
  return piece
}

/** Crée le logement avec un inventaire de départ : pièces types, compteurs, clés. */
export async function creerLogement(l: Logement) {
  await db.logements.add(l)
  const meuble = l.typeLocation === 'meuble'
  for (const nom of ['Entrée', 'Séjour', 'Cuisine', 'Chambre', "Salle d'eau", 'WC']) {
    await ajouterPiece(l.id, nom, meuble)
  }
  await db.compteurs.bulkAdd(COMPTEURS_DEFAUT.map((type, ordre) => ({ id: uid(), logementId: l.id, type, numero: '', ordre })))
  await db.cles.bulkAdd(CLES_DEFAUT.map((c, ordre) => ({ id: uid(), logementId: l.id, ...c, ordre })))
}

export async function supprimerLogement(id: string) {
  const edls = await db.edls.where('logementId').equals(id).toArray()
  await db.transaction('rw', [db.logements, db.pieces, db.elements, db.compteurs, db.cles, db.edls, db.constats, db.releves, db.remises, db.photos, db.baux], async () => {
    for (const e of edls) await supprimerEdlInterne(e.id)
    await db.baux.where('logementId').equals(id).delete()
    await db.pieces.where('logementId').equals(id).delete()
    await db.elements.where('logementId').equals(id).delete()
    await db.compteurs.where('logementId').equals(id).delete()
    await db.cles.where('logementId').equals(id).delete()
    await db.logements.delete(id)
  })
}

async function supprimerEdlInterne(edlId: string) {
  const constats = await db.constats.where('edlId').equals(edlId).toArray()
  const releves = await db.releves.where('edlId').equals(edlId).toArray()
  const photos = [...constats.flatMap((c) => c.photoIds), ...releves.flatMap((r) => r.photoIds)]
  await db.photos.bulkDelete(photos)
  await db.constats.where('edlId').equals(edlId).delete()
  await db.releves.where('edlId').equals(edlId).delete()
  await db.remises.where('edlId').equals(edlId).delete()
  await db.edls.delete(edlId)
}

/** Supprime un état des lieux, ses constats et ses photos. Les sorties en cours qui y étaient liées perdent la comparaison. */
export async function supprimerEdl(edlId: string) {
  await db.transaction('rw', [db.edls, db.constats, db.releves, db.remises, db.photos], async () => {
    const liees = await db.edls.filter((e) => e.entreeId === edlId && e.statut === 'brouillon').toArray()
    for (const s of liees) await db.edls.update(s.id, { entreeId: undefined })
    await supprimerEdlInterne(edlId)
  })
}

/** Sorties qui s'appuient sur cet état des lieux d'entrée. */
export async function sortiesLiees(edlId: string) {
  return db.edls.filter((e) => e.entreeId === edlId).toArray()
}

export function maintenantLocal() {
  const d = new Date()
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset())
  return d.toISOString().slice(0, 16)
}

/** Dernier état des lieux d'entrée signé du logement, pour lier une sortie (F4). */
export async function derniereEntreeSignee(logementId: string) {
  const edls = await db.edls.where('logementId').equals(logementId).toArray()
  return edls
    .filter((e) => e.type === 'entree' && e.statut === 'signe')
    .sort((a, b) => b.date.localeCompare(a.date))[0]
}

export async function creerEdl(logementId: string, type: TypeEdl): Promise<Edl> {
  const l = await db.logements.get(logementId)
  if (!l) throw new Error('Logement introuvable')
  const entree = type === 'sortie' ? await derniereEntreeSignee(logementId) : undefined
  const edl: Edl = {
    id: uid(), logementId, type, date: maintenantLocal(),
    entreeId: entree?.id,
    nouvelleAdresseLocataire: '',
    proprietaire: { ...l.proprietaire }, locataire: { ...l.locataire },
    mandataire: l.mandataire ? { ...l.mandataire } : undefined,
    reservesProprietaire: '', reservesLocataire: '',
    statut: 'brouillon', createdAt: Date.now(),
  }
  await db.edls.add(edl)
  return edl
}

// ---------- Document : vue complète d'un état des lieux ----------

export interface LigneElement {
  elementId: string
  nom: string
  quantiteAttendue: number
  meubleCode?: string
  present: boolean | null
  quantite: number | null
  etat: Etat | null
  commentaire: string
  photoIds: string[]
  usureNormale?: boolean
  entree?: { present: boolean | null; quantite: number | null; etat: Etat | null; commentaire: string; photoIds: string[] }
}
export interface DocPiece { id: string; nom: string; elements: LigneElement[] }
export interface DocCompteur { id: string; type: string; numero: string; index: string; photoIds: string[]; entreeIndex?: string }
export interface DocCle { id: string; type: string; destination: string; attendu: number; nombre: number | null; entreeNombre?: number | null }

export interface DocEdl {
  version: 1
  edl: { id: string; type: TypeEdl; date: string; entreeDate?: string; nouvelleAdresseLocataire?: string }
  logement: { nom: string; adresse: string; etage: string; porte: string; surface: string; typeLocation: string; annexes: string }
  proprietaire: Personne
  locataire: Personne
  mandataire?: Personne
  pieces: DocPiece[]
  compteurs: DocCompteur[]
  cles: DocCle[]
  reservesProprietaire: string
  reservesLocataire: string
  sigProprietaire?: Signature
  sigLocataire?: Signature
  photoHashes?: Record<string, string>
}

export async function construireDocument(edlId: string): Promise<DocEdl | undefined> {
  const edl = await db.edls.get(edlId)
  if (!edl) return undefined
  if (edl.statut === 'signe' && edl.snapshot) return JSON.parse(edl.snapshot) as DocEdl
  const l = await db.logements.get(edl.logementId)
  if (!l) return undefined
  const [pieces, elements, compteurs, cles, constats, releves, remises] = await Promise.all([
    db.pieces.where('logementId').equals(l.id).sortBy('ordre'),
    db.elements.where('logementId').equals(l.id).sortBy('ordre'),
    db.compteurs.where('logementId').equals(l.id).sortBy('ordre'),
    db.cles.where('logementId').equals(l.id).sortBy('ordre'),
    db.constats.where('edlId').equals(edlId).toArray(),
    db.releves.where('edlId').equals(edlId).toArray(),
    db.remises.where('edlId').equals(edlId).toArray(),
  ])
  const cMap = new Map(constats.map((c) => [c.elementId, c]))
  const rMap = new Map(releves.map((r) => [r.compteurId, r]))
  const kMap = new Map(remises.map((r) => [r.cleId, r]))

  let entree: DocEdl | undefined
  if (edl.type === 'sortie' && edl.entreeId) entree = await construireDocument(edl.entreeId)
  const eEl = new Map(entree?.pieces.flatMap((p) => p.elements.map((e) => [e.elementId, e] as const)) ?? [])
  const eCpt = new Map(entree?.compteurs.map((c) => [c.id, c]) ?? [])
  const eCle = new Map(entree?.cles.map((c) => [c.id, c]) ?? [])

  return {
    version: 1,
    edl: {
      id: edl.id, type: edl.type, date: edl.date,
      entreeDate: entree?.edl.date,
      nouvelleAdresseLocataire: edl.nouvelleAdresseLocataire,
    },
    logement: {
      nom: l.nom, adresse: l.adresse, etage: l.etage, porte: l.porte, surface: l.surface,
      typeLocation: l.typeLocation, annexes: l.annexes,
    },
    proprietaire: edl.proprietaire, locataire: edl.locataire, mandataire: edl.mandataire,
    pieces: pieces.map((p) => ({
      id: p.id, nom: p.nom,
      elements: elements.filter((e) => e.pieceId === p.id).map((e) => {
        const c = cMap.get(e.id)
        const en = eEl.get(e.id)
        return {
          elementId: e.id, nom: e.nom, quantiteAttendue: e.quantite, meubleCode: e.meubleCode,
          present: c?.present ?? null, quantite: c?.quantite ?? null, etat: c?.etat ?? null,
          commentaire: c?.commentaire ?? '', photoIds: c?.photoIds ?? [], usureNormale: c?.usureNormale,
          entree: en ? { present: en.present, quantite: en.quantite, etat: en.etat, commentaire: en.commentaire, photoIds: en.photoIds } : undefined,
        }
      }),
    })),
    compteurs: compteurs.map((c) => ({
      id: c.id, type: c.type, numero: c.numero,
      index: rMap.get(c.id)?.index ?? '', photoIds: rMap.get(c.id)?.photoIds ?? [],
      entreeIndex: eCpt.get(c.id)?.index,
    })),
    cles: cles.map((k) => ({
      id: k.id, type: k.type, destination: k.destination, attendu: k.nombre,
      nombre: kMap.get(k.id)?.nombre ?? null,
      entreeNombre: eCle.get(k.id)?.nombre,
    })),
    reservesProprietaire: edl.reservesProprietaire,
    reservesLocataire: edl.reservesLocataire,
    sigProprietaire: edl.sigProprietaire,
    sigLocataire: edl.sigLocataire,
  }
}

export const ligneVue = (e: LigneElement) => e.present === false || (e.present === true && e.etat !== null)

// ---------- Écarts entrée / sortie (F20) ----------

export interface Ecart { pieceNom: string; ligne?: LigneElement; cle?: DocCle; motifs: string[] }

export function calculerEcarts(doc: DocEdl): Ecart[] {
  if (doc.edl.type !== 'sortie') return []
  const out: Ecart[] = []
  for (const p of doc.pieces) {
    for (const e of p.elements) {
      if (!e.entree) continue
      const motifs: string[] = []
      if (e.entree.present !== false && e.present === false) motifs.push('Élément manquant')
      if (e.entree.quantite != null && e.quantite != null && e.quantite < e.entree.quantite) {
        motifs.push(`Quantité inférieure (${e.quantite} au lieu de ${e.entree.quantite})`)
      }
      if (e.present !== false && etatRang(e.etat) > etatRang(e.entree.etat) && etatRang(e.entree.etat) >= 0) {
        motifs.push('État dégradé')
      }
      if (motifs.length) out.push({ pieceNom: p.nom, ligne: e, motifs })
    }
  }
  for (const k of doc.cles) {
    const ref = k.entreeNombre ?? k.attendu
    if (k.nombre != null && k.nombre < ref) out.push({ pieceNom: 'Clés', cle: k, motifs: [`Clé non rendue (${k.nombre} sur ${ref})`] })
  }
  return out
}

// ---------- Contrôles avant signature ----------

export interface Controle { ok: boolean; label: string }

export function controlerMentions(doc: DocEdl, avecSignatures = false): Controle[] {
  const toutes = doc.pieces.flatMap((p) => p.elements)
  const nonVus = toutes.filter((e) => !ligneVue(e)).length
  const c: Controle[] = [
    { ok: true, label: `Type : état des lieux ${doc.edl.type === 'entree' ? "d'entrée" : 'de sortie'}` },
    { ok: !!doc.edl.date, label: "Date d'établissement" },
    { ok: !!doc.logement.adresse.trim(), label: 'Adresse du logement' },
    { ok: !!doc.proprietaire.nom.trim() && !!doc.proprietaire.adresse.trim(), label: 'Nom et domicile du bailleur' },
    { ok: !!doc.locataire.nom.trim(), label: 'Nom du locataire' },
    { ok: doc.cles.length > 0 && doc.cles.every((k) => k.nombre != null), label: 'Détail des clés remises' },
    { ok: nonVus === 0, label: nonVus === 0 ? 'Tous les éléments décrits' : `Éléments à décrire : ${nonVus}` },
  ]
  if (doc.edl.type === 'sortie') {
    c.push({ ok: !!doc.edl.nouvelleAdresseLocataire?.trim(), label: 'Nouvelle adresse du locataire' })
    c.push({ ok: !!doc.edl.entreeDate, label: "Date de l'état des lieux d'entrée" })
  }
  if (doc.logement.typeLocation === 'meuble') {
    const presents = new Set(toutes.filter((e) => e.meubleCode && e.present === true).map((e) => e.meubleCode))
    const manquants = MEUBLE_OBLIGATOIRE.filter((m) => !presents.has(m.code))
    c.push({
      ok: manquants.length === 0,
      label: manquants.length === 0
        ? 'Mobilier obligatoire du meublé : 11/11'
        : `Mobilier obligatoire manquant : ${manquants.map((m) => m.label).join(', ')}`,
    })
  }
  if (avecSignatures) {
    c.push({ ok: !!doc.sigProprietaire, label: 'Signature du bailleur' })
    c.push({ ok: !!doc.sigLocataire, label: 'Signature du locataire' })
  }
  return c
}

// ---------- Verrouillage (F26) ----------

/** Fige le document, calcule l'empreinte et enregistre le PDF. Irréversible. */
export async function verrouiller(edlId: string, genererPdf: (doc: DocEdl, hash: string) => Promise<Blob>) {
  const doc = await construireDocument(edlId)
  if (!doc) throw new Error('État des lieux introuvable')
  const ids = [...doc.pieces.flatMap((p) => p.elements.flatMap((e) => e.photoIds)), ...doc.compteurs.flatMap((c) => c.photoIds)]
  const photoHashes: Record<string, string> = {}
  for (const id of ids) {
    const p = await db.photos.get(id)
    if (p) photoHashes[id] = await sha256Hex(await p.blob.arrayBuffer())
  }
  doc.photoHashes = photoHashes
  const snapshot = JSON.stringify(doc)
  const hash = await sha256Hex(new TextEncoder().encode(snapshot))
  const pdf = await genererPdf(doc, hash)
  await db.edls.update(edlId, { statut: 'signe', snapshot, hash, pdf })
  // Une entrée signée se rattache au bail du logement qui l'attend (le plus récent sans entrée).
  if (doc.edl.type === 'entree') {
    const e = await db.edls.get(edlId)
    const b = (await db.baux.where('logementId').equals(e!.logementId).toArray())
      .filter((x) => !x.edlEntreeId).sort((x, y) => y.createdAt - x.createdAt)[0]
    if (b) await db.baux.update(b.id, { edlEntreeId: edlId })
  }
}

export async function majConstat(edlId: string, elementId: string, patch: Partial<Constat>) {
  const id = `${edlId}:${elementId}`
  await db.transaction('rw', db.constats, async () => {
    const c = (await db.constats.get(id)) ?? { id, edlId, elementId, present: null, quantite: null, etat: null, commentaire: '', photoIds: [] }
    await db.constats.put({ ...c, ...patch })
  })
}


/** Ajoute un élément à une pièce de l'inventaire. S'il correspond à un élément obligatoire du meublé encore absent, il est marqué comme tel. */
export async function ajouterElement(logementId: string, pieceId: string, nom: string) {
  const els = await db.elements.where('logementId').equals(logementId).toArray()
  const codes = new Set(els.map((e) => e.meubleCode).filter(Boolean))
  const m = MEUBLE_OBLIGATOIRE.find((x) => x.element.toLowerCase() === nom.toLowerCase() && !codes.has(x.code))
  const ordre = els.filter((e) => e.pieceId === pieceId).length
  const id = uid()
  await db.elements.add({ id, logementId, pieceId, nom, quantite: 1, ordre, meubleCode: m?.code })
  return id
}
