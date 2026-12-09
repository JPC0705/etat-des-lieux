import { useEffect, useState } from 'react'
import { abonner, versionDonnees } from './store'

/** Équivalent de useLiveQuery (Dexie) : relance la requête à chaque changement des données. */
export function useLiveQuery<T>(requete: () => Promise<T> | T, deps: unknown[] = []): T | undefined {
  const [res, setRes] = useState<{ v: T; cle: string } | undefined>()
  const [ver, setVer] = useState(versionDonnees())
  useEffect(() => abonner(() => setVer(versionDonnees())), [])
  const cle = JSON.stringify(deps)
  useEffect(() => {
    let actif = true
    Promise.resolve(requete()).then((v) => { if (actif) setRes({ v, cle }) })
    return () => { actif = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ver, cle])
  return res && res.cle === cle ? res.v : undefined
}
