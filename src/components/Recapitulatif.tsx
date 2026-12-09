import { useState } from 'react'
import { etatLabel } from '../db'
import { ligneVue, type DocEdl, type LigneElement } from '../lib/model'
import { formatDate } from '../lib/pdf'
import { Photos } from './ui'

const quantiteTxt = (e: LigneElement) =>
  e.quantite != null && (e.quantiteAttendue !== 1 || e.quantite !== 1) ? ` ×${e.quantite}${e.quantite !== e.quantiteAttendue ? ` (attendu ${e.quantiteAttendue})` : ''}` : ''

const constatTxt = (c: { present: boolean | null; etat: LigneElement['etat'] }) =>
  c.present === false ? 'Absent' : c.etat ? etatLabel(c.etat) : 'Non vérifié'

function pluriel(n: number, mot: string) { return `${n} ${mot}${n > 1 ? 's' : ''}` }

/** Vue complète d'un état des lieux : pièce par pièce, compteurs et clés, réserves. */
export default function Recapitulatif({ doc, avecReserves }: { doc: DocEdl; avecReserves?: boolean }) {
  const [tout, setTout] = useState<boolean | null>(null)
  const sortie = doc.edl.type === 'sortie'
  const l = doc.logement
  const localisation = [l.etage && `étage ${l.etage}`, l.porte && `porte ${l.porte}`, l.surface && `${l.surface} m²`].filter(Boolean).join(' · ')

  const resume = (els: LigneElement[]) => {
    const obs = els.filter((e) => e.commentaire.trim()).length
    const photos = els.reduce((s, e) => s + e.photoIds.length, 0)
    const absents = els.filter((e) => e.present === false).length
    return [
      pluriel(els.length, 'élément'),
      absents && pluriel(absents, 'absent'),
      obs && pluriel(obs, 'observation'),
      photos && pluriel(photos, 'photo'),
    ].filter(Boolean).join(' · ')
  }

  const cpt = doc.compteurs.filter((c) => c.index).length
  const cles = doc.cles.reduce((s, k) => s + (k.nombre ?? 0), 0)

  return (
    <section className="carte recapitulatif">
      <div className="ligne-titre">
        <h2>Récapitulatif</h2>
        <button className="lien" onClick={() => setTout(!(tout ?? false))}>{tout ? 'Tout replier' : 'Tout déplier'}</button>
      </div>
      <dl className="fiche">
        <dt>État des lieux</dt><dd>{sortie ? 'Sortie' : 'Entrée'} du {formatDate(doc.edl.date)}{sortie && doc.edl.entreeDate ? ` (entrée du ${formatDate(doc.edl.entreeDate)})` : ''}</dd>
        <dt>Logement</dt><dd>{l.adresse}{localisation && <><br /><span className="aide">{localisation}</span></>}</dd>
        <dt>Bailleur</dt><dd>{doc.proprietaire.nom || '—'}{doc.mandataire?.nom ? ` (représenté par ${doc.mandataire.nom})` : ''}</dd>
        <dt>Locataire</dt><dd>{doc.locataire.nom || '—'}</dd>
        {sortie && doc.edl.nouvelleAdresseLocataire && <><dt>Nouvelle adresse</dt><dd>{doc.edl.nouvelleAdresseLocataire}</dd></>}
      </dl>

      {doc.pieces.map((p) => {
        const nonVus = p.elements.filter((e) => !ligneVue(e)).length
        return (
          <details key={`${p.id}-${tout}`} open={tout ?? nonVus > 0}>
            <summary>
              <span className="titre-piece">{p.nom}</span>
              {nonVus > 0 && <span className="badge alerte-badge">{nonVus} non vérifié{nonVus > 1 ? 's' : ''}</span>}
              <span className="aide resume">{resume(p.elements)}</span>
            </summary>
            {p.elements.length === 0 ? <p className="aide">Aucun élément.</p> : (
              <ul className="recap">
                {p.elements.map((e) => (
                  <li key={e.elementId} className={ligneVue(e) ? '' : 'non-vu'}>
                    <div className="ligne-recap">
                      <strong>{e.nom}</strong>
                      <span className={`etat etat-${e.present === false ? 'absent' : e.etat ?? 'aucun'}`}>{constatTxt(e)}</span>
                      <span className="aide">{quantiteTxt(e)}</span>
                      {e.usureNormale && <span className="aide">usure normale</span>}
                    </div>
                    {sortie && e.entree && <div className="aide">À l'entrée : {constatTxt(e.entree)}{e.entree.commentaire ? ` – ${e.entree.commentaire}` : ''}</div>}
                    {e.commentaire && <div className="observation">{e.commentaire}</div>}
                    {e.photoIds.length > 0 && <Photos ids={e.photoIds} lectureSeule />}
                  </li>
                ))}
              </ul>
            )}
          </details>
        )
      })}

      <details key={`cc-${tout}`} open={tout ?? false}>
        <summary>
          <span className="titre-piece">Compteurs et clés</span>
          <span className="aide resume">{cpt}/{doc.compteurs.length} relevé{doc.compteurs.length > 1 ? 's' : ''} · {pluriel(cles, 'clé')} remise{cles > 1 ? 's' : ''}</span>
        </summary>
        <ul className="recap">
          {doc.compteurs.map((c) => (
            <li key={c.id} className={c.index ? '' : 'non-vu'}>
              <div className="ligne-recap">
                <strong>{c.type}</strong>
                <span>{c.index ? `index ${c.index}` : 'Non relevé'}</span>
                {c.numero && <span className="aide">n° {c.numero}</span>}
              </div>
              {sortie && c.entreeIndex && <div className="aide">À l'entrée : {c.entreeIndex}</div>}
              {c.photoIds.length > 0 && <Photos ids={c.photoIds} lectureSeule />}
            </li>
          ))}
          {doc.cles.map((k) => (
            <li key={k.id} className={k.nombre == null ? 'non-vu' : ''}>
              <div className="ligne-recap">
                <strong>{k.type}{k.destination ? ` – ${k.destination}` : ''}</strong>
                <span>{k.nombre == null ? 'Non renseigné' : `${k.nombre} remise${k.nombre > 1 ? 's' : ''}`}</span>
                {k.nombre != null && k.nombre !== k.attendu && <span className="aide">(attendu {k.attendu})</span>}
              </div>
              {sortie && k.entreeNombre != null && <div className="aide">À l'entrée : {k.entreeNombre}</div>}
            </li>
          ))}
          {doc.compteurs.length + doc.cles.length === 0 && <li className="aide">Aucun compteur ni clé.</li>}
        </ul>
      </details>

      {avecReserves && (doc.reservesProprietaire || doc.reservesLocataire) && (
        <dl className="fiche">
          {doc.reservesProprietaire && <><dt>Réserves du bailleur</dt><dd>{doc.reservesProprietaire}</dd></>}
          {doc.reservesLocataire && <><dt>Réserves du locataire</dt><dd>{doc.reservesLocataire}</dd></>}
        </dl>
      )}
    </section>
  )
}
