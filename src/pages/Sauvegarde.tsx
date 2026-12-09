import { useEffect, useState } from 'react'
import { useLiveQuery } from '../lib/live'
import { db } from '../db'
import { Ecran } from '../components/ui'
import { ancienneBaseExiste, exporterSauvegarde, importerAncienneBase, importerSauvegarde } from '../lib/backup'
import { telecharger } from '../lib/pdf'
import { fermerSession, supabase } from '../lib/store'

export default function Sauvegarde() {
  const [msg, setMsg] = useState('')
  const [email, setEmail] = useState('')
  const [ancienne, setAncienne] = useState(false)
  const nb = useLiveQuery(async () => ({ l: await db.logements.count(), e: await db.edls.count(), b: await db.baux.count() }), [])
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''))
    ancienneBaseExiste().then(setAncienne)
  }, [])

  const exporter = async () => {
    setMsg('Préparation de la sauvegarde…')
    const blob = await exporterSauvegarde()
    telecharger(blob, `sauvegarde-etat-des-lieux-${new Date().toISOString().slice(0, 10)}.zip`)
    setMsg(`Sauvegarde créée (${(blob.size / 1e6).toFixed(1)} Mo).`)
  }
  const importer = async (f?: File) => {
    if (!f) return
    if (!confirm('Importer cette sauvegarde dans votre compte ? Les données de même identifiant seront remplacées, les autres conservées.')) return
    setMsg('Import en cours… (les photos sont envoyées une par une)')
    try {
      const r = await importerSauvegarde(f)
      setMsg(`Import terminé : ${r.logements} logement(s), ${r.edls} état(s) des lieux, ${r.photos} photo(s).`)
    } catch (e) { setMsg('Échec : ' + (e as Error).message) }
  }
  const migrer = async () => {
    if (!confirm('Copier dans votre compte en ligne les données enregistrées dans ce navigateur par l’ancienne version ?')) return
    setMsg('Copie en cours…')
    try {
      const r = await importerAncienneBase()
      setMsg(`Copie terminée : ${r.logements} logement(s), ${r.edls} état(s) des lieux, ${r.photos} photo(s).`)
    } catch (e) { setMsg('Échec : ' + (e as Error).message) }
  }

  return (
    <Ecran titre="Compte et sauvegarde" retour="/">
      {msg && <p className="info">{msg}</p>}
      <section className="carte">
        <h2>Compte</h2>
        <p>Connecté : {email}</p>
        <p className="info">{nb?.l ?? 0} logement(s), {nb?.e ?? 0} état(s) des lieux, {nb?.b ?? 0} bail(aux). Les données sont dans votre base Supabase et identiques sur tous vos appareils.</p>
        <button className="secondaire petit" onClick={fermerSession}>Se déconnecter</button>
      </section>
      {ancienne && (
        <section className="carte">
          <h2>Données de l’ancienne version</h2>
          <p>Ce navigateur contient encore des données de la version hors ligne. Copiez-les dans votre compte pour les retrouver partout.</p>
          <button onClick={migrer}>Copier dans mon compte</button>
        </section>
      )}
      <section className="carte">
        <h2>Exporter</h2>
        <p>Un fichier .zip avec toutes les données, les photos et les PDF, à garder en archive.</p>
        <button className="secondaire" onClick={exporter}>Exporter une sauvegarde</button>
      </section>
      <section className="carte">
        <h2>Importer</h2>
        <p>Envoie dans votre compte le contenu d’une sauvegarde .zip, par exemple celle exportée depuis votre téléphone avec l’ancienne version.</p>
        <label className="bouton secondaire">
          Choisir un fichier .zip
          <input type="file" accept=".zip,application/zip" hidden onChange={(e) => { importer(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </section>
      <p className="version">Version {__APP_VERSION__}</p>
    </Ecran>
  )
}
