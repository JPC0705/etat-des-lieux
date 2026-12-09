import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from 'pdf-lib'
import { db, etatLabel } from '../db'
import type { DocEdl, LigneElement } from './model'
import { calculerEcarts } from './model'

const A4: [number, number] = [595.28, 841.89]
const M = 40 // marge
const GRIS = rgb(0.45, 0.45, 0.45)
const NOIR = rgb(0, 0, 0)
const FOND = rgb(0.93, 0.94, 0.96)

export function formatDate(iso?: string) {
  if (!iso) return '—'
  const d = new Date(iso)
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) +
    ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

/** Génère le PDF officiel (F28 à F30). Généré dans le navigateur. */
export async function genererPdf(doc: DocEdl, hash?: string): Promise<Blob> {
  const pdf = await PDFDocument.create()
  pdf.setTitle(`État des lieux ${doc.edl.type === 'entree' ? "d'entrée" : 'de sortie'} – ${doc.logement.adresse}`)
  pdf.setLanguage('fr-FR')
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const jeu = new Set(font.getCharacterSet())
  const t = (s: string) =>
    [...(s ?? '').replace(/[−–—]/g, '-').replace(/[  ]/g, ' ')].filter((ch) => ch === '\n' || jeu.has(ch.codePointAt(0)!)).join('')

  const sortie = doc.edl.type === 'sortie'
  let page: PDFPage = pdf.addPage(A4)
  let y = A4[1] - M

  const nouvellePage = () => { page = pdf.addPage(A4); y = A4[1] - M }
  const place = (h: number) => { if (y - h < M + 20) nouvellePage() }

  const couper = (texte: string, f: PDFFont, taille: number, largeur: number): string[] => {
    const lignes: string[] = []
    for (const para of t(texte).split('\n')) {
      let cur = ''
      for (const mot of para.split(' ')) {
        const essai = cur ? cur + ' ' + mot : mot
        if (f.widthOfTextAtSize(essai, taille) <= largeur) cur = essai
        else {
          if (cur) lignes.push(cur)
          cur = mot
          while (f.widthOfTextAtSize(cur, taille) > largeur && cur.length > 1) {
            let i = cur.length
            while (i > 1 && f.widthOfTextAtSize(cur.slice(0, i), taille) > largeur) i--
            lignes.push(cur.slice(0, i)); cur = cur.slice(i)
          }
        }
      }
      lignes.push(cur)
    }
    return lignes
  }

  const texte = (s: string, opts: { taille?: number; gras?: boolean; couleur?: ReturnType<typeof rgb>; x?: number; largeur?: number } = {}) => {
    const taille = opts.taille ?? 10
    const f = opts.gras ? bold : font
    const x = opts.x ?? M
    const lignes = couper(s, f, taille, opts.largeur ?? A4[0] - x - M)
    for (const l of lignes) {
      place(taille + 3)
      page.drawText(l, { x, y: y - taille, size: taille, font: f, color: opts.couleur ?? NOIR })
      y -= taille + 3
    }
  }
  const titre = (s: string) => { place(40); y -= 10; texte(s, { taille: 13, gras: true }); y -= 4 }

  // Photos : numérotation pour l'annexe
  const numeros = new Map<string, number>()
  const legendes: { id: string; legende: string }[] = []
  const numPhoto = (id: string, legende: string) => {
    if (!numeros.has(id)) { numeros.set(id, numeros.size + 1); legendes.push({ id, legende }) }
    return numeros.get(id)!
  }
  const images = new Map<string, PDFImage>()
  const image = async (id: string) => {
    if (images.has(id)) return images.get(id)!
    const p = await db.photos.get(id)
    if (!p) return undefined
    const bytes = new Uint8Array(await p.blob.arrayBuffer())
    const img = p.blob.type === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes)
    images.set(id, img)
    return img
  }

  // ---- En-tête et mentions obligatoires ----
  texte(`ÉTAT DES LIEUX ${sortie ? 'DE SORTIE' : "D'ENTRÉE"}`, { taille: 18, gras: true })
  texte(`Location ${doc.logement.typeLocation === 'meuble' ? 'meublée' : 'non meublée'} – établi le ${formatDate(doc.edl.date)}`, { couleur: GRIS })
  if (sortie) texte(`État des lieux d'entrée du ${formatDate(doc.edl.entreeDate)}`, { couleur: GRIS })
  y -= 6

  titre('Logement')
  texte(`${doc.logement.adresse}${doc.logement.etage ? `, étage ${doc.logement.etage}` : ''}${doc.logement.porte ? `, porte ${doc.logement.porte}` : ''}`)
  if (doc.logement.surface) texte(`Surface : ${doc.logement.surface} m²`)
  if (doc.logement.annexes) texte(`Annexes : ${doc.logement.annexes}`)

  titre('Parties')
  texte(`Bailleur : ${doc.proprietaire.nom}, domicilié ${doc.proprietaire.adresse}`)
  texte(`Locataire : ${doc.locataire.nom}${doc.locataire.contact ? ` (${doc.locataire.contact})` : ''}`)
  if (sortie) texte(`Nouvelle adresse du locataire : ${doc.edl.nouvelleAdresseLocataire || '—'}`)
  if (doc.mandataire?.nom) texte(`Mandataire : ${doc.mandataire.nom}, ${doc.mandataire.adresse}`)

  // ---- Tableaux par pièce ----
  const largeur = A4[0] - 2 * M
  const cols = sortie
    ? [{ t: 'Élément', w: 0.2 }, { t: 'Qté', w: 0.06 }, { t: 'État entrée', w: 0.15 }, { t: 'État sortie', w: 0.12 }, { t: 'Observations', w: 0.29 }, { t: 'Photos', w: 0.18 }]
    : [{ t: 'Élément', w: 0.24 }, { t: 'Qté', w: 0.07 }, { t: 'État', w: 0.12 }, { t: 'Observations', w: 0.37 }, { t: 'Photos', w: 0.2 }]
  const TAILLE = 8.5
  const VIGN = 28

  const entete = () => {
    place(18)
    page.drawRectangle({ x: M, y: y - 14, width: largeur, height: 14, color: FOND })
    let x = M
    for (const c of cols) { page.drawText(t(c.t), { x: x + 3, y: y - 10, size: TAILLE, font: bold }); x += c.w * largeur }
    y -= 14
  }

  const etatTxt = (present: boolean | null, etat: LigneElement['etat']) =>
    present === false ? 'Absent' : present === null ? '—' : etatLabel(etat)

  for (const p of doc.pieces) {
    titre(p.nom)
    entete()
    for (const e of p.elements) {
      const obs = [e.commentaire, sortie && e.usureNormale ? '(usure normale)' : ''].filter(Boolean).join(' ')
      const cells: string[] = sortie
        ? [e.nom, `${e.quantite ?? '—'}/${e.quantiteAttendue}`, e.entree ? `${etatTxt(e.entree.present, e.entree.etat)}${e.entree.commentaire ? ' – ' + e.entree.commentaire : ''}` : '—', etatTxt(e.present, e.etat), obs]
        : [e.nom, `${e.quantite ?? '—'}/${e.quantiteAttendue}`, etatTxt(e.present, e.etat), obs]
      const wrap = cells.map((c, i) => couper(c, i === 0 ? bold : font, TAILLE, cols[i].w * largeur - 6))
      const nums = e.photoIds.map((id) => numPhoto(id, `${p.nom} – ${e.nom}`))
      const parLigne = Math.max(1, Math.floor((cols[cols.length - 1].w * largeur - 4) / (VIGN + 3)))
      const hPhotos = e.photoIds.length ? Math.ceil(e.photoIds.length / parLigne) * (VIGN + 12) : 0
      const h = Math.max(...wrap.map((w) => w.length * (TAILLE + 2)), hPhotos) + 6
      if (y - h < M + 20) { nouvellePage(); entete() }
      let x = M
      wrap.forEach((lignes, i) => {
        lignes.forEach((l, j) => page.drawText(l, { x: x + 3, y: y - 3 - (j + 1) * (TAILLE + 2) + 2, size: TAILLE, font: i === 0 ? bold : font }))
        x += cols[i].w * largeur
      })
      for (let i = 0; i < e.photoIds.length; i++) {
        const img = await image(e.photoIds[i])
        if (!img) continue
        const s = Math.min(VIGN / img.width, VIGN / img.height)
        const px = x + 3 + (i % parLigne) * (VIGN + 3)
        const py = y - 3 - Math.floor(i / parLigne) * (VIGN + 12) - img.height * s
        page.drawImage(img, { x: px, y: py, width: img.width * s, height: img.height * s })
        page.drawText(`P${nums[i]}`, { x: px, y: py - 8, size: 6.5, font, color: GRIS })
      }
      y -= h
      page.drawLine({ start: { x: M, y }, end: { x: M + largeur, y }, thickness: 0.4, color: rgb(0.8, 0.8, 0.8) })
    }
  }

  // ---- Compteurs ----
  titre('Relevés des compteurs')
  for (const c of doc.compteurs) {
    const nums = c.photoIds.map((id) => `P${numPhoto(id, `Compteur ${c.type}`)}`)
    texte(`${c.type}${c.numero ? ` (n° ${c.numero})` : ''} : ${c.index || 'non relevé'}${sortie && c.entreeIndex ? `  (entrée : ${c.entreeIndex})` : ''}${nums.length ? '  – ' + nums.join(', ') : ''}`)
  }

  // ---- Clés ----
  titre('Clés et moyens d’accès remis')
  for (const k of doc.cles) {
    texte(`${k.type} – ${k.destination} : ${k.nombre ?? '—'}${sortie && k.entreeNombre != null ? ` (remis à l'entrée : ${k.entreeNombre})` : ''}`)
  }

  // ---- Écarts (sortie) ----
  if (sortie) {
    const ecarts = calculerEcarts(doc)
    titre('Évolutions constatées depuis l’entrée')
    if (!ecarts.length) texte('Aucun écart constaté.')
    for (const ec of ecarts) {
      const nom = ec.ligne?.nom ?? `${ec.cle?.type} ${ec.cle?.destination}`
      texte(`${ec.pieceNom} – ${nom} : ${ec.motifs.join(', ')}${ec.ligne?.usureNormale ? ' – usure normale (vétusté)' : ''}`)
    }
  }

  // ---- Réserves et signatures ----
  titre('Réserves')
  texte(`Bailleur : ${doc.reservesProprietaire || 'aucune'}`)
  texte(`Locataire : ${doc.reservesLocataire || 'aucune'}`)

  titre('Signatures')
  place(110)
  const sigs = [
    { label: 'Le bailleur', s: doc.sigProprietaire },
    { label: 'Le locataire', s: doc.sigLocataire },
  ]
  const top = y
  for (let i = 0; i < 2; i++) {
    const { label, s } = sigs[i]
    const x = M + i * (largeur / 2)
    page.drawText(t(label), { x, y: top - 10, size: 10, font: bold })
    if (s) {
      page.drawText(t(`${s.nom} – ${new Date(s.date).toLocaleString('fr-FR')}`), { x, y: top - 24, size: 8.5, font })
      const png = await pdf.embedPng(s.png)
      const sc = Math.min(200 / png.width, 70 / png.height)
      page.drawImage(png, { x, y: top - 30 - png.height * sc, width: png.width * sc, height: png.height * sc })
    }
  }
  y = top - 110

  // ---- Annexe photos ----
  if (legendes.length) {
    nouvellePage()
    texte('ANNEXE PHOTOGRAPHIQUE', { taille: 14, gras: true })
    y -= 6
    const W = (largeur - 12) / 2
    const H = 250
    let col = 0
    for (const { id, legende } of legendes) {
      const img = await image(id)
      if (!img) continue
      if (col === 0 && y - H - 16 < M + 20) nouvellePage()
      const s = Math.min(W / img.width, H / img.height)
      const x = M + col * (W + 12)
      page.drawImage(img, { x, y: y - img.height * s, width: img.width * s, height: img.height * s })
      page.drawText(t(`P${numeros.get(id)} – ${legende}`).slice(0, 70), { x, y: y - img.height * s - 11, size: 8, font })
      if (col === 1) { y -= H + 22; col = 0 } else col = 1
    }
  }

  // ---- Pied de page : pagination et empreinte ----
  const pages = pdf.getPages()
  pages.forEach((pg, i) => {
    pg.drawText(`Page ${i + 1}/${pages.length}`, { x: A4[0] - M - 50, y: 20, size: 7.5, font, color: GRIS })
    pg.drawText(t(hash ? `Empreinte SHA-256 : ${hash}` : 'Document provisoire – non signé'), { x: M, y: 20, size: 6.5, font, color: GRIS })
  })

  const bytes = await pdf.save()
  return new Blob([bytes as BlobPart], { type: 'application/pdf' })
}

export function nomFichierPdf(doc: DocEdl) {
  const d = doc.edl.date.slice(0, 10)
  const nom = (doc.logement.nom || doc.logement.adresse).replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)
  return `EDL-${doc.edl.type}-${nom}-${d}.pdf`
}

/** Partage (téléphone) ou téléchargement (ordinateur) du PDF (F31). */
export async function partagerOuTelecharger(blob: Blob, nom: string) {
  const file = new File([blob], nom, { type: 'application/pdf' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: nom }); return } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  telecharger(blob, nom)
}

export function telecharger(blob: Blob, nom: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = nom
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
