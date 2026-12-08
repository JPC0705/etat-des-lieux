import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, etatLabel } from '../db'
import { Ecran, Photos } from '../components/ui'
import { calculerEcarts, construireDocument, majConstat } from '../lib/model'

/** Synthèse des écarts entrée / sortie avec « usure normale » (F20, F21). */
export default function Ecarts() {
  const { id = '' } = useParams()
  const edl = useLiveQuery(() => db.edls.get(id), [id])
  const doc = useLiveQuery(() => construireDocument(id), [id])
  if (!doc || !edl) return <Ecran titre="Écarts" retour={`/edl/${id}`}><p>Chargement…</p></Ecran>
  const ecarts = calculerEcarts(doc)
  const verrou = edl.statut === 'signe'
  return (
    <Ecran titre="Synthèse des écarts" sousTitre={`${ecarts.length} écart(s) avec l'entrée`} retour={`/edl/${id}`}
      actions={<Link className="bouton" to={`/edl/${id}/signatures`}>Relire et signer</Link>}>
      {!doc.edl.entreeDate && <p className="alerte">Pas d'état des lieux d'entrée lié : aucune comparaison possible.</p>}
      {ecarts.length === 0 && doc.edl.entreeDate && <p className="vide">Aucun écart pour l'instant.</p>}
      {ecarts.map((ec, i) => (
        <section key={i} className="carte">
          <h2>{ec.pieceNom} – {ec.ligne?.nom ?? `${ec.cle?.type} ${ec.cle?.destination}`}</h2>
          <p className="alerte">{ec.motifs.join(' · ')}</p>
          {ec.ligne && (
            <>
              <div className="avant-apres">
                <div><small>Entrée</small><strong>{ec.ligne.entree?.present === false ? 'Absent' : etatLabel(ec.ligne.entree?.etat)}</strong>
                  <p>{ec.ligne.entree?.commentaire}</p><Photos ids={ec.ligne.entree?.photoIds ?? []} lectureSeule /></div>
                <div><small>Sortie</small><strong>{ec.ligne.present === false ? 'Absent' : etatLabel(ec.ligne.etat)}</strong>
                  <p>{ec.ligne.commentaire}</p><Photos ids={ec.ligne.photoIds} lectureSeule /></div>
              </div>
              <label className="case">
                <input type="checkbox" checked={!!ec.ligne.usureNormale} disabled={verrou}
                  onChange={(e) => majConstat(id, ec.ligne!.elementId, { usureNormale: e.target.checked })} />
                Usure normale (vétusté, non imputable au locataire)
              </label>
            </>
          )}
        </section>
      ))}
    </Ecran>
  )
}
