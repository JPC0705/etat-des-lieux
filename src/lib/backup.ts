import JSZip from 'jszip'
import { db, TABLES_DONNEES, TABLES_PDF } from '../db'

/** Export complet (données + photos + PDF) dans un .zip : seul moyen de passer d'un appareil à l'autre en V0. */
export async function exporterSauvegarde(): Promise<Blob> {
  const zip = new JSZip()
  const data: Record<string, unknown[]> = {}
  for (const t of TABLES_DONNEES) data[t] = await db.table(t).toArray()
  // Les PDF sont des Blob : on les sort en fichiers
  for (const t of TABLES_PDF) {
    data[t] = (data[t] as { id: string; pdf?: Blob }[]).map(({ pdf, ...e }) => {
      if (pdf) zip.file(`pdf/${e.id}.pdf`, pdf)
      return e
    })
  }
  zip.file('donnees.json', JSON.stringify({ app: 'etat-des-lieux', version: 1, exporteLe: new Date().toISOString(), data }))
  for (const p of await db.photos.toArray()) zip.file(`photos/${p.id}.jpg`, p.blob, { date: new Date(p.createdAt) })
  return zip.generateAsync({ type: 'blob' })
}

/** Import : fusionne avec les données existantes (les éléments de même identifiant sont remplacés). */
export async function importerSauvegarde(file: File): Promise<{ logements: number; edls: number; photos: number }> {
  const zip = await JSZip.loadAsync(file)
  const json = await zip.file('donnees.json')?.async('string')
  if (!json) throw new Error("Ce fichier n'est pas une sauvegarde de l'application.")
  const { app, data } = JSON.parse(json) as { app: string; data: Record<string, Record<string, unknown>[]> }
  if (app !== 'etat-des-lieux') throw new Error("Ce fichier n'est pas une sauvegarde de l'application.")
  for (const t of TABLES_PDF) {
    for (const e of data[t] ?? []) {
      const f = zip.file(`pdf/${e.id}.pdf`)
      if (f) e.pdf = new Blob([await f.async('uint8array') as BlobPart], { type: 'application/pdf' })
    }
  }
  const photos: { id: string; blob: Blob; createdAt: number }[] = []
  for (const f of Object.values(zip.files)) {
    const m = /^photos\/(.+)\.jpg$/.exec(f.name)
    if (m) photos.push({ id: m[1], blob: new Blob([await f.async('uint8array') as BlobPart], { type: 'image/jpeg' }), createdAt: f.date.getTime() })
  }
  await db.transaction('rw', [...TABLES_DONNEES.map((t) => db.table(t)), db.photos], async () => {
    for (const t of TABLES_DONNEES) if (data[t]) await db.table(t).bulkPut(data[t])
    await db.photos.bulkPut(photos)
  })
  return { logements: data.logements?.length ?? 0, edls: data.edls?.length ?? 0, photos: photos.length }
}
