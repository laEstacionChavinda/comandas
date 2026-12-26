import { useEffect, useState } from 'react'
import { supabase } from './supabase'

export const ROLES = [['mesero', 'Mesero'], ['cocina', 'Cocina'], ['caja', 'Caja'], ['admin', 'Administrador']]
export const roleLabel = (r) => (ROLES.find((x) => x[0] === r) || [r, r])[1]

async function call(body) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (error) {
    let msg = 'No se pudo completar la acción.'
    try { const j = await error.context.json(); if (j?.error) msg = j.error } catch { /* sin detalle */ }
    throw new Error(msg)
  }
  if (data?.error) throw new Error(data.error)
  return data
}

function RoleChips({ value, onChange, disabled }) {
  return (
    <div className="chips" role="radiogroup" aria-label="Rol">
      {ROLES.map(([k, label]) => (
        <button type="button" key={k} role="radio" aria-checked={value === k} disabled={disabled} className={'chip' + (value === k ? ' on' : '')} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  )
}

function NewUser({ onDone, onCancel }) {
  const [f, setF] = useState({ full_name: '', email: '', password: '', role: 'mesero' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try { await call({ action: 'create', ...f }); onDone(`Usuario ${f.full_name} creado.`) }
    catch (err) { setError(err.message) }
    setBusy(false)
  }
  return (
    <form className="panel" onSubmit={submit}>
      <h3>Nuevo usuario</h3>
      <label>Nombre<input value={f.full_name} onChange={set('full_name')} required autoComplete="off" placeholder="Ej. María López" /></label>
      <label>Correo<input type="email" value={f.email} onChange={set('email')} required autoComplete="off" autoCapitalize="none" placeholder="maria@correo.com" /></label>
      <label>Contraseña<input value={f.password} onChange={set('password')} required minLength={6} autoComplete="off" autoCapitalize="none" placeholder="Mínimo 6 caracteres" /></label>
      <fieldset><legend>Rol</legend><RoleChips value={f.role} onChange={(role) => setF({ ...f, role })} /></fieldset>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button type="button" className="ghost" onClick={onCancel}>Cancelar</button>
        <button className="primary" disabled={busy}>{busy ? 'Creando…' : 'Crear usuario'}</button>
      </div>
    </form>
  )
}

function UserRow({ u, me, open, onToggle, onSaved, onError }) {
  const [pass, setPass] = useState('')
  const [busy, setBusy] = useState(false)
  const self = u.id === me
  async function save(patch, ok) {
    setBusy(true)
    try { await call({ action: 'update', id: u.id, ...patch }); setPass(''); onSaved(ok) }
    catch (err) { onError(err.message) }
    setBusy(false)
  }
  return (
    <li className={'urow' + (u.active ? '' : ' off')}>
      <button className="uhead" onClick={onToggle} aria-expanded={open}>
        <span><b>{u.full_name || '(sin nombre)'}</b><small>{u.email}</small></span>
        <span className="badge-role">{u.active ? roleLabel(u.role) : 'Desactivado'}</span>
      </button>
      {open && (
        <div className="uedit">
          <fieldset><legend>Rol</legend><RoleChips value={u.role} disabled={self || busy} onChange={(role) => save({ role }, 'Rol actualizado.')} /></fieldset>
          <label>Nueva contraseña
            <span className="row">
              <input value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Mínimo 6 caracteres" autoComplete="off" autoCapitalize="none" />
              <button className="primary sm" disabled={busy || pass.length < 6} onClick={() => save({ password: pass }, 'Contraseña cambiada.')}>Guardar</button>
            </span>
          </label>
          {self
            ? <p className="muted">Esta es tu cuenta de administrador.</p>
            : <button className={u.active ? 'danger' : 'primary'} disabled={busy} onClick={() => save({ active: !u.active }, u.active ? 'Usuario desactivado.' : 'Usuario activado.')}>{u.active ? 'Desactivar usuario' : 'Activar usuario'}</button>}
        </div>
      )}
    </li>
  )
}

export function Users({ me }) {
  const [users, setUsers] = useState(null)
  const [adding, setAdding] = useState(false)
  const [open, setOpen] = useState(null)
  const [msg, setMsg] = useState({ ok: '', err: '' })
  async function load() {
    try { setUsers((await call({ action: 'list' })).users) }
    catch (err) { setMsg({ ok: '', err: err.message }); setUsers([]) }
  }
  useEffect(() => { load() }, [])
  const done = (ok) => { setMsg({ ok, err: '' }); load() }
  return (
    <main>
      <div className="head-row"><h2 className="title">Usuarios</h2>{!adding && <button className="primary sm" onClick={() => { setAdding(true); setMsg({ ok: '', err: '' }) }}>+ Nuevo</button>}</div>
      {msg.ok && <p className="ok">{msg.ok}</p>}
      {msg.err && <p className="error">{msg.err}</p>}
      {adding && <NewUser onCancel={() => setAdding(false)} onDone={(m) => { setAdding(false); done(m) }} />}
      {!users ? <p className="muted">Cargando usuarios…</p> : (
        <ul className="ulist">
          {users.map((u) => <UserRow key={u.id} u={u} me={me} open={open === u.id} onToggle={() => setOpen(open === u.id ? null : u.id)} onSaved={done} onError={(err) => setMsg({ ok: '', err })} />)}
        </ul>
      )}
    </main>
  )
}

const catLabel = (c) => (c.name.includes(': ') ? c.name.split(': ')[1] : c.name)
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function NameForm({ label, initial = '', onSave, onCancel }) {
  const [v, setV] = useState(initial)
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onSave(v.trim()) }}>
      <label>{label}<input value={v} onChange={(e) => setV(e.target.value)} required autoFocus /></label>
      <div className="row"><button type="button" className="ghost" onClick={onCancel}>Cancelar</button><button className="primary">Guardar</button></div>
    </form>
  )
}

function NewCategory({ onSave, onCancel }) {
  const [name, setName] = useState('')
  const [station, setStation] = useState('cocina')
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name.trim(), station) }}>
      <label>Nombre del menú nuevo<input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Ej. Postres" /></label>
      <fieldset><legend>¿Quién lo prepara?</legend>
        <div className="chips">{[['cocina', 'Cocina'], ['barra', 'Barra']].map(([k, l]) => <button type="button" key={k} aria-pressed={station === k} className={'chip' + (station === k ? ' on' : '')} onClick={() => setStation(k)}>{l}</button>)}</div>
      </fieldset>
      <div className="row"><button type="button" className="ghost" onClick={onCancel}>Cancelar</button><button className="primary">Crear menú</button></div>
    </form>
  )
}

function NewProduct({ subs, onSave, onCancel }) {
  const [f, setF] = useState({ name: '', price: '', subcategory: subs[0] || null })
  return (
    <form className="panel" onSubmit={(e) => { e.preventDefault(); if (f.name.trim()) onSave({ name: f.name.trim(), base_price: Number(f.price), subcategory: f.subcategory }) }}>
      <label>Nombre del platillo<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></label>
      <label>Precio<input type="number" inputMode="decimal" min="0" step="0.5" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} required /></label>
      {subs.length > 0 && <fieldset><legend>Sección</legend><div className="chips">{subs.map((s) => <button type="button" key={s} aria-pressed={f.subcategory === s} className={'chip' + (f.subcategory === s ? ' on' : '')} onClick={() => setF({ ...f, subcategory: s })}>{s}</button>)}</div></fieldset>}
      <div className="row"><button type="button" className="ghost" onClick={onCancel}>Cancelar</button><button className="primary">Agregar</button></div>
    </form>
  )
}

export function MenuAdmin() {
  const [cats, setCats] = useState(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [msg, setMsg] = useState('')
  const [edit, setEdit] = useState(null)
  async function load() {
    const { data, error } = await supabase.from('categories').select('id,name,position,products(id,name,base_price,available,position,subcategory)').order('position')
    if (error) setMsg('No se pudo cargar el menú: ' + error.message)
    setCats((data || []).map((c) => ({ ...c, products: [...c.products].sort((a, b) => a.position - b.position) })))
  }
  useEffect(() => { load() }, [])

  async function patch(p, change) {
    setMsg('')
    setCats((cur) => cur.map((c) => ({ ...c, products: c.products.map((x) => (x.id === p.id ? { ...x, ...change } : x)) })))
    const { error } = await supabase.from('products').update(change).eq('id', p.id)
    if (error) { setMsg('No se pudo guardar: ' + error.message); load() }
  }
  function savePrice(p, raw) {
    const n = Number(raw)
    if (raw === '' || Number.isNaN(n) || n < 0) { setMsg('Escribe un precio válido.'); load(); return }
    if (n !== Number(p.base_price)) patch(p, { base_price: n })
  }

  async function write(query) {
    setMsg('')
    const { error } = await query
    if (error) setMsg('No se pudo guardar: ' + error.message)
    else { setEdit(null); await load() }
  }
  const nextPos = (list) => list.reduce((m, x) => Math.max(m, x.position), 0) + 1
  const renameCat = (c, name) => {
    const i = c.name.indexOf(': ')
    write(supabase.from('categories').update({ name: i < 0 ? name : c.name.slice(0, i + 2) + name }).eq('id', c.id))
  }
  const close = () => setEdit(null)

  if (!cats) return <p className="center">{msg || 'Cargando menú…'}</p>
  const search = q.trim()
  const shown = cats.map((c) => ({ ...c, products: search ? c.products.filter((p) => norm(p.name).includes(norm(search))) : c.products })).filter((c) => !search || c.products.length)
  return (
    <main>
      <h2 className="title">Menú y precios</h2>
      <p className="muted">Apaga un platillo cuando se acabe: deja de aparecer para los meseros al instante.</p>
      <input className="search" type="search" placeholder="Buscar platillo…" value={q} onChange={(e) => setQ(e.target.value)} />
      {msg && <p className="error">{msg}</p>}
      {edit === 'newcat'
        ? <NewCategory onCancel={close} onSave={(name, station) => write(supabase.from('categories').insert({ name, station, position: nextPos(cats) }))} />
        : <button className="primary add" onClick={() => setEdit('newcat')}>+ Nuevo menú</button>}
      {shown.map((c) => {
        const isOpen = search || open === c.id
        const off = c.products.filter((p) => !p.available).length
        return (
          <section key={c.id} className="mcat">
            <button className="mhead" onClick={() => setOpen(open === c.id ? null : c.id)} aria-expanded={!!isOpen}>
              <b>{catLabel(c)}</b>
              <span>{off > 0 && <em className="soldout">{off} agotado{off > 1 ? 's' : ''}</em>}<i>{isOpen ? '▴' : '▾'}</i></span>
            </button>
            {isOpen && !search && (
              edit === 'cat' + c.id ? <NameForm label="Nombre del menú" initial={catLabel(c)} onCancel={close} onSave={(n) => renameCat(c, n)} />
              : edit === 'new' + c.id ? <NewProduct subs={[...new Set(c.products.map((p) => p.subcategory).filter(Boolean))]} onCancel={close}
                  onSave={(p) => write(supabase.from('products').insert({ ...p, category_id: c.id, position: nextPos(c.products) }))} />
              : <div className="row tools"><button className="ghost" onClick={() => setEdit('cat' + c.id)}>✏️ Cambiar nombre</button><button className="primary" onClick={() => setEdit('new' + c.id)}>+ Platillo</button></div>
            )}
            {isOpen && (
              <ul className="mlist">
                {c.products.map((p) => (
                  <li key={p.id} className={p.available ? '' : 'off'}>
                    {edit === p.id
                      ? <NameForm label="Nombre del platillo" initial={p.name} onCancel={close} onSave={(name) => write(supabase.from('products').update({ name }).eq('id', p.id))} />
                      : <button className="mname" onClick={() => setEdit(p.id)} aria-label={`Cambiar nombre de ${p.name}`}><span>{p.name} ✏️</span>{p.subcategory && <small>{p.subcategory}</small>}</button>}
                    <label className="price">$<input key={p.base_price} type="number" inputMode="decimal" min="0" step="1" defaultValue={Number(p.base_price)} onBlur={(e) => savePrice(p, e.target.value)} aria-label={`Precio de ${p.name}`} /></label>
                    <button className={'switch' + (p.available ? ' on' : '')} role="switch" aria-checked={p.available} aria-label={p.available ? `Marcar ${p.name} como agotado` : `Marcar ${p.name} como disponible`} onClick={() => patch(p, { available: !p.available })}>
                      <span>{p.available ? 'Hay' : 'Agotado'}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </main>
  )
}
