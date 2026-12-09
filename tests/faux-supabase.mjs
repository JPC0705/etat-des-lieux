// Faux serveur Supabase, en mémoire, pour le test de parcours (aucun compte Supabase nécessaire).
// Couvre ce que l'application utilise : connexion par mot de passe, table « donnees », stockage « fichiers ».
import http from 'node:http'
import { randomUUID } from 'node:crypto'

export function demarrerFauxSupabase(port = 54329) {
  const users = new Map() // email -> { id, email, password }
  const tokens = new Map() // token -> user
  const lignes = new Map() // owner|tbl|id -> ligne
  const fichiers = new Map() // bucket/path -> { body, type }

  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const session = (u) => {
    const exp = Math.floor(Date.now() / 1000) + 3600
    const access_token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: u.id, email: u.email, role: 'authenticated', exp, aud: 'authenticated' })}.signature`
    tokens.set(access_token, u)
    const user = { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() }
    return { access_token, token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: randomUUID(), user }
  }
  const lireCorps = (req) => new Promise((res) => { const c = []; req.on('data', (d) => c.push(d)); req.on('end', () => res(Buffer.concat(c))) })
  const filtres = (q) => {
    const f = []
    for (const [k, v] of q) {
      if (['select', 'offset', 'limit', 'order', 'on_conflict', 'columns'].includes(k)) continue
      if (v.startsWith('eq.')) f.push((l) => String(l[k]) === v.slice(3))
      else if (v.startsWith('in.(')) { const set = new Set(v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, ''))); f.push((l) => set.has(String(l[k]))) }
    }
    return f
  }

  const serveur = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Headers', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Expose-Headers', '*')
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end() }
    const url = new URL(req.url, 'http://x')
    const json = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(o === undefined ? '' : JSON.stringify(o)) }
    const jeton = (req.headers.authorization ?? '').replace(/^Bearer /, '')
    const moi = tokens.get(jeton)
    const corps = await lireCorps(req)
    const p = url.pathname

    if (p === '/auth/v1/signup' && req.method === 'POST') {
      const { email, password } = JSON.parse(corps)
      if (users.has(email)) return json(422, { code: 422, error_code: 'user_already_exists', msg: 'User already registered' })
      const u = { id: randomUUID(), email, password }; users.set(email, u)
      return json(200, session(u))
    }
    if (p === '/auth/v1/token' && req.method === 'POST') {
      const { email, password } = JSON.parse(corps)
      const u = users.get(email)
      if (!u || u.password !== password) return json(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' })
      return json(200, session(u))
    }
    if (p === '/auth/v1/user' && req.method === 'GET') {
      if (!moi) return json(401, { msg: 'invalid token' })
      return json(200, { id: moi.id, email: moi.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} })
    }
    if (p === '/auth/v1/logout') { tokens.delete(jeton); res.writeHead(204); return res.end() }

    if (p === '/rest/v1/donnees') {
      if (!moi) return json(401, { message: 'JWT requis' })
      const f = filtres(url.searchParams)
      const visibles = () => [...lignes.values()].filter((l) => l.owner === moi.id && f.every((g) => g(l)))
      if (req.method === 'GET') {
        const off = Number(url.searchParams.get('offset') ?? 0), lim = Number(url.searchParams.get('limit') ?? 1e9)
        return json(200, visibles().slice(off, off + lim).map(({ tbl, id, data }) => ({ tbl, id, data })))
      }
      if (req.method === 'POST') {
        const rows = [].concat(JSON.parse(corps))
        for (const r of rows) {
          if (r.owner !== moi.id) return json(403, { message: 'RLS : propriétaire différent' })
          lignes.set(`${r.owner}|${r.tbl}|${r.id}`, r)
        }
        return json(201, [])
      }
      if (req.method === 'DELETE') { for (const l of visibles()) lignes.delete(`${l.owner}|${l.tbl}|${l.id}`); res.writeHead(204); return res.end() }
    }

    if (p.startsWith('/storage/v1/object/')) {
      if (!moi) return json(401, { message: 'JWT requis' })
      if (p === '/storage/v1/object/list/fichiers' && req.method === 'POST') {
        const { prefix, limit = 100, offset = 0 } = JSON.parse(corps)
        const pre = `fichiers/${prefix.replace(/\/$/, '')}/`
        const noms = [...fichiers.keys()].filter((k) => k.startsWith(pre)).map((k) => k.slice(pre.length)).filter((n) => !n.includes('/'))
        return json(200, noms.slice(offset, offset + limit).map((name) => ({ name, id: name })))
      }
      if (p === '/storage/v1/object/fichiers' && req.method === 'DELETE') {
        for (const x of JSON.parse(corps).prefixes) fichiers.delete(`fichiers/${x}`)
        return json(200, [])
      }
      const cle = decodeURIComponent(p.replace('/storage/v1/object/', '').replace(/^authenticated\//, ''))
      if (!cle.startsWith(`fichiers/${moi.id}/`)) return json(403, { message: 'Accès refusé' })
      if (req.method === 'POST' || req.method === 'PUT') {
        fichiers.set(cle, { body: corps, type: req.headers['content-type'] ?? 'application/octet-stream' })
        return json(200, { Id: randomUUID(), Key: cle })
      }
      if (req.method === 'GET') {
        const f = fichiers.get(cle)
        if (!f) return json(404, { statusCode: '404', error: 'not_found', message: 'Object not found' })
        res.writeHead(200, { 'content-type': f.type }); return res.end(f.body)
      }
    }
    json(404, { message: `Route inconnue du faux Supabase : ${req.method} ${p}` })
  })
  return new Promise((ok) => serveur.listen(port, () => ok({
    url: `http://localhost:${port}`,
    fermer: () => new Promise((r) => serveur.close(r)),
    stats: () => ({ lignes: lignes.size, fichiers: fichiers.size }),
  })))
}
