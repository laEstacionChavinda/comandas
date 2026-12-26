import { useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'

const SEL =
  'id,order_id,product_name,quantity,notes,station,status,created_at,' +
  'order_item_options(group_name,option_name),' +
  'orders!inner(folio,status,notes,created_at,dining_tables(name),profiles(full_name))'

const mins = (t, now) => Math.max(0, Math.floor((now - new Date(t)) / 60000))
const NEXT = { pendiente: ['preparando', 'Preparar'], preparando: ['listo', 'Listo'], listo: ['entregado', 'Entregado'] }
const STATIONS = [['todo', 'Todo'], ['cocina', 'Cocina'], ['barra', 'Barra']]

function beep() {
  try {
    const C = window.AudioContext || window.webkitAudioContext
    const ctx = new C()
    ;[0, 0.22].forEach((t, i) => {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.frequency.value = i ? 988 : 784
      g.gain.setValueAtTime(0.25, ctx.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.2)
      o.connect(g); g.connect(ctx.destination)
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2)
    })
    setTimeout(() => ctx.close(), 800)
  } catch { /* el navegador puede bloquear el sonido */ }
}

export function Kitchen() {
  const [items, setItems] = useState(null)
  const [tab, setTab] = useState('pendientes')
  const [station, setStation] = useState('todo')
  const [sound, setSound] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [error, setError] = useState('')
  const soundRef = useRef(false)
  const lastBeep = useRef(0)
  soundRef.current = sound

  async function load() {
    const { data, error } = await supabase
      .from('order_items').select(SEL)
      .in('status', ['pendiente', 'preparando', 'listo'])
      .neq('orders.status', 'cancelada')
      .order('created_at')
    if (error) setError('No se pudieron cargar los pedidos: ' + error.message)
    else { setError(''); setItems(data || []) }
  }

  useEffect(() => {
    load()
    const ch = supabase.channel('cocina')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, (p) => {
        if (p.eventType === 'INSERT' && soundRef.current && Date.now() - lastBeep.current > 1500) { lastBeep.current = Date.now(); beep() }
        load()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, load)
      .subscribe()
    const tick = setInterval(() => setNow(Date.now()), 30000)
    const poll = setInterval(load, 60000) // respaldo por si se cae la conexión en vivo
    return () => { supabase.removeChannel(ch); clearInterval(tick); clearInterval(poll) }
  }, [])

  async function setStatus(ids, status) {
    setItems((cur) => cur.map((i) => (ids.includes(i.id) ? { ...i, status } : i)))
    const { error } = await supabase.from('order_items').update({ status }).in('id', ids)
    if (error) setError('No se pudo actualizar: ' + error.message)
    load()
  }

  if (!items) return <p className="center">{error || 'Cargando pedidos…'}</p>

  const inTab = (i) => (tab === 'pendientes' ? i.status !== 'listo' : i.status === 'listo')
  const visible = items.filter((i) => inTab(i) && (station === 'todo' || i.station === station))
  const groups = []
  for (const i of visible) {
    let g = groups.find((x) => x.id === i.order_id)
    if (!g) { g = { id: i.order_id, order: i.orders, items: [] }; groups.push(g) }
    g.items.push(i)
  }
  const count = (t) => items.filter((i) => (t === 'pendientes' ? i.status !== 'listo' : i.status === 'listo') && (station === 'todo' || i.station === station)).reduce((s, i) => s + i.quantity, 0)

  return (
    <main className="wide">
      <div className="kbar">
        <div className="seg">
          {['pendientes', 'listos'].map((t) => (
            <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
              {t === 'pendientes' ? 'Por preparar' : 'Listos'} <span className="count">{count(t)}</span>
            </button>
          ))}
        </div>
        <button className={'bell' + (sound ? ' on' : '')} onClick={() => { setSound(!sound); if (!sound) beep() }} aria-pressed={sound}>
          {sound ? '🔔 Sonido activado' : '🔕 Activar sonido'}
        </button>
      </div>
      <nav className="subs">
        {STATIONS.map(([k, label]) => <button key={k} className={station === k ? 'on' : ''} onClick={() => setStation(k)}>{label}</button>)}
      </nav>
      {error && <p className="error">{error}</p>}
      {!groups.length && <p className="empty">{tab === 'pendientes' ? 'No hay pedidos pendientes. 🎉' : 'No hay platillos esperando ser entregados.'}</p>}
      <div className="tickets">
        {groups.map((g) => {
          const age = mins(g.order.created_at, now)
          const tone = tab === 'pendientes' ? (age >= 15 ? 'late' : age >= 8 ? 'warn' : '') : 'done'
          const nextAll = tab === 'pendientes' ? ['listo', 'Todo listo'] : ['entregado', 'Todo entregado']
          return (
            <section key={g.id} className={'ticket ' + tone}>
              <header>
                <div>
                  <b>{g.order.dining_tables?.name || 'Sin mesa'}</b>
                  <small>#{g.order.folio}{g.order.profiles?.full_name ? ` · ${g.order.profiles.full_name}` : ''}</small>
                </div>
                <span className="age">{age < 1 ? 'Ahora' : `${age} min`}</span>
              </header>
              {g.order.notes && <p className="note">“{g.order.notes}”</p>}
              <ul>
                {g.items.map((i) => {
                  const opts = i.order_item_options || []
                  return (
                    <li key={i.id} className={i.status}>
                      <div className="what">
                        <b>{i.quantity}× {i.product_name}</b>
                        {i.station === 'barra' && <span className="tag">Barra</span>}
                        {opts.length > 0 && <small>{opts.map((o) => o.option_name).join(' · ')}</small>}
                        {i.notes && <small className="note">“{i.notes}”</small>}
                      </div>
                      <button className={'step ' + i.status} onClick={() => setStatus([i.id], NEXT[i.status][0])}>{NEXT[i.status][1]}</button>
                    </li>
                  )
                })}
              </ul>
              {g.items.length > 1 && (
                <button className="primary all" onClick={() => setStatus(g.items.map((i) => i.id), nextAll[0])}>{nextAll[1]}</button>
              )}
            </section>
          )
        })}
      </div>
    </main>
  )
}
