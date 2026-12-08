import { useState } from 'react'
import { ajouterElement } from '../lib/model'
import { suggestionsPour } from '../templates'

/** Compléter une pièce : suggestions en un toucher ou saisie libre. */
export default function AjoutElement({ logementId, pieceId, nomPiece, dejaLa, onAjout }: {
  logementId: string; pieceId: string; nomPiece: string; dejaLa: string[]; onAjout?: (id: string) => void
}) {
  const [ouvert, setOuvert] = useState(false)
  const [libre, setLibre] = useState('')
  const ajouter = async (nom: string) => {
    if (!nom.trim()) return
    const id = await ajouterElement(logementId, pieceId, nom.trim())
    onAjout?.(id)
  }
  if (!ouvert) return <button className="secondaire petit" onClick={() => setOuvert(true)}>Ajouter un élément</button>
  return (
    <div className="ajout-element">
      <strong>Ajouter à « {nomPiece} »</strong>
      <div className="puces">
        {suggestionsPour(nomPiece, dejaLa).map((n) => (
          <button key={n} type="button" onClick={() => ajouter(n)}>+ {n}</button>
        ))}
      </div>
      <form className="ligne" onSubmit={(e) => { e.preventDefault(); ajouter(libre); setLibre('') }}>
        <input aria-label="Autre élément" placeholder="Autre élément…" value={libre} onChange={(e) => setLibre(e.target.value)} style={{ flex: 1 }} />
        <button className="petit" type="submit" disabled={!libre.trim()}>Ajouter</button>
      </form>
      <button className="lien" onClick={() => setOuvert(false)}>Fermer</button>
    </div>
  )
}
