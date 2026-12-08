import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Edl, type Personne, type TypeEdl } from '../db'
import { Champ, Choix, Ecran } from '../components/ui'
import { creerEdl, derniereEntreeSignee, supprimerEdl } from '../lib/model'
import { formatDate } from '../lib/pdf'

/** Création d'un état des lieux : type, date, parties (F2 à F4). */
export function EdlNouveau() {
  const { logementId = '' } = useParams()
  const nav = useNavigate()
  const logement = useLiveQuery(() => db.logements.get(logementId), [logementId])
  const entree = useLiveQuery(() => derniereEntreeSignee(logementId), [logementId])
  const [type, setType] = useState<TypeEdl>('entree')
  useEffect(() => { if (entree) setType('sortie') }, [entree])
  if (!logement) return <Ecran titre="Nouvel état des lieux" retour="/"><p>Chargement…</p></Ecran>
  return (
    <Ecran titre="Nouvel état des lieux" sousTitre={logement.nom || logement.adresse} retour="/"
      actions={<button onClick={async () => { const e = await creerEdl(logementId, type); nav(`/edl/${e.id}/preparation`, { replace: true }) }}>Continuer</button>}>
      <section className="carte">
        <h2>Type</h2>
        <Choix value={type} onChange={setType} options={[{ value: 'entree', label: 'Entrée' }, { value: 'sortie', label: 'Sortie' }]} />
        {type === 'sortie' && (entree
          ? <p className="info">Sera comparé à l'entrée du {formatDate(entree.date)}.</p>
          : <p className="alerte">Aucun état des lieux d'entrée signé pour ce logement : la comparaison ne sera pas possible.</p>)}
      </section>
    </Ecran>
  )
}

export function EdlPreparation() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [e, setE] = useState<Edl | null>(null)
  useEffect(() => { db.edls.get(id).then((x) => setE(x ?? null)) }, [id])
  if (!e) return <Ecran titre="Préparation" retour="/"><p>Chargement…</p></Ecran>
  const verrou = e.statut === 'signe'
  const maj = (patch: Partial<Edl>) => { if (verrou) return; const n = { ...e, ...patch }; setE(n); db.edls.put(n) }
  const pers = (k: 'proprietaire' | 'locataire' | 'mandataire', p: Partial<Personne>) =>
    maj({ [k]: { ...(e[k] ?? { nom: '', adresse: '' }), ...p } } as Partial<Edl>)

  return (
    <Ecran titre={`Préparation – ${e.type === 'entree' ? 'entrée' : 'sortie'}`} retour={`/edl/${id}`}
      actions={<button onClick={() => nav(`/edl/${id}`)}>Commencer la visite</button>}>
      <section className="carte">
        <Champ label="Date et heure" type="datetime-local" value={e.date} onChange={(v) => maj({ date: v })} />
      </section>
      <section className="carte">
        <h2>Bailleur</h2>
        <Champ label="Nom" value={e.proprietaire.nom} onChange={(v) => pers('proprietaire', { nom: v })} />
        <Champ label="Domicile" value={e.proprietaire.adresse} onChange={(v) => pers('proprietaire', { adresse: v })} />
      </section>
      <section className="carte">
        <h2>Locataire</h2>
        <Champ label="Nom" value={e.locataire.nom} onChange={(v) => pers('locataire', { nom: v })} />
        <Champ label="Téléphone ou e-mail" value={e.locataire.contact ?? ''} onChange={(v) => pers('locataire', { contact: v })} />
        {e.type === 'sortie' && (
          <Champ label="Nouvelle adresse du locataire *" value={e.nouvelleAdresseLocataire ?? ''} onChange={(v) => maj({ nouvelleAdresseLocataire: v })} multi />
        )}
      </section>
      <section className="carte">
        <h2>Mandataire (facultatif)</h2>
        <Champ label="Nom" value={e.mandataire?.nom ?? ''} onChange={(v) => pers('mandataire', { nom: v })} />
        <Champ label="Adresse" value={e.mandataire?.adresse ?? ''} onChange={(v) => pers('mandataire', { adresse: v })} />
      </section>
      {!verrou && (
        <button className="danger" onClick={async () => {
          if (confirm('Supprimer cet état des lieux en cours et ses photos ?')) { await supprimerEdl(id); nav('/', { replace: true }) }
        }}>Supprimer cet état des lieux</button>
      )}
    </Ecran>
  )
}
