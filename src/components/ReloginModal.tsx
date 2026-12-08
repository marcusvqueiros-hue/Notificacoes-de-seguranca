import { useState, type FormEvent } from 'react'
import * as api from '../lib/data'
import { useRelogin } from '../lib/session'
import { useStore } from '../lib/store'
import { Field, Modal } from './ui'

/** Janela de "sessão expirada": pede a senha por cima da tela atual; o que estava sendo feito continua depois. */
export function ReloginModal() {
  const done = useRelogin((s) => s.done)
  return (
    <Modal open={!!done} onClose={() => done?.(null)} title="Sua sessão expirou">
      {done && <ReloginForm done={done} />}
    </Modal>
  )
}

function ReloginForm({ done }: { done: (token: string | null) => void }) {
  const session = useStore((s) => s.session)!
  const renew = useStore((s) => s.renewSession)
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const next = await api.login(session.username, pass)
      if (!next) { setErr('Senha incorreta.'); return }
      renew(next, pass)
      done(next.mustChange ? null : next.token)
    } catch (ex) {
      setErr((ex as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-sm text-muted">
        Digite a senha de <b className="text-ink">{session.username}</b> para continuar. O que você preencheu está guardado.
      </p>
      <Field label="Senha">
        <input type="password" autoComplete="current-password" required className="input" value={pass} onChange={(e) => setPass(e.target.value)} />
      </Field>
      {err && <p role="alert" className="text-xs text-bad-ink">{err}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={() => done(null)}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? 'Entrando…' : 'Entrar e continuar'}</button>
      </div>
    </form>
  )
}
