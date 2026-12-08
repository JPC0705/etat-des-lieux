import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, demanderStockagePersistant } from '../db'
import { Ecran } from '../components/ui'
import { exporterSauvegarde, importerSauvegarde } from '../lib/backup'
import { telecharger } from '../lib/pdf'

export default function Sauvegarde() {
  const [persistant, setPersistant] = useState<boolean | null>(null)
  const [usage, setUsage] = useState('')
  const [msg, setMsg] = useState('')
  const nb = useLiveQuery(async () => ({ l: await db.logements.count(), e: await db.edls.count(), p: await db.photos.count() }), [])
  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistant)
    navigator.storage?.estimate?.().then((e) => setUsage(`${((e.usage ?? 0) / 1e6).toFixed(1)} Mo utilisés`))
  }, [msg])

  const exporter = async () => {
    setMsg('Préparation de la sauvegarde…')
    const blob = await exporterSauvegarde()
    const nom = `sauvegarde-etat-des-lieux-${new Date().toISOString().slice(0, 10)}.zip`
    const file = new File([blob], nom, { type: 'application/zip' })
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: nom }) } catch { telecharger(blob, nom) }
    } else telecharger(blob, nom)
    setMsg(`Sauvegarde créée (${(blob.size / 1e6).toFixed(1)} Mo).`)
  }
  const importer = async (f?: File) => {
    if (!f) return
    if (!confirm('Importer cette sauvegarde ? Les données de même identifiant seront remplacées, les autres conservées.')) return
    try {
      const r = await importerSauvegarde(f)
      setMsg(`Import terminé : ${r.logements} logement(s), ${r.edls} état(s) des lieux, ${r.photos} photo(s).`)
    } catch (e) { setMsg('Échec : ' + (e as Error).message) }
  }

  return (
    <Ecran titre="Sauvegarde" retour="/">
      {msg && <p className="info">{msg}</p>}
      <section className="carte">
        <h2>Sur cet appareil</h2>
        <p>{nb?.l ?? 0} logement(s), {nb?.e ?? 0} état(s) des lieux, {nb?.p ?? 0} photo(s). {usage}</p>
        <p className={persistant ? 'info' : 'alerte'}>
          {persistant ? 'Stockage persistant activé : le navigateur ne videra pas les données.' : 'Stockage non persistant : le navigateur pourrait effacer les données si l’espace manque.'}
        </p>
        {!persistant && <button className="secondaire petit" onClick={async () => setPersistant(await demanderStockagePersistant())}>Demander le stockage persistant</button>}
      </section>
      <section className="carte">
        <h2>Exporter</h2>
        <p>Un fichier .zip avec toutes les données, les photos et les PDF. Envoyez-le sur l'autre appareil (mail, Drive, câble) puis importez-le.</p>
        <button onClick={exporter}>Exporter une sauvegarde</button>
      </section>
      <section className="carte">
        <h2>Importer</h2>
        <label className="bouton secondaire">
          Choisir un fichier .zip
          <input type="file" accept=".zip,application/zip" hidden onChange={(e) => { importer(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </section>
      <p className="version">Version {__APP_VERSION__}</p>
    </Ecran>
  )
}
