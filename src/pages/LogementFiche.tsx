import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db, type Logement, type Personne } from '../db'
import { Champ, Choix, Ecran } from '../components/ui'
import { creerLogement, logementVide, supprimerLogement } from '../lib/model'

/** Fiche logement et parties (F1, F2). */
export default function LogementFiche() {
  const { id } = useParams()
  const nouveau = !id
  const nav = useNavigate()
  const [l, setL] = useState<Logement | null>(nouveau ? logementVide() : null)

  useEffect(() => { if (id) db.logements.get(id).then((x) => setL(x ?? null)) }, [id])
  if (!l) return <Ecran titre="Logement" retour="/"><p>Chargement…</p></Ecran>

  const maj = (patch: Partial<Logement>) => {
    const n = { ...l, ...patch }
    setL(n)
    if (!nouveau) db.logements.put(n) // sauvegarde automatique
  }
  const personne = (cle: 'proprietaire' | 'locataire' | 'mandataire', patch: Partial<Personne>) =>
    maj({ [cle]: { ...(l[cle] ?? { nom: '', adresse: '' }), ...patch } } as Partial<Logement>)

  const creer = async () => {
    if (!l.adresse.trim()) { alert("L'adresse est obligatoire."); return }
    await creerLogement(l)
    nav(`/logement/${l.id}/inventaire`, { replace: true })
  }

  return (
    <Ecran titre={nouveau ? 'Nouveau logement' : 'Fiche du logement'} retour="/"
      actions={nouveau
        ? <button onClick={creer}>Créer et préparer l'inventaire</button>
        : <button className="secondaire" onClick={() => nav(`/logement/${l.id}/inventaire`)}>Inventaire de référence</button>}>
      <section className="carte">
        <h2>Logement</h2>
        <Champ label="Nom court (pour vous)" value={l.nom} onChange={(v) => maj({ nom: v })} placeholder="Ex. Studio rue Victor-Hugo" />
        <Champ label="Adresse *" value={l.adresse} onChange={(v) => maj({ adresse: v })} />
        <div className="grille3">
          <Champ label="Étage" value={l.etage} onChange={(v) => maj({ etage: v })} />
          <Champ label="Porte" value={l.porte} onChange={(v) => maj({ porte: v })} />
          <Champ label="Surface (m²)" value={l.surface} onChange={(v) => maj({ surface: v })} type="number" />
        </div>
        <div className="champ">
          <span>Type de location *</span>
          {nouveau
            ? <Choix value={l.typeLocation} onChange={(v) => maj({ typeLocation: v })}
                options={[{ value: 'meuble', label: 'Meublé' }, { value: 'non_meuble', label: 'Non meublé (bientôt)' }]} />
            : <p>{l.typeLocation === 'meuble' ? 'Meublé' : 'Non meublé'}</p>}
          {l.typeLocation === 'non_meuble' && <p className="alerte">La V0 traite les meublés. Le non meublé fonctionne, mais sans contrôle dédié.</p>}
        </div>
        <Champ label="Annexes (cave, parking, box)" value={l.annexes} onChange={(v) => maj({ annexes: v })} />
      </section>

      <section className="carte">
        <h2>Bailleur</h2>
        <Champ label="Nom" value={l.proprietaire.nom} onChange={(v) => personne('proprietaire', { nom: v })} />
        <Champ label="Domicile" value={l.proprietaire.adresse} onChange={(v) => personne('proprietaire', { adresse: v })} />
      </section>

      <section className="carte">
        <h2>Locataire</h2>
        <Champ label="Nom" value={l.locataire.nom} onChange={(v) => personne('locataire', { nom: v })} />
        <Champ label="Téléphone ou e-mail" value={l.locataire.contact ?? ''} onChange={(v) => personne('locataire', { contact: v })} />
      </section>

      <section className="carte">
        <h2>Mandataire (facultatif)</h2>
        <Champ label="Nom" value={l.mandataire?.nom ?? ''} onChange={(v) => personne('mandataire', { nom: v })} />
        <Champ label="Adresse" value={l.mandataire?.adresse ?? ''} onChange={(v) => personne('mandataire', { adresse: v })} />
      </section>

      {!nouveau && (
        <button className="danger" onClick={async () => {
          if (confirm('Supprimer ce logement, son inventaire et tous ses états des lieux ? Pensez à faire une sauvegarde avant.')) {
            await supprimerLogement(l.id); nav('/', { replace: true })
          }
        }}>Supprimer le logement</button>
      )}
    </Ecran>
  )
}
