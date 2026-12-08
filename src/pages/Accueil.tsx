import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../db'
import { Ecran } from '../components/ui'
import { formatDate } from '../lib/pdf'

export default function Accueil() {
  const logements = useLiveQuery(() => db.logements.orderBy('createdAt').toArray(), [])
  const edls = useLiveQuery(() => db.edls.toArray(), [])
  const baux = useLiveQuery(() => db.baux.toArray(), [])
  return (
    <Ecran titre="État des lieux" sousTitre="Mes logements"
      actions={<>
        <Link className="bouton secondaire" to="/sauvegarde">Sauvegarde</Link>
        <Link className="bouton" to="/logement/nouveau">Nouveau logement</Link>
      </>}>
      {logements?.length === 0 && (
        <div className="vide">
          <p>Aucun logement pour l'instant.</p>
          <p>Commencez par créer la fiche de votre appartement : l'inventaire de départ est rempli automatiquement.</p>
        </div>
      )}
      {logements?.map((l) => {
        const siens = (edls ?? []).filter((e) => e.logementId === l.id).sort((a, b) => b.date.localeCompare(a.date))
        const enCours = siens.filter((e) => e.statut === 'brouillon')
        const signes = siens.filter((e) => e.statut === 'signe')
        return (
          <section key={l.id} className="carte">
            <Link to={`/logement/${l.id}`} className="carte-titre">
              <h2>{l.nom || l.adresse || 'Logement sans nom'}</h2>
              <p>{l.adresse} · {l.typeLocation === 'meuble' ? 'Meublé' : 'Non meublé'}{l.locataire.nom ? ` · ${l.locataire.nom}` : ''}</p>
            </Link>
            {enCours.map((e) => (
              <Link key={e.id} to={`/edl/${e.id}`} className="ligne-lien en-cours">
                <span>En cours : {e.type === 'entree' ? 'entrée' : 'sortie'}</span>
                <small>{formatDate(e.date)}</small>
              </Link>
            ))}
            {signes.map((e) => (
              <Link key={e.id} to={`/edl/${e.id}/document`} className="ligne-lien">
                <span>{e.type === 'entree' ? 'Entrée' : 'Sortie'} signée{e.locataire.nom ? ` · ${e.locataire.nom}` : ''}</span>
                <small>{formatDate(e.date)}</small>
              </Link>
            ))}
            {(baux ?? []).filter((b) => b.logementId === l.id).map((b) => (
              <Link key={b.id} to={`/bail/${b.id}`} className={`ligne-lien ${b.statut === 'brouillon' ? 'en-cours' : ''}`}>
                <span>Bail {b.statut === 'signe' ? 'signé' : 'en cours'}{b.champs['locataire.nom'] ? ` · ${String(b.champs['locataire.nom'])}` : ''}</span>
                <small>{b.champs.dateEffet ? new Date(String(b.champs.dateEffet)).toLocaleDateString('fr-FR') : ''}</small>
              </Link>
            ))}
            {signes.filter((e) => e.type === 'entree' && !(baux ?? []).some((b) => b.edlEntreeId === e.id)).slice(0, 1).map((e) => (
              <Link key={'bail-' + e.id} to={`/edl/${e.id}/document`} className="ligne-lien">
                <span>Créer le bail de {e.locataire.nom || 'ce locataire'}</span><small>›</small>
              </Link>
            ))}
            <div className="ligne">
              <Link className="bouton secondaire petit" to={`/logement/${l.id}/inventaire`}>Inventaire</Link>
              <Link className="bouton petit" to={`/edl/nouveau/${l.id}`}>Nouvel état des lieux</Link>
            </div>
          </section>
        )
      })}
      <p className="version">Version {__APP_VERSION__}</p>
    </Ecran>
  )
}
