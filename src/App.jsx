import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const money = (n) => '$' + Number(n).toFixed(0)
const byPos = (a, b) => a.position - b.position
const catLabel = (c) => (c.name.includes(': ') ? c.name.split(': ')[1] : c.name)
const MENU = 'id,name,station,position,products(id,name,description,base_price,available,position,subcategory,option_groups(id,name,min_select,max_select,position,options(id,name,price_delta,available,position)))'

function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError('Correo o contraseña incorrectos.')
    setBusy(false)
  }
  return (
    <form className="login" onSubmit={submit}>
      <h1>La Estación</h1>
      <p className="muted">Comandas</p>
      <label>Correo<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" /></label>
      <label>Contraseña<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" /></label>
      {error && <p className="error">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar'}</button>
    </form>
  )
}

const ICONS = ['🍳', '🍣', '🥗', '🍔', '🍟', '☕']
const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function OptionPicker({ product, station, onAdd, onClose }) {
  const groups = [...product.option_groups].sort(byPos)
  const [step, setStep] = useState(0)
  const [sel, setSel] = useState({})
  const [qty, setQty] = useState(1)
  const [notes, setNotes] = useState('')
  const g = groups[step]
  const count = (x) => (sel[x.id] || []).length
  const chosen = groups.flatMap((x) => (sel[x.id] || []).map((id) => ({ ...x.options.find((o) => o.id === id), group: x.name })))
  const unit = Number(product.base_price) + chosen.reduce((s, o) => s + Number(o.price_delta), 0)
  const rule = (x) => (x.min_select === 0 ? `Opcional, hasta ${x.max_select}` : x.min_select === x.max_select ? `Elige ${x.max_select}` : `Elige de ${x.min_select} a ${x.max_select}`)

  function pick(x, id) {
    const cur = sel[x.id] || []
    if (x.max_select === 1) { setSel({ ...sel, [x.id]: [id] }); setStep(step + 1); return }
    if (cur.includes(id)) setSel({ ...sel, [x.id]: cur.filter((v) => v !== id) })
    else if (cur.length < x.max_select) setSel({ ...sel, [x.id]: [...cur, id] })
  }

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          {step > 0 ? <button className="x" onClick={() => setStep(step - 1)} aria-label="Paso anterior">‹</button> : <span className="x" />}
          <h2>{product.name}</h2>
          <button className="x" onClick={onClose} aria-label="Cerrar">✕</button>
        </div>
        <div className="progress"><i style={{ width: `${((step + 1) / (groups.length + 1)) * 100}%` }} /></div>
        {g ? (
          <>
            <div><h3>{g.name}</h3><p className="muted">{rule(g)}{g.max_select > 1 && ` · ${count(g)} de ${g.max_select}`}</p></div>
            <div className="opts">
              {[...g.options].sort(byPos).filter((o) => o.available).map((o) => {
                const on = (sel[g.id] || []).includes(o.id)
                return (
                  <button key={o.id} className={'opt' + (on ? ' on' : '')} onClick={() => pick(g, o.id)}>
                    <span>{o.name}</span>{Number(o.price_delta) > 0 && <b>+{money(o.price_delta)}</b>}{on && <span>✓</span>}
                  </button>
                )
              })}
            </div>
            {(g.max_select > 1 || g.min_select === 0) && (
              <button className="primary" disabled={count(g) < g.min_select} onClick={() => setStep(step + 1)}>
                {count(g) < g.min_select ? `Elige ${g.min_select - count(g)} más` : count(g) ? 'Siguiente' : 'Omitir'}
              </button>
            )}
          </>
        ) : (
          <>
            <h3>Resumen</h3>
            {groups.map((x, i) => (
              <button key={x.id} className="sum" onClick={() => setStep(i)}>
                <span><b>{x.name}:</b> {(sel[x.id] || []).map((id) => x.options.find((o) => o.id === id).name).join(', ') || 'Ninguno'}</span>
                <span className="link">Cambiar</span>
              </button>
            ))}
            <label>Notas para cocina<input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Ej. sin cebolla" /></label>
            <div className="row">
              <div className="qty"><button onClick={() => setQty(Math.max(1, qty - 1))}>−</button><b>{qty}</b><button onClick={() => setQty(qty + 1)}>+</button></div>
              <button className="primary" onClick={() => onAdd({ product, station, unit, qty, notes, chosen })}>Agregar · {money(unit * qty)}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function TableOrder({ menu, table, onBack, onSent }) {
  const [catId, setCatId] = useState(null)
  const [sub, setSub] = useState(null)
  const [q, setQ] = useState('')
  const [picking, setPicking] = useState(null)
  const [cart, setCart] = useState([])
  const [sheet, setSheet] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const cat = menu.find((c) => c.id === catId)
  const sorted = cat ? [...cat.products].sort(byPos) : []
  const subs = [...new Set(sorted.map((p) => p.subcategory).filter(Boolean))]
  const curSub = subs.includes(sub) ? sub : subs[0]
  const products = sorted.filter((p) => !subs.length || p.subcategory === curSub)
  const results = q.trim() ? menu.flatMap((c) => c.products.filter((p) => norm(p.name).includes(norm(q))).sort(byPos).map((p) => ({ p, c }))) : null
  const sent = (table.order?.order_items || []).filter((i) => i.status !== 'cancelado')
  const total = cart.reduce((s, l) => s + l.unit * l.qty, 0)
  const units = cart.reduce((s, l) => s + l.qty, 0)
  const inCart = (p) => cart.filter((l) => l.product.id === p.id).reduce((s, l) => s + l.qty, 0)

  function add(line) {
    setCart((c) => {
      const same = c.find((l) => !line.chosen.length && !line.notes && !l.chosen.length && !l.notes && l.product.id === line.product.id)
      return same ? c.map((l) => (l === same ? { ...l, qty: l.qty + line.qty } : l)) : [...c, { ...line, key: crypto.randomUUID() }]
    })
    setPicking(null)
  }
  const tap = (p, c) => (p.option_groups.length ? setPicking({ product: p, station: c.station }) : add({ product: p, station: c.station, unit: Number(p.base_price), qty: 1, notes: '', chosen: [] }))
  const setQty = (key, d) => setCart((c) => c.map((l) => (l.key === key ? { ...l, qty: l.qty + d } : l)).filter((l) => l.qty > 0))
  const row = (p, c, extra) => (
    <li key={p.id}>
      <button disabled={!p.available} onClick={() => tap(p, c)}>
        <span className="pname">{p.name}{!p.available && ' (agotado)'}<small>{extra || (p.option_groups.length ? 'Elegir opciones' : '')}</small></span>
        <span className="pprice">{money(p.base_price)}</span>
        <span className={'badge' + (inCart(p) ? ' on' : '')}>{inCart(p) || '+'}</span>
      </button>
    </li>
  )

  async function send() {
    setBusy(true); setError('')
    const orderId = table.order?.id ?? crypto.randomUUID()
    const items = cart.map((l) => ({ id: crypto.randomUUID(), order_id: orderId, product_id: l.product.id, product_name: l.product.name, unit_price: l.unit, quantity: l.qty, notes: l.notes || null, station: l.station }))
    const opts = cart.flatMap((l, i) => l.chosen.map((o) => ({ order_item_id: items[i].id, option_id: o.id, group_name: o.group, option_name: o.name, price_delta: o.price_delta })))
    let error = null
    if (!table.order) ({ error } = await supabase.from('orders').insert({ id: orderId, table_id: table.id }))
    if (!error) ({ error } = await supabase.from('order_items').insert(items))
    if (!error && opts.length) ({ error } = await supabase.from('order_item_options').insert(opts))
    setBusy(false)
    error ? setError('No se pudo enviar: ' + error.message) : onSent()
  }

  return (
    <>
      <header className="top">
        {cat && !results
          ? <button className="back" onClick={() => setCatId(null)}>‹ Categorías</button>
          : <button className="back" onClick={onBack} aria-label="Volver a mesas">‹ Mesas</button>}
        <b>{table.name}</b>
      </header>
      <main>
        <input className="search" type="search" placeholder="Buscar platillo…" value={q} onChange={(e) => setQ(e.target.value)} />
        {results ? (
          <ul className="products">{results.length ? results.map(({ p, c }) => row(p, c, catLabel(c))) : <p className="muted">No hay platillos con ese nombre.</p>}</ul>
        ) : !cat ? (
          <div className="cards">
            {menu.map((c, i) => (
              <button key={c.id} className="card" onClick={() => { setCatId(c.id); setSub(null) }}>
                <span className="ico">{ICONS[i] || '🍽️'}</span><b>{catLabel(c)}</b>
              </button>
            ))}
          </div>
        ) : (
          <>
            <h2 className="title">{catLabel(cat)}</h2>
            {subs.length > 1 && <nav className="subs">{subs.map((s) => <button key={s} className={s === curSub ? 'on' : ''} onClick={() => setSub(s)}>{s}</button>)}</nav>}
            <ul className="products">{products.map((p) => row(p, cat))}</ul>
          </>
        )}
      </main>
      {cart.length > 0 && <footer className="bar"><button className="primary" onClick={() => setSheet(true)}>Ver comanda · {units} · {money(total)}</button></footer>}
      {sheet && (
        <div className="sheet-bg" onClick={() => setSheet(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><h2>Comanda · {table.name}</h2><button className="x" onClick={() => setSheet(false)} aria-label="Cerrar">✕</button></div>
            {cart.map((l) => (
              <div className="line" key={l.key}>
                <div>
                  <b>{l.product.name}</b>
                  {l.chosen.length > 0 && <p className="muted">{l.chosen.map((o) => o.name).join(', ')}</p>}
                  {l.notes && <p className="muted">“{l.notes}”</p>}
                </div>
                <div className="right">
                  <b>{money(l.unit * l.qty)}</b>
                  <div className="qty sm"><button onClick={() => setQty(l.key, -1)}>−</button><b>{l.qty}</b><button onClick={() => setQty(l.key, 1)}>+</button></div>
                </div>
              </div>
            ))}
            {sent.length > 0 && <p className="muted">Ya enviado a esta mesa: {sent.reduce((s, i) => s + i.quantity, 0)} platillos</p>}
            {error && <p className="error">{error}</p>}
            <button className="primary" disabled={busy || !cart.length} onClick={send}>{busy ? 'Enviando…' : `Enviar a cocina · ${money(total)}`}</button>
          </div>
        </div>
      )}
      {picking && <OptionPicker {...picking} onAdd={add} onClose={() => setPicking(null)} />}
    </>
  )
}

function Tables({ onPick, toast }) {
  const [tables, setTables] = useState([])
  const [orders, setOrders] = useState([])
  async function load() {
    const [t, o] = await Promise.all([
      supabase.from('dining_tables').select('id,name').eq('active', true),
      supabase.from('orders').select('id,table_id,order_items(product_name,quantity,unit_price,status)').eq('status', 'abierta'),
    ])
    setTables((t.data || []).sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })))
    setOrders(o.data || [])
  }
  useEffect(() => {
    load()
    const ch = supabase.channel('mesas')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [])
  return (
    <main>
      <h2 className="title">¿Qué mesa vas a atender?</h2>
      {toast && <p className="ok">{toast}</p>}
      <div className="tables">
        {tables.map((t) => {
          const order = orders.find((o) => o.table_id === t.id)
          const live = (order?.order_items || []).filter((i) => i.status !== 'cancelado')
          const sum = live.reduce((s, i) => s + i.quantity * i.unit_price, 0)
          return (
            <button key={t.id} className={'tile' + (order ? ' busy' : '')} onClick={() => onPick({ id: t.id, name: t.name, order })}>
              <b>{t.name}</b>
              <span>{order ? `Ocupada · ${money(sum)}` : 'Libre'}</span>
            </button>
          )
        })}
      </div>
    </main>
  )
}

function Waiter() {
  const [menu, setMenu] = useState(null)
  const [table, setTable] = useState(null)
  const [toast, setToast] = useState('')
  useEffect(() => { supabase.from('categories').select(MENU).eq('active', true).order('position').then(({ data }) => setMenu(data || [])) }, [])
  if (!menu) return <p className="center">Cargando menú…</p>
  return table
    ? <TableOrder menu={menu} table={table} onBack={() => setTable(null)} onSent={() => { setTable(null); setToast('Comanda enviada a cocina.') }} />
    : <Tables toast={toast} onPick={(t) => { setToast(''); setTable(t) }} />
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [profile, setProfile] = useState(null)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) return setProfile(null)
    supabase.from('profiles').select('full_name,role,active').eq('id', session.user.id).single().then(({ data }) => setProfile(data))
  }, [session])

  if (session === undefined) return <p className="center">Cargando…</p>
  if (!session) return <Login />
  if (!profile) return <p className="center">Cargando perfil…</p>
  const canOrder = profile.active && ['mesero', 'caja', 'admin'].includes(profile.role)
  return (
    <>
      {canOrder
        ? <Waiter />
        : <p className="center">{profile.active ? 'La pantalla de cocina llega en la siguiente parte.' : 'Tu usuario está desactivado. Habla con el administrador.'}</p>}
      <button className="signout" onClick={() => supabase.auth.signOut()}>Salir · {profile.full_name || session.user.email}</button>
    </>
  )
}
