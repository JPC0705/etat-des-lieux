import { useNavigate } from 'react-router-dom'
import type { Edl } from '../db'
import { sortiesLiees, supprimerEdl } from '../lib/model'

/** Suppression d'un état des lieux créé par erreur, avec confirmation renforcée s'il est signé. */
export default function SupprimerEdl({ edl }: { edl: Edl }) {
  const nav = useNavigate()
  const supprimer = async () => {
    const quoi = `l'état des lieux ${edl.type === 'entree' ? "d'entrée" : 'de sortie'}`
    const liees = edl.type === 'entree' ? await sortiesLiees(edl.id) : []
    const avertissement = liees.length
      ? `\n\nAttention : ${liees.length} état(s) des lieux de sortie s'appuie(nt) dessus. Une sortie en cours perdra la comparaison avec l'entrée.`
      : ''
    if (edl.statut === 'signe') {
      const rep = prompt(`Supprimer ${quoi} SIGNÉ, son PDF et ses photos ? C'est définitif.${avertissement}\n\nPensez à garder le PDF s'il a déjà été remis au locataire.\n\nTapez SUPPRIMER pour confirmer.`)
      if (rep?.trim().toUpperCase() !== 'SUPPRIMER') return
    } else if (!confirm(`Supprimer ${quoi} en cours et ses photos ? C'est définitif.${avertissement}`)) return
    await supprimerEdl(edl.id)
    nav('/', { replace: true })
  }
  return <button className="danger" onClick={supprimer}>Supprimer cet état des lieux</button>
}
