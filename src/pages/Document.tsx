import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from '../lib/live'
import { db } from '../db'
import { Ecran } from '../components/ui'
import SupprimerEdl from '../components/SupprimerEdl'
import Recapitulatif from '../components/Recapitulatif'
import { formatDate, nomFichierPdf, partagerOuTelecharger } from '../lib/pdf'
import type { DocEdl } from '../lib/model'
import { creerBail } from '../lib/bail'
import { lirePdf } from '../lib/store'

/** PDF officiel d'un état des lieux signé : partage et téléchargement (F31, F32). */
export default function Document() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const edl = useLiveQuery(() => db.edls.get(id), [id])
  const bail = useLiveQuery(() => db.baux.where('edlEntreeId').equals(id).first(), [id])
  if (!edl) return <Ecran titre="Document" retour="/"><p>Chargement…</p></Ecran>
  if (edl.statut !== 'signe' || !edl.snapshot) return <Ecran titre="Document" retour={`/edl/${id}`}><p>Cet état des lieux n'est pas encore signé.</p></Ecran>
  const doc = JSON.parse(edl.snapshot) as DocEdl
  const nom = nomFichierPdf(doc)
  return (
    <Ecran titre={`État des lieux ${edl.type === 'entree' ? "d'entrée" : 'de sortie'}`} sousTitre={`Signé · ${formatDate(edl.date)}`} retour="/"
      actions={<button onClick={async () => { const pdf = await lirePdf('edls', id); if (pdf) partagerOuTelecharger(pdf, nom); else alert('PDF introuvable dans le stockage.') }}>Partager ou télécharger le PDF</button>}>
      <section className="carte">
        <h2>{doc.logement.adresse}</h2>
        <p>Bailleur : {doc.proprietaire.nom}</p>
        <p>Locataire : {doc.locataire.nom}</p>
        <p className="info">Document verrouillé. Empreinte SHA-256 :</p>
        <code className="empreinte">{edl.hash}</code>
        <button className="secondaire petit" onClick={async () => { const w = window.open('', '_blank'); const pdf = await lirePdf('edls', id); if (pdf && w) w.location.href = URL.createObjectURL(pdf) }}>Ouvrir le PDF</button>
      </section>
      <Recapitulatif doc={doc} avecReserves />
      {edl.type === 'entree' && (
        <section className="carte">
          <h2>Bail</h2>
          {bail
            ? <p>{bail.statut === 'signe' ? 'Bail signé, avec cet état des lieux rattaché.' : 'Bail en cours de préparation, cet état des lieux y est rattaché.'}</p>
            : <p>Créez le bail meublé de ce locataire : il est prérempli avec ce logement et cet état des lieux, qui y sera annexé.</p>}
          <button className={bail ? 'secondaire' : ''} onClick={async () => {
            try { nav(`/bail/${bail ? bail.id : (await creerBail(edl.logementId, id)).id}`) } catch (e) { alert('Création du bail impossible : ' + (e as Error).message) }
          }}>
            {bail ? 'Ouvrir le bail' : 'Créer le bail'}
          </button>
        </section>
      )}
      <SupprimerEdl edl={edl} />
    </Ecran>
  )
}
