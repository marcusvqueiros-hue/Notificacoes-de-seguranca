/**
 * Sessão expirada (o banco encerra 12 h depois do login): em vez de a operação falhar com "apenas administradores",
 * pedimos a senha de novo por cima da tela e repetimos a chamada com o token novo, sem perder o que está no formulário.
 */
import { create } from 'zustand'

export const EXPIRED_MSG = 'Sessão expirada. Entre novamente para continuar.'

/** Mensagens que o banco devolve quando não reconhece o token ("apenas administradores" também vale para falta de permissão real). */
const AUTH_ERROR = /sessão inválida|apenas administradores/i

type Res = { data: unknown; error: { message: string } | null }

export function createSessionGuard(deps: {
  /** o banco ainda reconhece este token? */
  isExpired: (token: string) => Promise<boolean>
  /** pede a senha; devolve o token novo ou null se a pessoa cancelar */
  askRelogin: () => Promise<string | null>
}) {
  // token antigo -> novo: telas abertas continuam com o antigo em mãos, e assim nada precisa ser remontado
  const renewed = new Map<string, string>()
  let pending: Promise<string | null> | null = null

  const current = (token: string) => {
    let t = token
    while (renewed.has(t)) t = renewed.get(t)!
    return t
  }

  async function run<R extends Res>(token: string, call: (token: string) => PromiseLike<R>): Promise<R> {
    const used = current(token)
    const res = await call(used)
    const msg = res.error?.message
    if (!msg || !AUTH_ERROR.test(msg)) return res
    // outra chamada pode ter renovado a sessão enquanto esta esperava
    if (current(used) !== used) return call(current(used))
    if (!/sessão inválida/i.test(msg) && !(await deps.isExpired(used))) return res
    if (current(used) !== used) return call(current(used))
    pending ??= deps.askRelogin().finally(() => { pending = null })
    const fresh = await pending
    if (!fresh) return { ...res, data: null, error: { ...res.error, message: EXPIRED_MSG } }
    if (fresh !== used) renewed.set(used, fresh)
    return call(fresh)
  }

  return { run, current }
}

/** Pedido de senha em aberto: o componente ReloginModal mostra a janela enquanto `done` existir. */
export const useRelogin = create<{ done: ((token: string | null) => void) | null }>(() => ({ done: null }))

export const askRelogin = () =>
  new Promise<string | null>((resolve) => {
    useRelogin.setState({ done: (token) => { useRelogin.setState({ done: null }); resolve(token) } })
  })
