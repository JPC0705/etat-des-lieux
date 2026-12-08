import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, ETATS, etatLabel, type Constat, type Etat } from '../db'
import { Choix, Compteur, Ecran, Photos, TexteAuto } from '../components/ui'
import AjoutElement from '../components/AjoutElement'
import { construireDocument, ligneVue, majConstat, type LigneElement } from '../lib/model'
import { COMMENTAIRES_RAPIDES } from '../templates'

/** Saisie pièce par pièce (F12 à F14, F19). Chaque changement est enregistré aussitôt (F18). */
export default function PieceVisite() {
  const { id = '', pieceId = '' } = useParams()
  const edl = useLiveQuery(() => db.edls.get(id), [id])
  const doc = useLiveQuery(() => construireDocument(id), [id])
  const [ouvert, setOuvert] = useState<string | null>(null)
  if (!edl || !doc) return <Ecran titre="Pièce" retour={`/edl/${id}`}><p>Chargement…</p></Ecran>
  const idx = doc.pieces.findIndex((p) => p.id === pieceId)
  const piece = doc.pieces[idx]
  if (!piece) return <Ecran titre="Pièce" retour={`/edl/${id}`}><p>Pièce introuvable.</p></Ecran>
  const suivante = doc.pieces[idx + 1]
  const verrou = edl.statut === 'signe'
  const premierNonVu = piece.elements.find((e) => !ligneVue(e))?.elementId
  const actif = ouvert ?? premierNonVu ?? null

  return (
    <Ecran titre={piece.nom} sousTitre={`${piece.elements.filter(ligneVue).length}/${piece.elements.length} éléments vus`} retour={`/edl/${id}`}
      actions={suivante
        ? <Link className="bouton" to={`/edl/${id}/piece/${suivante.id}`} onClick={() => setOuvert(null)}>Pièce suivante : {suivante.nom}</Link>
        : <Link className="bouton" to={`/edl/${id}`}>Retour à la visite</Link>}>
      {!verrou && (
        <button className="secondaire" onClick={async () => {
          for (const e of piece.elements.filter((x) => !ligneVue(x))) {
            await majConstat(id, e.elementId, { present: true, quantite: e.quantite ?? e.quantiteAttendue, etat: 'bon' })
          }
        }}>Tout le reste en bon état</button>
      )}
      {piece.elements.map((e) => (
        <CarteElement key={e.elementId} edlId={id} e={e} ouvert={actif === e.elementId} verrou={verrou}
          onToggle={() => setOuvert(actif === e.elementId ? '' : e.elementId)}
          onActiver={() => setOuvert(e.elementId)} />
      ))}
      {!verrou && (
        <AjoutElement logementId={edl.logementId} pieceId={piece.id} nomPiece={piece.nom}
          dejaLa={piece.elements.map((e) => e.nom)} onAjout={(eid) => setOuvert(eid)} />
      )}
    </Ecran>
  )
}

function CarteElement({ edlId, e, ouvert, onToggle, onActiver, verrou }: {
  edlId: string; e: LigneElement; ouvert: boolean; onToggle: () => void; onActiver: () => void; verrou: boolean
}) {
  // Toute saisie fixe la carte ouverte, pour qu'elle ne se referme pas quand l'élément devient « vu ».
  const maj = (p: Partial<Constat>) => { if (!verrou) { onActiver(); majConstat(edlId, e.elementId, p) } }
  const resume = e.present === false ? 'Absent' : e.present ? `${etatLabel(e.etat)}${e.commentaire ? ' · ' + e.commentaire : ''}` : 'À voir'
  return (
    <section className={`carte element ${ligneVue(e) ? 'vu' : ''}`}>
      <button className="element-tete" onClick={onToggle} aria-expanded={ouvert}>
        <strong>{e.nom}{e.meubleCode && <span className="badge">Meublé</span>}</strong>
        <small>{resume}{e.photoIds.length ? ` · ${e.photoIds.length} photo(s)` : ''}</small>
      </button>
      {ouvert && (
        <div className="element-corps">
          {e.entree && (
            <div className="rappel">
              <strong>À l'entrée :</strong> {e.entree.present === false ? 'Absent' : etatLabel(e.entree.etat)}
              {e.entree.quantite != null && ` · qté ${e.entree.quantite}`}
              {e.entree.commentaire && ` · ${e.entree.commentaire}`}
              {e.entree.photoIds.length > 0 && <Photos ids={e.entree.photoIds} lectureSeule />}
            </div>
          )}
          <Choix label="Présence" value={e.present === null ? null : e.present ? 'oui' : 'non'}
            onChange={(v) => maj(v === 'oui'
              ? { present: true, quantite: e.quantite ?? e.quantiteAttendue }
              : { present: false, quantite: 0, etat: null })}
            options={[{ value: 'oui', label: 'Présent' }, { value: 'non', label: 'Absent' }]} />
          {e.present && (
            <>
              <div className="ligne"><span>Quantité (attendue : {e.quantiteAttendue})</span>
                <Compteur value={e.quantite} onChange={(q) => maj({ quantite: q })} /></div>
              <Choix<Etat> label="État" value={e.etat} onChange={(v) => maj({ etat: v })} options={ETATS} />
            </>
          )}
          <div className="puces">
            {COMMENTAIRES_RAPIDES.map((c) => (
              <button key={c} type="button" onClick={() => maj({ commentaire: e.commentaire ? `${e.commentaire}, ${c.toLowerCase()}` : c })}>{c}</button>
            ))}
          </div>
          <label className="champ"><span>Observations</span>
            <TexteAuto valeur={e.commentaire} lectureSeule={verrou} onChange={(v) => maj({ commentaire: v })}
              placeholder="Dictée possible avec le micro du clavier" />
          </label>
          <Photos ids={e.photoIds} lectureSeule={verrou} onChange={(ids) => maj({ photoIds: ids })} />
        </div>
      )}
    </section>
  )
}
