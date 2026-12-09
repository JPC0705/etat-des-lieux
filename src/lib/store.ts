// Accès aux données dans Supabase.
// Toutes les lignes du compte sont chargées en mémoire à la connexion (quelques milliers au plus),
// les lectures se font dans ce miroir et chaque écriture part vers Supabase (regroupée par ligne).
// L'interface imite celle de Dexie utilisée jusqu'ici : db.logements.get(), where().equals()…
import { createClient, type RealtimeChannel, type Session } from '@supabase/supabase-js'

const URL_SUPABASE = import.meta.env.VITE_SUPABASE_URL as string | undefined
const CLE_SUPABASE = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const configure = !!URL_SUPABASE && !!CLE_SUPABASE
export const supabase = createClient(URL_SUPABASE ?? 'http://localhost', CLE_SUPABASE ?? 'cle-absente')

const SEAU = 'fichiers'
type Ligne = Record<string, unknown> & { id: string }

// ---------- État partagé et abonnements ----------

const cache = new Map<string, Map<string, Ligne>>()
let version = 0
const abonnes = new Set<() => void>()
export const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f) } }
export const versionDonnees = () => version
const prevenir = () => { version++; abonnes.forEach((f) => f()) }

export type EtatEnvoi = 'ok' | 'envoi' | 'erreur'
let etatEnvoi: EtatEnvoi = 'ok'
const abonnesEnvoi = new Set<(e: EtatEnvoi) => void>()
export const abonnerEnvoi = (f: (e: EtatEnvoi) => void) => { abonnesEnvoi.add(f); f(etatEnvoi); return () => { abonnesEnvoi.delete(f) } }
const changerEtat = (e: EtatEnvoi) => { etatEnvoi = e; abonnesEnvoi.forEach((f) => f(e)) }

let uid = ''
export const utilisateur = () => uid

const tableCache = (t: string) => {
  let m = cache.get(t)
  if (!m) { m = new Map(); cache.set(t, m) }
  return m
}
const copie = <T,>(x: T): T => structuredClone(x)

// ---------- File d'envoi ----------

type Op = { op: 'put'; data: Ligne } | { op: 'del' }
const file = new Map<string, { tbl: string; id: string; op: Op }>()
let minuterie: ReturnType<typeof setTimeout> | undefined
let envoiEnCours: Promise<void> | null = null

function planifier(tbl: string, id: string, op: Op) {
  file.set(`${tbl}\u0000${id}`, { tbl, id, op })
  changerEtat('envoi')
  clearTimeout(minuterie)
  minuterie = setTimeout(() => { vider() }, 400)
}

/** Envoie tout ce qui est en attente. Renvoie quand tout est enregistré (ou en erreur). */
export async function vider(): Promise<void> {
  if (envoiEnCours) { await envoiEnCours; if (file.size) return vider(); return }
  if (!file.size) { changerEtat('ok'); return }
  const lot = [...file.values()]
  file.clear()
  envoiEnCours = (async () => {
    try {
      const puts = lot.filter((x) => x.op.op === 'put')
      const dels = lot.filter((x) => x.op.op === 'del')
      for (let i = 0; i < puts.length; i += 200) {
        const { error } = await supabase.from('donnees').upsert(
          puts.slice(i, i + 200).map((x) => ({ owner: uid, tbl: x.tbl, id: x.id, data: (x.op as { data: Ligne }).data, updated_at: new Date().toISOString() })),
        )
        if (error) throw error
      }
      const parTable = new Map<string, string[]>()
      for (const d of dels) parTable.set(d.tbl, [...(parTable.get(d.tbl) ?? []), d.id])
      for (const [tbl, ids] of parTable) {
        for (let i = 0; i < ids.length; i += 200) {
          const { error } = await supabase.from('donnees').delete().eq('owner', uid).eq('tbl', tbl).in('id', ids.slice(i, i + 200))
          if (error) throw error
        }
      }
      changerEtat(file.size ? 'envoi' : 'ok')
    } catch (e) {
      console.error('Envoi vers Supabase', e)
      // On remet en file ce qui n'a pas été écrasé entre-temps, et on réessaie plus tard.
      for (const x of lot) { const k = `${x.tbl}\u0000${x.id}`; if (!file.has(k)) file.set(k, x) }
      changerEtat('erreur')
      clearTimeout(minuterie)
      minuterie = setTimeout(() => { vider() }, 5000)
    } finally { envoiEnCours = null }
  })()
  await envoiEnCours
}
export const enAttente = () => file.size > 0 || !!envoiEnCours

// ---------- Fichiers (photos, PDF) ----------

const fichiers = new Map<string, Blob>()
const chemin = (nom: string) => `${uid}/${nom}`

export async function deposerFichier(nom: string, blob: Blob) {
  fichiers.set(nom, blob)
  const { error } = await supabase.storage.from(SEAU).upload(chemin(nom), await blob.arrayBuffer(), { upsert: true, contentType: blob.type || 'application/octet-stream' })
  if (error) throw new Error(`Envoi du fichier impossible : ${error.message}`)
}
export async function lireFichier(nom: string): Promise<Blob | undefined> {
  if (fichiers.has(nom)) return fichiers.get(nom)
  const { data, error } = await supabase.storage.from(SEAU).download(chemin(nom))
  if (error || !data) return undefined
  fichiers.set(nom, data)
  return data
}
export async function supprimerFichiers(noms: string[]) {
  noms.forEach((n) => fichiers.delete(n))
  for (let i = 0; i < noms.length; i += 100) await supabase.storage.from(SEAU).remove(noms.slice(i, i + 100).map(chemin))
}
async function listerFichiers(dossier: string): Promise<string[]> {
  const noms: string[] = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(SEAU).list(chemin(dossier), { limit: 1000, offset })
    if (error || !data?.length) break
    noms.push(...data.map((f) => f.name))
    if (data.length < 1000) break
  }
  return noms
}

/** PDF signé d'un état des lieux ou d'un bail (enregistré dans le stockage). */
export const lirePdf = (tbl: 'edls' | 'baux', id: string) => lireFichier(`pdf/${tbl}-${id}.pdf`)

// ---------- Tables au comportement de Dexie ----------

type Cle = string | number | boolean | undefined

type AvecId = { id: string }
const champ = (x: AvecId, k: string) => (x as unknown as Record<string, unknown>)[k]

class Collection<T extends AvecId> {
  private source: () => T[]
  constructor(source: () => T[]) { this.source = source }
  async toArray() { return this.source().map(copie) }
  async first() { const x = this.source()[0]; return x ? copie(x) : undefined }
  async count() { return this.source().length }
  async sortBy(c: keyof T & string) {
    return (await this.toArray()).sort((a, b) => {
      const x = champ(a, c) as Cle, y = champ(b, c) as Cle
      return x === y ? 0 : (x ?? '') < (y ?? '') ? -1 : 1
    })
  }
  filter(f: (x: T) => boolean) { return new Collection<T>(() => this.source().filter(f)) }
  async delete() { const ids = this.source().map((x) => x.id); await this.supprimer(ids) }
  supprimer: (ids: string[]) => Promise<void> = async () => {}
}

export class Table<T extends AvecId> {
  readonly nom: string
  private avecPdf: boolean
  constructor(nom: string, avecPdf = false) { this.nom = nom; this.avecPdf = avecPdf }
  private lignes = () => [...tableCache(this.nom).values()] as unknown as T[]
  private coll(source: () => T[]) {
    const c = new Collection<T>(source)
    c.supprimer = (ids) => this.bulkDelete(ids)
    return c
  }
  async get(id: string) { const x = tableCache(this.nom).get(id); return x ? (copie(x) as unknown as T) : undefined }
  async toArray() { return this.lignes().map(copie) }
  async count() { return tableCache(this.nom).size }
  where(k: keyof T & string) {
    return { equals: (v: Cle) => this.coll(() => this.lignes().filter((x) => champ(x, k) === v)) }
  }
  orderBy(k: keyof T & string) { return { toArray: () => this.coll(() => this.lignes()).sortBy(k) } }
  filter(f: (x: T) => boolean) { return this.coll(() => this.lignes().filter(f)) }

  async put(x: T) {
    const ligne = { ...x } as unknown as Ligne
    if (this.avecPdf && ligne.pdf instanceof Blob) {
      await deposerFichier(`pdf/${this.nom}-${x.id}.pdf`, ligne.pdf)
      ligne.aPdf = true
    }
    delete ligne.pdf
    for (const k of Object.keys(ligne)) if (ligne[k] === undefined) delete ligne[k]
    tableCache(this.nom).set(x.id, ligne)
    planifier(this.nom, x.id, { op: 'put', data: ligne })
    prevenir()
    return x.id
  }
  add(x: T) { return this.put(x) }
  async bulkPut(xs: T[]) { for (const x of xs) await this.put(x) }
  bulkAdd(xs: T[]) { return this.bulkPut(xs) }
  async update(id: string, patch: Partial<T>) {
    const x = tableCache(this.nom).get(id)
    if (!x) return 0
    await this.put({ ...x, ...patch } as unknown as T)
    return 1
  }
  async delete(id: string) { await this.bulkDelete([id]) }
  async bulkDelete(ids: string[]) {
    const m = tableCache(this.nom)
    const pdfs: string[] = []
    for (const id of ids) {
      if (m.get(id)?.aPdf) pdfs.push(`pdf/${this.nom}-${id}.pdf`)
      m.delete(id)
      planifier(this.nom, id, { op: 'del' })
    }
    if (pdfs.length) supprimerFichiers(pdfs)
    prevenir()
  }
}

/** Photos : uniquement dans le stockage (photos/<id>.jpg). */
export class TablePhotos {
  async get(id: string) {
    const blob = await lireFichier(`photos/${id}.jpg`)
    return blob ? { id, blob, createdAt: 0 } : undefined
  }
  async add(p: { id: string; blob: Blob; createdAt: number }) { await deposerFichier(`photos/${p.id}.jpg`, p.blob); prevenir(); return p.id }
  async bulkPut(ps: { id: string; blob: Blob; createdAt: number }[]) { for (const p of ps) await deposerFichier(`photos/${p.id}.jpg`, p.blob); prevenir() }
  async delete(id: string) { await this.bulkDelete([id]) }
  async bulkDelete(ids: string[]) { await supprimerFichiers(ids.map((id) => `photos/${id}.jpg`)); prevenir() }
  async count() { return (await listerFichiers('photos')).length }
  async toArray() {
    const out: { id: string; blob: Blob; createdAt: number }[] = []
    for (const nom of await listerFichiers('photos')) {
      const id = nom.replace(/\.jpg$/, '')
      const blob = await lireFichier(`photos/${nom}`)
      if (blob) out.push({ id, blob, createdAt: 0 })
    }
    return out
  }
}

// ---------- Session ----------

let canal: RealtimeChannel | undefined

/** Charge toutes les données du compte en mémoire et écoute les changements faits ailleurs. */
export async function ouvrirSession(session: Session) {
  uid = session.user.id
  cache.clear(); fichiers.clear()
  for (let debut = 0; ; debut += 1000) {
    const { data, error } = await supabase.from('donnees').select('tbl,id,data').eq('owner', uid).range(debut, debut + 999)
    if (error) throw new Error(`Lecture des données impossible : ${error.message}`)
    for (const r of data ?? []) tableCache(r.tbl).set(r.id, r.data as Ligne)
    if (!data || data.length < 1000) break
  }
  canal?.unsubscribe()
  canal = supabase.channel('donnees-' + uid)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'donnees', filter: `owner=eq.${uid}` }, (p) => {
      const r = (p.eventType === 'DELETE' ? p.old : p.new) as { tbl?: string; id?: string; data?: Ligne }
      if (!r.tbl || !r.id || file.has(`${r.tbl}\u0000${r.id}`)) return
      if (p.eventType === 'DELETE') tableCache(r.tbl).delete(r.id)
      else if (r.data) tableCache(r.tbl).set(r.id, r.data)
      prevenir()
    })
    .subscribe()
  prevenir()
}

export async function fermerSession() {
  await vider()
  canal?.unsubscribe()
  cache.clear(); fichiers.clear(); uid = ''
  await supabase.auth.signOut()
  prevenir()
}

/** Exécute la fonction ; gardé pour la compatibilité avec l'ancien code (transactions Dexie). */
export async function transaction<R>(...args: unknown[]): Promise<R> {
  const f = args[args.length - 1] as () => Promise<R>
  return f()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => { if (enAttente()) { vider(); e.preventDefault() } })
}
