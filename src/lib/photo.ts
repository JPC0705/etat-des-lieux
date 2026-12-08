import { db, uid } from '../db'

const MAX = 1600
const QUALITE = 0.7

/** Réduit la photo à 1600 px de côté, JPEG 0,7, et l'enregistre dans la base. */
export async function enregistrerPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const ratio = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * ratio)
  const h = Math.round(bitmap.height * ratio)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  // Horodatage incrusté en bas à droite
  const texte = new Date().toLocaleString('fr-FR')
  const taille = Math.max(14, Math.round(w / 45))
  ctx.font = `${taille}px sans-serif`
  const tw = ctx.measureText(texte).width
  ctx.fillStyle = 'rgba(0,0,0,0.55)'
  ctx.fillRect(w - tw - taille, h - taille * 1.8, tw + taille, taille * 1.8)
  ctx.fillStyle = '#fff'
  ctx.fillText(texte, w - tw - taille / 2, h - taille * 0.55)
  const blob = await new Promise<Blob>((res, rej) =>
    canvas.toBlob((b) => (b ? res(b) : rej(new Error('Échec de la compression'))), 'image/jpeg', QUALITE),
  )
  const id = uid()
  await db.photos.add({ id, blob, createdAt: Date.now() })
  return id
}
