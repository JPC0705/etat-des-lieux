import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from '../lib/live'
import SignaturePad from 'signature_pad'
import { db } from '../db'
import { enregistrerPhoto } from '../lib/photo'
import { abonnerEnvoi, type EtatEnvoi } from '../lib/store'

export function Ecran({ titre, retour, children, actions, sousTitre }: {
  titre: string; sousTitre?: string; retour?: string; children: ReactNode; actions?: ReactNode
}) {
  const nav = useNavigate()
  const [envoi, setEnvoi] = useState<EtatEnvoi>('ok')
  useEffect(() => abonnerEnvoi(setEnvoi), [])
  return (
    <div className="ecran">
      <header className="barre">
        {retour !== undefined && (
          <button className="icone" aria-label="Retour" onClick={() => nav(retour)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
          </button>
        )}
        <div className="barre-titre">
          <h1>{titre}</h1>
          {sousTitre && <p>{sousTitre}</p>}
        </div>
        {envoi !== 'ok' && (
          <span className={`envoi ${envoi}`} role="status">{envoi === 'envoi' ? 'Enregistrement…' : 'Non enregistré, nouvel essai…'}</span>
        )}
      </header>
      <main className="contenu">{children}</main>
      {actions && <footer className="actions">{actions}</footer>}
    </div>
  )
}

export function Champ({ label, value, onChange, type = 'text', placeholder, multi }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; multi?: boolean
}) {
  return (
    <label className="champ">
      <span>{label}</span>
      {multi
        ? <textarea value={value} placeholder={placeholder} rows={3} onChange={(e) => onChange(e.target.value)} />
        : <input type={type} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
    </label>
  )
}

export function Choix<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; label?: string
}) {
  return (
    <div className="choix" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" className={value === o.value ? 'on' : ''} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Compteur({ value, onChange }: { value: number | null; onChange: (v: number) => void }) {
  const v = value ?? 0
  return (
    <div className="stepper">
      <button type="button" aria-label="Moins" onClick={() => onChange(Math.max(0, v - 1))}>−</button>
      <output>{value ?? '—'}</output>
      <button type="button" aria-label="Plus" onClick={() => onChange(v + 1)}>+</button>
    </div>
  )
}

function Vignette({ id, onSupprimer }: { id: string; onSupprimer?: () => void }) {
  const photo = useLiveQuery(() => db.photos.get(id), [id])
  const [url, setUrl] = useState<string>()
  const [grand, setGrand] = useState(false)
  useEffect(() => {
    if (!photo) return
    const u = URL.createObjectURL(photo.blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [photo])
  if (!url) return <div className="vignette" />
  return (
    <>
      <button type="button" className="vignette" onClick={() => setGrand(true)} aria-label="Agrandir la photo">
        <img src={url} alt="" />
      </button>
      {grand && (
        <div className="visionneuse" onClick={() => setGrand(false)}>
          <img src={url} alt="Photo en grand" />
          {onSupprimer && (
            <button className="danger" onClick={(e) => { e.stopPropagation(); if (confirm('Supprimer cette photo ?')) onSupprimer() }}>
              Supprimer la photo
            </button>
          )}
        </div>
      )}
    </>
  )
}

/** Photos d'un élément : appareil photo ou galerie (F14). */
export function Photos({ ids, onChange, lectureSeule }: { ids: string[]; onChange?: (ids: string[]) => void; lectureSeule?: boolean }) {
  const camera = useRef<HTMLInputElement>(null)
  const galerie = useRef<HTMLInputElement>(null)
  const [occupe, setOccupe] = useState(false)
  const ajouter = async (files: FileList | null) => {
    if (!files?.length || !onChange) return
    setOccupe(true)
    try {
      const nouveaux: string[] = []
      for (const f of Array.from(files)) nouveaux.push(await enregistrerPhoto(f))
      onChange([...ids, ...nouveaux])
    } catch (e) {
      alert('Photo non enregistrée : ' + (e as Error).message)
    } finally { setOccupe(false) }
  }
  return (
    <div className="photos">
      {ids.map((id) => (
        <Vignette key={id} id={id} onSupprimer={lectureSeule ? undefined : () => {
          onChange?.(ids.filter((x) => x !== id)); db.photos.delete(id)
        }} />
      ))}
      {!lectureSeule && (
        <>
          <button type="button" className="ajout-photo" disabled={occupe} onClick={() => camera.current?.click()}>
            {occupe ? 'Enregistrement…' : 'Prendre une photo'}
          </button>
          <button type="button" className="ajout-photo" disabled={occupe} onClick={() => galerie.current?.click()}>Galerie</button>
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { ajouter(e.target.files); e.target.value = '' }} />
          <input ref={galerie} type="file" accept="image/*" multiple hidden onChange={(e) => { ajouter(e.target.files); e.target.value = '' }} />
        </>
      )}
    </div>
  )
}

/** Zone de signature au doigt ou à la souris (F25). */
export function ZoneSignature({ onValider }: { onValider: (png: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const pad = useRef<SignaturePad>(null)
  const [vide, setVide] = useState(true)
  useEffect(() => {
    const c = ref.current!
    const ratio = Math.max(window.devicePixelRatio || 1, 1)
    c.width = c.offsetWidth * ratio
    c.height = c.offsetHeight * ratio
    c.getContext('2d')!.scale(ratio, ratio)
    const p = new SignaturePad(c, { penColor: '#0b1f4d', backgroundColor: 'rgba(255,255,255,0)' })
    p.addEventListener('endStroke', () => setVide(p.isEmpty()))
    pad.current = p
    return () => p.off()
  }, [])
  return (
    <div className="signature">
      <canvas ref={ref} aria-label="Zone de signature" />
      <div className="ligne">
        <button type="button" className="secondaire" onClick={() => { pad.current?.clear(); setVide(true) }}>Effacer</button>
        <button type="button" disabled={vide} onClick={() => pad.current && onValider(pad.current.toDataURL('image/png'))}>Valider la signature</button>
      </div>
    </div>
  )
}

/** Zone de texte enregistrée à chaque frappe, qui suit aussi les changements venus d'ailleurs (puces). */
export function TexteAuto({ valeur, onChange, placeholder, lectureSeule }: {
  valeur: string; onChange: (v: string) => void; placeholder?: string; lectureSeule?: boolean
}) {
  const [v, setV] = useState(valeur)
  const focus = useRef(false)
  useEffect(() => { if (!focus.current) setV(valeur) }, [valeur])
  return (
    <textarea rows={2} value={v} placeholder={placeholder} readOnly={lectureSeule}
      onFocus={() => { focus.current = true }} onBlur={() => { focus.current = false }}
      onChange={(e) => { setV(e.target.value); onChange(e.target.value) }} />
  )
}
