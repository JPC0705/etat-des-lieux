import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, uid, type Piece } from '../db'
import { Ecran } from '../components/ui'
import { ajouterPiece } from '../lib/model'
import { MEUBLE_OBLIGATOIRE, MODELES_PIECES } from '../templates'

/** Inventaire de référence du logement (F6 à F10). Réutilisé d'un état des lieux à l'autre. */
export default function Inventaire() {
  const { id = '' } = useParams()
  const logement = useLiveQuery(() => db.logements.get(id), [id])
  const pieces = useLiveQuery(() => db.pieces.where('logementId').equals(id).sortBy('ordre'), [id])
  const elements = useLiveQuery(() => db.elements.where('logementId').equals(id).sortBy('ordre'), [id])
  const compteurs = useLiveQuery(() => db.compteurs.where('logementId').equals(id).sortBy('ordre'), [id])
  const cles = useLiveQuery(() => db.cles.where('logementId').equals(id).sortBy('ordre'), [id])
  const [ouverte, setOuverte] = useState<string | null>(null)
  const [modele, setModele] = useState('Chambre')

  if (!logement || !pieces || !elements) return <Ecran titre="Inventaire" retour="/"><p>Chargement…</p></Ecran>
  const meuble = logement.typeLocation === 'meuble'
  const codes = new Set(elements.map((e) => e.meubleCode).filter(Boolean))

  const deplacer = async (p: Piece, sens: -1 | 1) => {
    const i = pieces.findIndex((x) => x.id === p.id)
    const autre = pieces[i + sens]
    if (!autre) return
    await db.transaction('rw', db.pieces, async () => {
      await db.pieces.update(p.id, { ordre: autre.ordre })
      await db.pieces.update(autre.id, { ordre: p.ordre })
    })
  }
  const nouvellePiece = async () => {
    const n = pieces.filter((p) => p.nom.startsWith(modele)).length
    const p = await ajouterPiece(id, n ? `${modele} ${n + 1}` : modele, meuble)
    setOuverte(p.id)
  }

  return (
    <Ecran titre="Inventaire de référence" sousTitre={logement.nom || logement.adresse} retour="/">
      {meuble && (
        <section className="carte">
          <h2>Mobilier obligatoire du meublé ({MEUBLE_OBLIGATOIRE.filter((m) => codes.has(m.code)).length}/11)</h2>
          <ul className="coches">
            {MEUBLE_OBLIGATOIRE.map((m) => (
              <li key={m.code} className={codes.has(m.code) ? 'ok' : 'ko'}>
                {m.label}
                {!codes.has(m.code) && (
                  <button className="lien" onClick={async () => {
                    const piece = pieces.find((p) => p.nom.startsWith(m.piece)) ?? pieces[0]
                    if (!piece) return alert("Ajoutez d'abord une pièce.")
                    const ordre = elements.filter((e) => e.pieceId === piece.id).length
                    await db.elements.add({ id: uid(), logementId: id, pieceId: piece.id, nom: m.element, quantite: 1, ordre, meubleCode: m.code })
                  }}>Ajouter</button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="carte">
        <h2>Pièces</h2>
        {pieces.map((p, i) => {
          const els = elements.filter((e) => e.pieceId === p.id)
          return (
            <div key={p.id} className="piece">
              <div className="piece-tete">
                <button className="piece-nom" onClick={() => setOuverte(ouverte === p.id ? null : p.id)} aria-expanded={ouverte === p.id}>
                  <strong>{p.nom}</strong> <small>{els.length} éléments</small>
                </button>
                <button className="icone" aria-label="Monter" disabled={i === 0} onClick={() => deplacer(p, -1)}>↑</button>
                <button className="icone" aria-label="Descendre" disabled={i === pieces.length - 1} onClick={() => deplacer(p, 1)}>↓</button>
              </div>
              {ouverte === p.id && (
                <div className="piece-corps">
                  <label className="champ"><span>Nom de la pièce</span>
                    <input defaultValue={p.nom} onChange={(e) => db.pieces.update(p.id, { nom: e.target.value })} />
                  </label>
                  {els.map((e) => (
                    <div key={e.id} className="element-ref">
                      <input aria-label="Nom de l'élément" defaultValue={e.nom} onChange={(ev) => db.elements.update(e.id, { nom: ev.target.value })} />
                      <input aria-label="Quantité attendue" className="qte" type="number" min={0} defaultValue={e.quantite}
                        onChange={(ev) => db.elements.update(e.id, { quantite: Number(ev.target.value) || 0 })} />
                      {e.meubleCode && <span className="badge" title="Mobilier obligatoire du meublé">Meublé</span>}
                      <button className="icone" aria-label={`Supprimer ${e.nom}`} onClick={() => db.elements.delete(e.id)}>✕</button>
                    </div>
                  ))}
                  <div className="ligne">
                    <button className="secondaire petit" onClick={() =>
                      db.elements.add({ id: uid(), logementId: id, pieceId: p.id, nom: 'Nouvel élément', quantite: 1, ordre: els.length })}>
                      Ajouter un élément
                    </button>
                    <button className="danger petit" onClick={async () => {
                      if (!confirm(`Supprimer la pièce « ${p.nom} » et ses éléments ?`)) return
                      await db.elements.bulkDelete(els.map((e) => e.id)); await db.pieces.delete(p.id)
                    }}>Supprimer la pièce</button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
        <div className="ligne">
          <select value={modele} onChange={(e) => setModele(e.target.value)} aria-label="Modèle de pièce">
            {Object.keys(MODELES_PIECES).map((k) => <option key={k}>{k}</option>)}
          </select>
          <button className="petit" onClick={nouvellePiece}>Ajouter la pièce</button>
        </div>
      </section>

      <section className="carte">
        <h2>Compteurs</h2>
        {compteurs?.map((c) => (
          <div key={c.id} className="element-ref">
            <input aria-label="Type de compteur" defaultValue={c.type} onChange={(e) => db.compteurs.update(c.id, { type: e.target.value })} />
            <input aria-label="Numéro du compteur" placeholder="N° (facultatif)" defaultValue={c.numero} onChange={(e) => db.compteurs.update(c.id, { numero: e.target.value })} />
            <button className="icone" aria-label={`Supprimer ${c.type}`} onClick={() => db.compteurs.delete(c.id)}>✕</button>
          </div>
        ))}
        <button className="secondaire petit" onClick={() => db.compteurs.add({ id: uid(), logementId: id, type: 'Compteur', numero: '', ordre: compteurs?.length ?? 0 })}>Ajouter un compteur</button>
      </section>

      <section className="carte">
        <h2>Clés et badges attendus</h2>
        {cles?.map((k) => (
          <div key={k.id} className="element-ref">
            <input aria-label="Type" className="court" defaultValue={k.type} onChange={(e) => db.cles.update(k.id, { type: e.target.value })} />
            <input aria-label="Destination" defaultValue={k.destination} onChange={(e) => db.cles.update(k.id, { destination: e.target.value })} />
            <input aria-label="Nombre" className="qte" type="number" min={0} defaultValue={k.nombre} onChange={(e) => db.cles.update(k.id, { nombre: Number(e.target.value) || 0 })} />
            <button className="icone" aria-label={`Supprimer ${k.destination}`} onClick={() => db.cles.delete(k.id)}>✕</button>
          </div>
        ))}
        <button className="secondaire petit" onClick={() => db.cles.add({ id: uid(), logementId: id, type: 'Clé', destination: '', nombre: 1, ordre: cles?.length ?? 0 })}>Ajouter une clé</button>
      </section>
    </Ecran>
  )
}
