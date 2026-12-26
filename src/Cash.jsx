import { useEffect, useState } from 'react'
import { supabase } from './supabase'

const money = (n) => '$' + Number(n || 0).toLocaleString('es-MX', { maximumFractionDigits: 2 })
const date = (d) => new Date(d).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const num = { type: 'number', inputMode: 'decimal', min: '0', step: '0.5' }

export function PaySheet({ orderId, name, onClose, onPaid }) {
  const [items, setItems] = useState(null)
  const [tip, setTip] = useState('')
  const [got, setGot] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function load() {
    const { data, error } = await supabase.from('order_items').select('id,product_name,quantity,unit_price,status').eq('order_id', orderId).neq('status', 'cancelado').order('created_at')
    if (error) setError('No se pudo cargar la cuenta: ' + error.message)
    else setItems(data)
  }
  useEffect(() => { load() }, [])
  const total = (items || []).reduce((s, i) => s + i.quantity * Number(i.unit_price), 0)
  const due = total + Number(tip || 0)
  const change = Number(got || 0) - due
  const waiting = (items || []).filter((i) => i.status === 'pendiente' || i.status === 'preparando').length

  async function pay() {
    setBusy(true); setError('')
    const { error } = await supabase.rpc('cobrar', { p_order: orderId, p_total: total, p_tip: Number(tip || 0) })
    setBusy(false)
    if (error) { setError(error.message); load() }
    else onPaid()
  }

  return (
    <div className="sheet-bg" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><h2>Cobrar · {name}</h2><button className="x" onClick={onClose} aria-label="Cerrar">✕</button></div>
        {!items ? <p className="muted">Cargando cuenta…</p> : (
          <>
            <div>{items.map((i) => <div className="line" key={i.id}><span>{i.quantity}× {i.product_name}</span><b>{money(i.quantity * i.unit_price)}</b></div>)}</div>
            <div className="total"><span>Cuenta</span><b>{money(total)}</b></div>
            {waiting > 0 && <p className="note">Hay platillos sin terminar en cocina. Seguirán en la pantalla de cocina.</p>}
            <label>Propina (opcional)<input {...num} value={tip} onChange={(e) => setTip(e.target.value)} placeholder="0" /></label>
            <label>Efectivo recibido<input {...num} value={got} onChange={(e) => setGot(e.target.value)} placeholder={String(due)} /></label>
            <div className="total"><span>Total a cobrar</span><b>{money(due)}</b></div>
            {got !== '' && <p className={change < 0 ? 'error' : 'ok'}>{change < 0 ? `Faltan ${money(-change)}` : `Cambio: ${money(change)}`}</p>}
          </>
        )}
        {error && <p className="error">{error}</p>}
        <button className="primary" disabled={busy || !total || (got !== '' && change < 0)} onClick={pay}>{busy ? 'Cobrando…' : `Cobrar ${money(due)} en efectivo`}</button>
      </div>
    </div>
  )
}

function Totals({ rows }) {
  return <div>{rows.map(([k, v]) => <div className="line" key={k}><span>{k}</span><b>{v}</b></div>)}</div>
}
const Tips = ({ list }) => list?.length ? <><h3>Propinas por mesero</h3><Totals rows={list.map((w) => [w.name, money(w.tips)])} /></> : null

export function Cash({ admin }) {
  const [data, setData] = useState(null)
  const [amount, setAmount] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [paying, setPaying] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function load() {
    const [open, sum, orders, past] = await Promise.all([
      supabase.from('cash_sessions').select('*').is('closed_at', null).maybeSingle(),
      supabase.rpc('resumen_caja'),
      supabase.from('orders').select('id,folio,dining_tables(name),order_items(quantity,unit_price,status)').eq('status', 'abierta').order('created_at'),
      supabase.from('cash_sessions').select('*').not('closed_at', 'is', null).order('closed_at', { ascending: false }).limit(admin ? 60 : 1),
    ])
    const bad = open.error || sum.error || orders.error || past.error
    if (bad) { setError('No se pudo cargar la caja: ' + bad.message); return }
    setData({ open: open.data, sum: sum.data, orders: orders.data, past: past.data })
  }
  useEffect(() => {
    load()
    const poll = setInterval(load, 20000)
    return () => clearInterval(poll)
  }, [])

  async function run(fn, args) {
    setBusy(true); setError('')
    const { error } = await supabase.rpc(fn, args)
    if (error) setError(error.message)
    else { setAmount(''); setConfirm(false) }
    await load()
    setBusy(false)
  }

  if (!data) return <p className="center">{error || 'Cargando caja…'}</p>
  const { open, sum, orders, past } = data
  const expected = Number(open?.opening_cash || 0) + Number(sum.sales) + Number(sum.tips)
  const accounts = orders.map((o) => ({ ...o, total: o.order_items.filter((i) => i.status !== 'cancelado').reduce((s, i) => s + i.quantity * i.unit_price, 0) })).filter((o) => o.total > 0)

  return (
    <main>
      <h2 className="title">Caja</h2>
      {error && <p className="error">{error}</p>}

      <h3>Por cobrar</h3>
      {!accounts.length && <p className="muted">No hay cuentas abiertas.</p>}
      <ul className="ulist gap">
        {accounts.map((o) => (
          <li key={o.id} className="urow"><button className="uhead" onClick={() => setPaying(o)}>
            <span><b>{o.dining_tables?.name || 'Sin mesa'}</b><small>#{o.folio}</small></span><span className="badge-role">Cobrar {money(o.total)}</span>
          </button></li>
        ))}
      </ul>

      {!open ? (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); run('abrir_caja', { p_fondo: Number(amount) }) }}>
          <h3>Abrir caja</h3>
          <label>Fondo inicial<input {...num} value={amount} onChange={(e) => setAmount(e.target.value)} required /></label>
          <button className="primary" disabled={busy}>Abrir caja</button>
        </form>
      ) : (
        <form className="panel" onSubmit={(e) => { e.preventDefault(); if (confirm) run('cerrar_caja', { p_contado: Number(amount) }); else setConfirm(true) }}>
          <h3>Corte de caja</h3>
          <p className="muted">Abierta desde {date(open.opened_at)}</p>
          <Totals rows={[['Fondo inicial', money(open.opening_cash)], [`Ventas (${sum.count} cuentas)`, money(sum.sales)], ['Propinas', money(sum.tips)], ['Debe haber en caja', money(expected)]]} />
          <Tips list={sum.by_waiter} />
          <label>Efectivo contado<input {...num} value={amount} onChange={(e) => { setAmount(e.target.value); setConfirm(false) }} required /></label>
          {amount !== '' && <p className={Number(amount) === expected ? 'ok' : 'error'}>Diferencia: {money(Number(amount) - expected)}</p>}
          {confirm && <p className="note">Al cerrar ya no se puede modificar este corte.</p>}
          <button className={confirm ? 'danger' : 'primary'} disabled={busy}>{confirm ? 'Confirmar y cerrar caja' : 'Cerrar caja'}</button>
        </form>
      )}

      {past.length > 0 && <h3>{admin ? 'Cortes anteriores' : 'Último corte'}</h3>}
      {past.map((s) => (
        <details key={s.id} className="panel">
          <summary>{date(s.closed_at)} · Ventas {money(s.sales)}</summary>
          <Totals rows={[['Abierta', date(s.opened_at)], ['Fondo inicial', money(s.opening_cash)], ['Ventas', money(s.sales)], ['Propinas', money(s.tips)], ['Debía haber', money(s.expected_cash)], ['Contado', money(s.counted_cash)], ['Diferencia', money(s.counted_cash - s.expected_cash)]]} />
          <Tips list={s.tips_by_waiter} />
        </details>
      ))}
      {paying && <PaySheet orderId={paying.id} name={paying.dining_tables?.name || 'Sin mesa'} onClose={() => setPaying(null)} onPaid={() => { setPaying(null); load() }} />}
    </main>
  )
}
