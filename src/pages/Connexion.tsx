import { useState } from 'react'
import { supabase, configure } from '../lib/store'

/** Connexion au compte Supabase (e-mail + mot de passe). */
export default function Connexion() {
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [msg, setMsg] = useState('')
  const [occupe, setOccupe] = useState(false)

  if (!configure) {
    return (
      <div className="ecran"><main className="contenu connexion">
        <h1>Configuration manquante</h1>
        <p>Créez un fichier <code>.env.local</code> à la racine du projet avec l’adresse et la clé publique de votre projet Supabase (voir le README), puis relancez <code>npm run dev</code>.</p>
      </main></div>
    )
  }

  const agir = async (creer: boolean) => {
    setOccupe(true); setMsg('')
    const { data, error } = creer
      ? await supabase.auth.signUp({ email, password: mdp })
      : await supabase.auth.signInWithPassword({ email, password: mdp })
    setOccupe(false)
    if (error) setMsg(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message)
    else if (creer && !data.session) setMsg('Compte créé. Ouvrez le lien reçu par e-mail pour le confirmer, puis connectez-vous.')
  }

  return (
    <div className="ecran"><main className="contenu connexion">
      <h1>État des lieux</h1>
      <p className="info">Connectez-vous pour retrouver vos logements, sur téléphone comme sur ordinateur.</p>
      <form className="carte" onSubmit={(e) => { e.preventDefault(); agir(false) }}>
        <label className="champ"><span>E-mail</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="champ"><span>Mot de passe</span>
          <input type="password" autoComplete="current-password" value={mdp} onChange={(e) => setMdp(e.target.value)} required minLength={6} /></label>
        {msg && <p className="alerte">{msg}</p>}
        <button type="submit" disabled={occupe}>{occupe ? 'Connexion…' : 'Se connecter'}</button>
        <button type="button" className="lien" disabled={occupe || !email || mdp.length < 6} onClick={() => agir(true)}>Première fois : créer mon compte</button>
      </form>
    </main></div>
  )
}
