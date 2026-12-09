import { useEffect, useState } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { configure, ouvrirSession, supabase } from './lib/store'
import Connexion from './pages/Connexion'
import Accueil from './pages/Accueil'
import LogementFiche from './pages/LogementFiche'
import Inventaire from './pages/Inventaire'
import { EdlNouveau, EdlPreparation } from './pages/EdlPreparation'
import Visite from './pages/Visite'
import PieceVisite from './pages/PieceVisite'
import { Cles, Compteurs } from './pages/CompteursCles'
import Ecarts from './pages/Ecarts'
import Signatures from './pages/Signatures'
import Document from './pages/Document'
import Sauvegarde from './pages/Sauvegarde'
import BailPage from './pages/BailPage'

// HashRouter : les adresses (#/edl/…) marchent sur n'importe quel hébergement statique (Netlify…).
export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(configure ? undefined : null)
  const [pret, setPret] = useState(false)
  const [erreur, setErreur] = useState('')

  useEffect(() => {
    if (!configure) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const uidSession = session?.user.id
  useEffect(() => {
    if (!session) { setPret(false); return }
    setErreur('')
    ouvrirSession(session).then(() => setPret(true)).catch((e) => setErreur((e as Error).message))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uidSession])

  if (session === undefined) return <div className="chargement">Chargement…</div>
  if (!session) return <Connexion />
  if (erreur) return <div className="chargement"><p className="alerte">{erreur}</p><button onClick={() => location.reload()}>Réessayer</button></div>
  if (!pret) return <div className="chargement">Chargement de vos données…</div>

  return (
    <HashRouter>
      <Routes>
        <Route path="/" element={<Accueil />} />
        <Route path="/logement/nouveau" element={<LogementFiche />} />
        <Route path="/logement/:id" element={<LogementFiche />} />
        <Route path="/logement/:id/inventaire" element={<Inventaire />} />
        <Route path="/edl/nouveau/:logementId" element={<EdlNouveau />} />
        <Route path="/edl/:id" element={<Visite />} />
        <Route path="/edl/:id/preparation" element={<EdlPreparation />} />
        <Route path="/edl/:id/piece/:pieceId" element={<PieceVisite />} />
        <Route path="/edl/:id/compteurs" element={<Compteurs />} />
        <Route path="/edl/:id/cles" element={<Cles />} />
        <Route path="/edl/:id/ecarts" element={<Ecarts />} />
        <Route path="/edl/:id/signatures" element={<Signatures />} />
        <Route path="/edl/:id/document" element={<Document />} />
        <Route path="/bail/:id" element={<BailPage />} />
        <Route path="/sauvegarde" element={<Sauvegarde />} />
        <Route path="*" element={<Accueil />} />
      </Routes>
    </HashRouter>
  )
}
