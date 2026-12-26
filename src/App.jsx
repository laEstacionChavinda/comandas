import { useEffect, useState } from 'react'
import { supabase } from './supabase'
import { Waiter } from './Waiter'
import { Kitchen } from './Kitchen'
import { Cash } from './Cash'
import { Users, MenuAdmin, roleLabel } from './Admin'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (error) setError('Correo o contraseña incorrectos.')
    setBusy(false)
  }
  return (
    <form className="login" onSubmit={submit}>
      <img className="logo-big" src="/logo.jpg" alt="La Estación Chavinda" width="640" height="262" />
      <p className="muted center-text">Sistema de comandas</p>
      <label>Correo<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoCapitalize="none" /></label>
      <label>Contraseña<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}

const TABS = {
  admin: [['mesas', 'Mesas', '🍽️'], ['cocina', 'Cocina', '🔥'], ['caja', 'Caja', '💵'], ['menu', 'Menú', '📋'], ['usuarios', 'Usuarios', '👥']],
  cocina: [['cocina', 'Cocina', '🔥']],
  mesero: [['mesas', 'Mesas', '🍽️']],
  caja: [['mesas', 'Mesas', '🍽️'], ['caja', 'Caja', '💵']],
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)
  const [view, setView] = useState(null)
  const [focus, setFocus] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) { setProfile(null); setView(null); return }
    supabase.from('profiles').select('full_name,role,active').eq('id', session.user.id).single().then(({ data }) => setProfile(data))
  }, [session])

  if (session === undefined) return <p className="center">Cargando…</p>
  if (!session) return <Login />
  if (!profile) return <p className="center">Cargando perfil…</p>

  const out = <button className="out" onClick={() => supabase.auth.signOut()}>Salir</button>
  if (!profile.active) {
    return <div className="center"><p>Tu usuario está desactivado. Habla con el administrador.</p>{out}</div>
  }

  const tabs = TABS[profile.role] || TABS.mesero
  const current = tabs.some((t) => t[0] === view) ? view : tabs[0][0]
  const name = profile.full_name || session.user.email

  return (
    <>
      {!focus && (
        <header className="brand">
          <img src="/logo.jpg" alt="La Estación Chavinda" height="40" />
          <span className="who"><b>{name}</b><small>{roleLabel(profile.role)}</small></span>
          {out}
        </header>
      )}
      {current === 'mesas' && <Waiter onFocus={setFocus} />}
      {current === 'cocina' && <Kitchen />}
      {current === 'caja' && <Cash admin={profile.role === 'admin'} />}
      {current === 'menu' && <MenuAdmin />}
      {current === 'usuarios' && <Users me={session.user.id} />}
      {!focus && tabs.length > 1 && (
        <nav className="tabs" aria-label="Secciones">
          {tabs.map(([k, label, ico]) => (
            <button key={k} className={current === k ? 'on' : ''} aria-current={current === k ? 'page' : undefined} onClick={() => setView(k)}>
              <span aria-hidden="true">{ico}</span>{label}
            </button>
          ))}
        </nav>
      )}
    </>
  )
}
