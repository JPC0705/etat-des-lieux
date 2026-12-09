import JSZip from 'jszip'
import { db, TABLES_DONNEES, TABLES_PDF } from '../db'
import { lirePdf, vider } from './store'

type Donnees = Record<string, Record<string, unknown>[]>
type PhotoBrute = { id: string; blob: Blob; createdAt: number }

/** Export complet (données + photos + PDF) dans un .zip : archive personnelle, ou transfert vers un autre compte. */
export async function exporterSauvegarde(): Promise<Blob> {
  const zip = new JSZip()
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES_DONNEES) data[t] = await db.table(t).toArray()
  for (const t of TABLES_PDF) {
    for (const e of data[t] as { id: string; aPdf?: boolean }[]) {
      const pdf = e.aPdf ? await lirePdf(t, e.id) : undefined
      if (pdf) zip.file(`pdf/${e.id}.pdf`, pdf)
    }
  }
  zip.file('donnees.json', JSON.stringify({ app: 'etat-des-lieux', version: 2, exporteLe: new Date().toISOString(), data }))
  for (const p of await db.photos.toArray()) zip.file(`photos/${p.id}.jpg`, p.blob)
  return zip.generateAsync({ type: 'blob' })
}

/** Envoie des données et des photos dans le compte (les éléments de même identifiant sont remplacés). */
async function integrer(data: Donnees, photos: PhotoBrute[]) {
  for (const t of TABLES_DONNEES) if (data[t]) await db.table(t).bulkPut(data[t] as { id: string }[])
  await db.photos.bulkPut(photos)
  await vider()
  return { logements: data.logements?.length ?? 0, edls: data.edls?.length ?? 0, photos: photos.length }
}

/** Import d'une sauvegarde .zip. */
export async function importerSauvegarde(file: File) {
  const zip = await JSZip.loadAsync(file)
  const json = await zip.file('donnees.json')?.async('string')
  if (!json) throw new Error("Ce fichier n'est pas une sauvegarde de l'application.")
  const { app, data } = JSON.parse(json) as { app: string; data: Donnees }
  if (app !== 'etat-des-lieux') throw new Error("Ce fichier n'est pas une sauvegarde de l'application.")
  for (const t of TABLES_PDF) {
    for (const e of data[t] ?? []) {
      const f = zip.file(`pdf/${e.id}.pdf`)
      if (f) e.pdf = new Blob([await f.async('uint8array') as BlobPart], { type: 'application/pdf' })
    }
  }
  const photos: PhotoBrute[] = []
  for (const f of Object.values(zip.files)) {
    const m = /^photos\/(.+)\.jpg$/.exec(f.name)
    if (m) photos.push({ id: m[1], blob: new Blob([await f.async('uint8array') as BlobPart], { type: 'image/jpeg' }), createdAt: f.date.getTime() })
  }
  return integrer(data, photos)
}

// ---------- Ancienne version (données dans le navigateur) ----------

const NOM_ANCIENNE_BASE = 'etat-des-lieux'

/** Vrai si ce navigateur contient encore les données de l'ancienne version hors ligne. */
export async function ancienneBaseExiste(): Promise<boolean> {
  if (!indexedDB.databases) return false
  return (await indexedDB.databases()).some((d) => d.name === NOM_ANCIENNE_BASE)
}

function ouvrirAncienneBase(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(NOM_ANCIENNE_BASE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
}
function toutLire<T>(base: IDBDatabase, store: string): Promise<T[]> {
  return new Promise((res, rej) => {
    if (!base.objectStoreNames.contains(store)) { res([]); return }
    const r = base.transaction(store, 'readonly').objectStore(store).getAll()
    r.onsuccess = () => res(r.result as T[])
    r.onerror = () => rej(r.error)
  })
}

/** Copie dans le compte en ligne tout ce que l'ancienne version avait enregistré dans ce navigateur. */
export async function importerAncienneBase() {
  const base = await ouvrirAncienneBase()
  try {
    const data: Donnees = {}
    for (const t of TABLES_DONNEES) data[t] = await toutLire(base, t)
    const photos = await toutLire<PhotoBrute>(base, 'photos')
    return await integrer(data, photos)
  } finally { base.close() }
}
