import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { Ecran } from '../components/ui'
import SupprimerEdl from '../components/SupprimerEdl'
import { calculerEcarts, construireDocument, ligneVue } from '../lib/model'
import { formatDate } from '../lib/pdf'

/** Liste des pièces avec avancement (F11), compteurs et clés. */
export default function Visite() {
  const { id = '' } = useParams()
  const edl = useLiveQuery(() => db.edls.get(id), [id])
  const doc = useLiveQuery(() => construireDocument(id), [id])
  if (!edl || !doc) return <Ecran titre="Visite" retour="/"><p>Chargement…</p></Ecran>
  const ecarts = calculerEcarts(doc)
  const total = doc.pieces.reduce((n, p) => n + p.elements.length, 0)
  const vus = doc.pieces.reduce((n, p) => n + p.elements.filter(ligneVue).length, 0)
  const sortie = edl.type === 'sortie'
  const relevés = doc.compteurs.filter((c) => c.index).length
  const cles = doc.cles.filter((k) => k.nombre != null).length

  return (
    <Ecran titre={`Visite – ${sortie ? 'sortie' : 'entrée'}`} sousTitre={`${doc.logement.nom || doc.logement.adresse} · ${formatDate(edl.date)}`} retour="/"
      actions={<>
        {sortie && <Link className="bouton secondaire" to={`/edl/${id}/ecarts`}>Écarts ({ecarts.length})</Link>}
        <Link className="bouton" to={`/edl/${id}/signatures`}>Relire et signer</Link>
      </>}>
      <div className="progression" aria-label={`${vus} éléments vus sur ${total}`}>
        <div style={{ width: `${total ? (vus / total) * 100 : 0}%` }} />
      </div>
      <p className="info">{vus}/{total} éléments vus</p>
      <nav className="liste">
        <Link to={`/edl/${id}/preparation`} className="ligne-lien">
          <span>Préparation : date, parties{sortie ? ', nouvelle adresse' : ''}</span><small>›</small>
        </Link>
        {doc.pieces.map((p) => {
          const v = p.elements.filter(ligneVue).length
          const ec = ecarts.filter((e) => e.ligne && p.elements.includes(e.ligne)).length
          return (
            <Link key={p.id} to={`/edl/${id}/piece/${p.id}`} className={`ligne-lien ${v === p.elements.length ? 'fait' : ''}`}>
              <span>{p.nom}{ec > 0 && <span className="badge alerte-badge">{ec} écart{ec > 1 ? 's' : ''}</span>}</span>
              <small>{v}/{p.elements.length}</small>
            </Link>
          )
        })}
        <Link to={`/edl/${id}/compteurs`} className={`ligne-lien ${relevés === doc.compteurs.length ? 'fait' : ''}`}>
          <span>Compteurs</span><small>{relevés}/{doc.compteurs.length}</small>
        </Link>
        <Link to={`/edl/${id}/cles`} className={`ligne-lien ${cles === doc.cles.length ? 'fait' : ''}`}>
          <span>Clés remises</span><small>{cles}/{doc.cles.length}</small>
        </Link>
      </nav>
      {edl.statut === 'brouillon' && <SupprimerEdl edl={edl} />}
    </Ecran>
  )
}
