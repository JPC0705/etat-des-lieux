import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from '../lib/live'
import { db, type Bail } from '../db'
import { Ecran, ZoneSignature } from '../components/ui'
import {
  ANNEXE_EDL, SECTIONS, controlerBail, dossierComplet, enLettres, texteEquipements, genererPdfBail, nomFichierBail, rempli, verrouillerBail, visible,
  type Champ, type Champs, type Valeur,
} from '../lib/bail'
import { partagerOuTelecharger, telecharger } from '../lib/pdf'
import { lirePdf } from '../lib/store'

/** Bail meublé : fiche préremplie, contrôle, signatures, PDF avec l'état des lieux d'entrée en annexe. */
export default function BailPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const bail = useLiveQuery(() => db.baux.get(id), [id])
  const edl = useLiveQuery(async () => (bail?.edlEntreeId ? db.edls.get(bail.edlEntreeId) : undefined), [bail?.edlEntreeId])
  const [c, setC] = useState<Champs | null>(null)
  const [occupe, setOccupe] = useState('')
  const [noms, setNoms] = useState<Record<string, string>>({})
  // Sections ouvertes au premier affichage seulement : une section ne se referme pas pendant la saisie.
  const ouvertes = useRef<Set<string> | null>(null)

  useEffect(() => {
    if (!bail || c !== null) return
    // Ancien libellé de l'annexe « état des lieux » ramené au libellé actuel
    const champs = { ...bail.champs } as Champs
    if (Array.isArray(champs.annexes)) champs.annexes = champs.annexes.map((a) => (a.startsWith('État des lieux d’entrée') ? ANNEXE_EDL : a))
    setC(champs)
  }, [bail, c])
  if (bail === undefined || (bail && !c)) return <Ecran titre="Bail" retour="/"><p>Chargement…</p></Ecran>
  if (!bail || !c) return <Ecran titre="Bail" retour="/"><p>Bail introuvable.</p></Ecran>

  const supprimer = async () => {
    if (bail.statut === 'signe') {
      if (prompt('Supprimer ce bail SIGNÉ et son PDF ? C’est définitif. Tapez SUPPRIMER pour confirmer.')?.trim().toUpperCase() !== 'SUPPRIMER') return
    } else if (!confirm('Supprimer ce bail en cours ?')) return
    await db.baux.delete(id)
    nav('/', { replace: true })
  }

  if (bail.statut === 'signe') {
    return (
      <Ecran titre="Bail signé" sousTitre={String(c['logement.adresse'] ?? '')} retour="/"
        actions={<button onClick={async () => { const pdf = await dossierComplet(bail); if (pdf) partagerOuTelecharger(pdf, nomFichierBail(c)); else alert('PDF introuvable dans le stockage.') }}>
          {edl?.statut === 'signe' ? 'Bail + état des lieux (PDF)' : 'Partager ou télécharger le PDF'}
        </button>}>
        <section className="carte">
          <p>Bailleur : {String(c['bailleur.nom'])}</p>
          <p>Locataire : {String(c['locataire.nom'])}{c['locataire2.nom'] ? ` et ${String(c['locataire2.nom'])}` : ''}</p>
          <p>Prise d’effet : {new Date(String(c.dateEffet)).toLocaleDateString('fr-FR')} · Loyer {String(c.loyer)} € hors charges</p>
          <p className={edl?.statut === 'signe' ? 'info' : 'alerte'}>
            {edl?.statut === 'signe'
              ? `État des lieux d’entrée du ${new Date(edl.date).toLocaleDateString('fr-FR')} rattaché : il est joint à la fin du PDF.`
              : 'État des lieux d’entrée pas encore signé : il sera rattaché automatiquement dès sa signature.'}
          </p>
          <p className="info">Bail verrouillé. Empreinte SHA-256 :</p>
          <code className="empreinte">{bail.hash}</code>
          <button className="secondaire petit" onClick={async () => { const w = window.open('', '_blank'); const pdf = await lirePdf('baux', id); if (pdf && w) w.location.href = URL.createObjectURL(pdf) }}>Ouvrir le bail seul</button>
        </section>
        <button className="danger" onClick={supprimer}>Supprimer ce bail</button>
      </Ecran>
    )
  }

  const maj = (k: string, v: Valeur) => {
    const n = { ...c, [k]: v }
    setC(n)
    db.baux.update(id, { champs: n as Bail['champs'] })
  }
  const manques = controlerBail(c)
  if (!ouvertes.current) {
    ouvertes.current = new Set(SECTIONS.filter((s) => s.id === 'finances' ||
      s.champs.some((ch) => ch.obligatoire && visible(ch, c) && !rempli(c[ch.k]))).map((s) => s.id))
  }
  const deuxLoc = !!c['locataire2.nom']

  const signer = async (qui: 'sigBailleur' | 'sigLocataire' | 'sigLocataire2', defaut: string, png: string) => {
    const nom = (noms[qui] ?? defaut).trim()
    if (!nom) { alert('Saisissez le nom du signataire.'); return }
    const patch: Partial<Bail> = { [qui]: { nom, date: Date.now(), png } }
    await db.baux.update(id, patch)
    const dernier = deuxLoc
      ? (qui === 'sigLocataire2' && !!bail.sigLocataire) || (qui === 'sigLocataire' && !!bail.sigLocataire2)
      : qui === 'sigLocataire'
    if (!dernier) return
    setOccupe('Verrouillage et génération du PDF…')
    try { await verrouillerBail(id) } catch (e) {
      alert((e as Error).message)
      await db.baux.update(id, { [qui]: undefined })
    } finally { setOccupe('') }
  }

  const apercu = async () => {
    setOccupe('Génération de l’aperçu…')
    try {
      telecharger(await genererPdfBail({ ...bail, champs: c }, undefined, edl?.statut === 'signe' ? await lirePdf('edls', edl.id) : undefined), 'apercu-' + nomFichierBail(c))
    } finally { setOccupe('') }
  }

  const zone = (qui: 'sigBailleur' | 'sigLocataire' | 'sigLocataire2', titre: string, defaut: string) => {
    const s = bail[qui]
    return (
      <section className="carte" key={qui}>
        <h2>{titre}</h2>
        {s ? (
          <div className="signe">
            <p>« Lu et approuvé »</p>
            <img src={s.png} alt={`Signature : ${titre}`} />
            <p>{s.nom} · {new Date(s.date).toLocaleString('fr-FR')}</p>
            <button className="lien" onClick={() => db.baux.update(id, { [qui]: undefined })}>Refaire</button>
          </div>
        ) : (
          <>
            <p className="info">En signant, le signataire déclare avoir lu et approuvé le contrat (« Lu et approuvé »).</p>
            <label className="champ"><span>Nom du signataire</span>
              <input value={noms[qui] ?? defaut} onChange={(e) => setNoms({ ...noms, [qui]: e.target.value })} /></label>
            <ZoneSignature onValider={(png) => signer(qui, defaut, png)} />
          </>
        )}
      </section>
    )
  }

  return (
    <Ecran titre="Bail meublé" sousTitre={String(c['logement.adresse'] ?? '')} retour="/">
      {occupe && <div className="voile"><p>{occupe}</p></div>}
      <p className="info">Prérempli depuis la fiche et l’inventaire du logement. Chaque saisie est enregistrée.</p>
      <p className="info">
        {edl?.statut === 'signe'
          ? `État des lieux d’entrée du ${new Date(edl.date).toLocaleDateString('fr-FR')} rattaché : il sera joint à la fin du PDF.`
          : 'L’état des lieux d’entrée se fait en général après la signature du bail : il sera rattaché automatiquement dès qu’il sera signé.'}
      </p>
      {SECTIONS.map((s) => {
        const champs = s.champs.filter((ch) => visible(ch, c))
        const aFaire = champs.filter((ch) => ch.obligatoire && !rempli(c[ch.k])).length
        return (
          <details key={s.id} className="carte section-bail" open={ouvertes.current!.has(s.id)}>
            <summary>{s.titre}{aFaire > 0 && <span className="badge alerte-badge">{aFaire} à remplir</span>}</summary>
            {champs.map((ch) => (
              <div key={ch.k}>
                <ChampBail ch={ch} v={c[ch.k]} onChange={(v) => maj(ch.k, v)} c={c} />
                {ch.k === 'logement.equipements' && (
                  <button className="lien" onClick={async () => {
                    if (rempli(c[ch.k]) && !confirm('Remplacer la liste actuelle par celle de l’inventaire du logement ?')) return
                    maj(ch.k, await texteEquipements(bail.logementId))
                  }}>Reprendre depuis l’inventaire du logement</button>
                )}
              </div>
            ))}
            {s.texte && (!s.siTexte || s.siTexte(c)) && <p className="texte-legal">{s.texte}</p>}
          </details>
        )
      })}

      <section className="carte">
        <h2>Avant la signature</h2>
        {manques.length === 0
          ? <p className="info">Toutes les mentions obligatoires sont remplies.</p>
          : <ul className="coches">{manques.map((m) => <li key={m} className="ko">{m}</li>)}</ul>}
        <button className="secondaire petit" onClick={apercu}>Aperçu du PDF (provisoire)</button>
      </section>

      {manques.length === 0 && zone('sigBailleur', '1. Signature du bailleur', String(c['bailleur.nom'] ?? ''))}
      {manques.length === 0 && bail.sigBailleur && zone('sigLocataire', '2. Signature du locataire', String(c['locataire.nom'] ?? ''))}
      {manques.length === 0 && bail.sigBailleur && deuxLoc && zone('sigLocataire2', '3. Signature du second locataire', String(c['locataire2.nom'] ?? ''))}

      <button className="danger" onClick={supprimer}>Supprimer ce bail</button>
    </Ecran>
  )
}

function ChampBail({ ch, v, onChange, c }: { ch: Champ; v: Valeur; onChange: (v: Valeur) => void; c: Champs }) {
  const label = <span>{ch.label}{ch.obligatoire && ' *'}{ch.suffixe && ` (${ch.suffixe})`}</span>
  const aide = ch.aide && <small className="aide">{ch.aide}</small>
  if (ch.type === 'choix' || ch.type === 'oui-non') {
    const opts = ch.type === 'oui-non' ? ['Oui', 'Non'] : ch.options!
    const cur = ch.type === 'oui-non' ? (v === true ? 'Oui' : v === false ? 'Non' : null) : (v as string | undefined)
    return (
      <div className="champ">{label}
        <div className="choix" role="group" aria-label={ch.label}>
          {opts.map((o) => (
            <button key={o} type="button" className={cur === o ? 'on' : ''} aria-pressed={cur === o}
              onClick={() => onChange(ch.type === 'oui-non' ? o === 'Oui' : o)}>{o}</button>
          ))}
        </div>{aide}
      </div>
    )
  }
  if (ch.type === 'cases') {
    const liste = Array.isArray(v) ? v : []
    return (
      <fieldset className="champ cases"><legend>{ch.label}</legend>
        {ch.options!.map((o) => (
          <label key={o} className="case">
            <input type="checkbox" checked={liste.includes(o)}
              onChange={(e) => onChange(e.target.checked ? [...liste, o] : liste.filter((x) => x !== o))} />
            {o}
          </label>
        ))}
      </fieldset>
    )
  }
  const val = v === undefined ? '' : String(v)
  const conv = (s: string) => (ch.type === 'number' ? (s === '' ? undefined : Number(s)) : s || undefined)
  return (
    <label className="champ">{label}
      {ch.type === 'textarea'
        ? <textarea rows={ch.k === 'logement.equipements' ? 10 : 3} value={val} onChange={(e) => onChange(conv(e.target.value))} />
        : <input type={ch.type === 'number' ? 'number' : ch.type === 'date' ? 'date' : ch.type === 'email' ? 'email' : 'text'}
            inputMode={ch.type === 'number' ? 'decimal' : undefined} value={val} onChange={(e) => onChange(conv(e.target.value))} />}
      {aide}
      {ch.k === 'depot' && rempli(v) && <small className="aide">Soit : {enLettres(Number(v))}{Number(c.loyer) ? ` (${(Number(v) / Number(c.loyer)).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} mois de loyer)` : ''}</small>}
    </label>
  )
}
