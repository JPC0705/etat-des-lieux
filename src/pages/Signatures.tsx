import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, etatLabel, type Edl } from '../db'
import { Ecran, TexteAuto, ZoneSignature } from '../components/ui'
import { construireDocument, controlerMentions, verrouiller } from '../lib/model'
import { formatDate, genererPdf, nomFichierPdf, telecharger } from '../lib/pdf'

/** Relecture, réserves, signatures et verrouillage (F23 à F26). */
export default function Signatures() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const edl = useLiveQuery(() => db.edls.get(id), [id])
  const doc = useLiveQuery(() => construireDocument(id), [id])
  const [nomProprio, setNomProprio] = useState<string>()
  const [nomLoc, setNomLoc] = useState<string>()
  const [occupe, setOccupe] = useState('')
  if (!edl || !doc) return <Ecran titre="Signatures" retour={`/edl/${id}`}><p>Chargement…</p></Ecran>
  if (edl.statut === 'signe') { nav(`/edl/${id}/document`, { replace: true }); return null }

  const controles = controlerMentions(doc)
  const pret = controles.every((c) => c.ok)
  const maj = (p: Partial<Edl>) => db.edls.update(id, p)

  const signer = async (qui: 'proprietaire' | 'locataire', png: string) => {
    const nom = (qui === 'proprietaire' ? nomProprio ?? edl.proprietaire.nom : nomLoc ?? edl.locataire.nom).trim()
    if (!nom) { alert('Saisissez le nom du signataire.'); return }
    const sig = { nom, date: Date.now(), png }
    if (qui === 'proprietaire') { await maj({ sigProprietaire: sig }); return }
    await maj({ sigLocataire: sig })
    setOccupe('Verrouillage et génération du PDF…')
    try {
      await verrouiller(id, genererPdf)
      nav(`/edl/${id}/document`, { replace: true })
    } catch (e) {
      alert('Erreur pendant le verrouillage : ' + (e as Error).message)
      await maj({ sigLocataire: undefined })
    } finally { setOccupe('') }
  }

  const apercu = async () => {
    setOccupe('Génération de l’aperçu…')
    try { telecharger(await genererPdf(doc), 'apercu-' + nomFichierPdf(doc)) } finally { setOccupe('') }
  }

  return (
    <Ecran titre="Relecture et signatures" sousTitre={formatDate(edl.date)} retour={`/edl/${id}`}>
      {occupe && <div className="voile"><p>{occupe}</p></div>}
      <section className="carte">
        <h2>Contrôle des mentions obligatoires</h2>
        <ul className="coches">
          {controles.map((c, i) => <li key={i} className={c.ok ? 'ok' : 'ko'}>{c.label}</li>)}
        </ul>
        {!pret && <p className="alerte">Complétez les points en rouge avant de pouvoir signer.</p>}
        <button className="secondaire petit" onClick={apercu}>Aperçu du PDF (provisoire)</button>
      </section>

      <section className="carte">
        <h2>Récapitulatif</h2>
        <p>{doc.logement.adresse} · Bailleur : {doc.proprietaire.nom} · Locataire : {doc.locataire.nom}</p>
        {doc.pieces.map((p) => (
          <details key={p.id}>
            <summary>{p.nom}</summary>
            <ul className="recap">
              {p.elements.map((e) => (
                <li key={e.elementId}>
                  <strong>{e.nom}</strong> : {e.present === false ? 'absent' : etatLabel(e.etat)}
                  {e.quantite != null && e.quantiteAttendue !== 1 && ` (×${e.quantite})`}
                  {e.commentaire && ` – ${e.commentaire}`}
                </li>
              ))}
            </ul>
          </details>
        ))}
        <details>
          <summary>Compteurs et clés</summary>
          <ul className="recap">
            {doc.compteurs.map((c) => <li key={c.id}>{c.type} : {c.index || '—'}</li>)}
            {doc.cles.map((k) => <li key={k.id}>{k.type} {k.destination} : {k.nombre ?? '—'}</li>)}
          </ul>
        </details>
      </section>

      <section className="carte">
        <h2>Réserves</h2>
        <label className="champ"><span>Réserves du bailleur</span>
          <TexteAuto valeur={edl.reservesProprietaire} onChange={(v) => maj({ reservesProprietaire: v })} /></label>
        <label className="champ"><span>Réserves du locataire</span>
          <TexteAuto valeur={edl.reservesLocataire} onChange={(v) => maj({ reservesLocataire: v })} /></label>
      </section>

      {pret && (
        <section className="carte">
          <h2>1. Signature du bailleur</h2>
          {edl.sigProprietaire ? (
            <div className="signe">
              <img src={edl.sigProprietaire.png} alt="Signature du bailleur" />
              <p>{edl.sigProprietaire.nom} · {new Date(edl.sigProprietaire.date).toLocaleString('fr-FR')}</p>
              <button className="lien" onClick={() => maj({ sigProprietaire: undefined })}>Refaire</button>
            </div>
          ) : (
            <>
              <label className="champ"><span>Nom du signataire</span>
                <input value={nomProprio ?? edl.proprietaire.nom} onChange={(e) => setNomProprio(e.target.value)} /></label>
              <ZoneSignature onValider={(png) => signer('proprietaire', png)} />
            </>
          )}
        </section>
      )}

      {pret && edl.sigProprietaire && (
        <section className="carte">
          <h2>2. Signature du locataire</h2>
          <p className="info">Après cette signature, le document est verrouillé : plus aucune modification possible.</p>
          <label className="champ"><span>Nom du signataire</span>
            <input value={nomLoc ?? edl.locataire.nom} onChange={(e) => setNomLoc(e.target.value)} /></label>
          <ZoneSignature onValider={(png) => signer('locataire', png)} />
        </section>
      )}
      {!pret && <Link className="bouton secondaire" to={`/edl/${id}`}>Retour à la visite</Link>}
    </Ecran>
  )
}
