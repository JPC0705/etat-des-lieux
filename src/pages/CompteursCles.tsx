import { useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type Releve, type Remise } from '../db'
import { Compteur, Ecran, Photos } from '../components/ui'
import { construireDocument } from '../lib/model'

async function majReleve(edlId: string, compteurId: string, patch: Partial<Releve>) {
  const id = `${edlId}:${compteurId}`
  await db.transaction('rw', db.releves, async () => {
    const r = (await db.releves.get(id)) ?? { id, edlId, compteurId, index: '', photoIds: [] }
    await db.releves.put({ ...r, ...patch })
  })
}
async function majRemise(edlId: string, cleId: string, patch: Partial<Remise>) {
  const id = `${edlId}:${cleId}`
  const r = (await db.remises.get(id)) ?? { id, edlId, cleId, nombre: null }
  await db.remises.put({ ...r, ...patch })
}

/** Relevé des compteurs avec photo (F16). */
export function Compteurs() {
  const { id = '' } = useParams()
  const edl = useLiveQuery(() => db.edls.get(id), [id])
  const doc = useLiveQuery(() => construireDocument(id), [id])
  if (!doc || !edl) return <Ecran titre="Compteurs" retour={`/edl/${id}`}><p>Chargement…</p></Ecran>
  const verrou = edl.statut === 'signe'
  return (
    <Ecran titre="Compteurs" retour={`/edl/${id}`}>
      {doc.compteurs.map((c) => (
        <section key={c.id} className="carte">
          <h2>{c.type}{c.numero && <small> · n° {c.numero}</small>}</h2>
          {c.entreeIndex && <p className="rappel">À l'entrée : {c.entreeIndex}</p>}
          <label className="champ"><span>Index relevé</span>
            <input inputMode="decimal" defaultValue={c.index} readOnly={verrou} onChange={(e) => majReleve(id, c.id, { index: e.target.value })} />
          </label>
          <Photos ids={c.photoIds} lectureSeule={verrou} onChange={(ids) => majReleve(id, c.id, { photoIds: ids })} />
        </section>
      ))}
      {doc.compteurs.length === 0 && <p className="vide">Aucun compteur dans l'inventaire du logement.</p>}
    </Ecran>
  )
}

/** Clés remises (F17). */
export function Cles() {
  const { id = '' } = useParams()
  const edl = useLiveQuery(() => db.edls.get(id), [id])
  const doc = useLiveQuery(() => construireDocument(id), [id])
  if (!doc || !edl) return <Ecran titre="Clés" retour={`/edl/${id}`}><p>Chargement…</p></Ecran>
  const verrou = edl.statut === 'signe'
  const sortie = edl.type === 'sortie'
  return (
    <Ecran titre={sortie ? 'Clés rendues' : 'Clés remises'} retour={`/edl/${id}`}>
      {doc.cles.map((k) => (
        <section key={k.id} className="carte ligne-espacee">
          <div>
            <strong>{k.type} – {k.destination}</strong>
            <p className="info">{sortie && k.entreeNombre != null ? `Remis à l'entrée : ${k.entreeNombre}` : `Attendu : ${k.attendu}`}</p>
          </div>
          <Compteur value={k.nombre} onChange={(n) => !verrou && majRemise(id, k.id, { nombre: n })} />
        </section>
      ))}
      {!verrou && (
        <button className="secondaire" onClick={() => doc.cles.filter((k) => k.nombre == null)
          .forEach((k) => majRemise(id, k.id, { nombre: k.entreeNombre ?? k.attendu }))}>
          Toutes les clés attendues sont {sortie ? 'rendues' : 'remises'}
        </button>
      )}
    </Ecran>
  )
}
