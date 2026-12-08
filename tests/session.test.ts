// Rodar: bun test
import { describe, expect, test } from 'bun:test'
import { EXPIRED_MSG, createSessionGuard } from '../src/lib/session'

/** Banco de mentira: só o token em `valid` é aceito; os outros recebem o mesmo erro do Supabase. */
function setup(opts: { relogin?: string | null; admin?: boolean } = {}) {
  const valid = new Set<string>(['novo'])
  let asked = 0
  const used: string[] = []
  const guard = createSessionGuard({
    isExpired: async (t) => !valid.has(t),
    askRelogin: async () => { asked++; return opts.relogin === undefined ? 'novo' : opts.relogin },
  })
  const save = async (t: string) => {
    used.push(t)
    if (!valid.has(t) || opts.admin === false) return { data: null, error: { message: 'apenas administradores' } }
    return { data: 'salvo', error: null }
  }
  return { guard, save, used, asked: () => asked }
}

describe('sessão expirada', () => {
  test('pede a senha e repete a operação com o token novo', async () => {
    const s = setup()
    const r = await s.guard.run('velho', s.save)
    expect(r.data).toBe('salvo')
    expect(s.asked()).toBe(1)
    expect(s.used).toEqual(['velho', 'novo'])
  })

  test('chamadas seguintes com o token antigo já usam o novo, sem perguntar de novo', async () => {
    const s = setup()
    await s.guard.run('velho', s.save)
    await s.guard.run('velho', s.save)
    expect(s.asked()).toBe(1)
    expect(s.used).toEqual(['velho', 'novo', 'novo'])
    expect(s.guard.current('velho')).toBe('novo')
  })

  test('sem permissão de verdade (sessão válida) não pede senha', async () => {
    const s = setup({ admin: false })
    const r = await s.guard.run('novo', s.save)
    expect(r.error?.message).toBe('apenas administradores')
    expect(s.asked()).toBe(0)
  })

  test('cancelar devolve a mensagem de sessão expirada', async () => {
    const s = setup({ relogin: null })
    const r = await s.guard.run('velho', s.save)
    expect(r.error?.message).toBe(EXPIRED_MSG)
    expect(s.used).toEqual(['velho'])
  })

  test('outros erros passam direto', async () => {
    const s = setup()
    const r = await s.guard.run('velho', async () => ({ data: null, error: { message: 'item não encontrado' } }))
    expect(r.error?.message).toBe('item não encontrado')
    expect(s.asked()).toBe(0)
  })

  test('várias chamadas ao mesmo tempo compartilham um único pedido de senha', async () => {
    let asked = 0
    let release!: (t: string) => void
    const guard = createSessionGuard({
      isExpired: async () => true,
      askRelogin: () => { asked++; return new Promise<string>((res) => { release = res }) },
    })
    const call = async (t: string) => (t === 'novo' ? { data: t, error: null } : { data: null, error: { message: 'sessão inválida' } })
    const both = Promise.all([guard.run('velho', call), guard.run('velho', call)])
    await new Promise((r) => setTimeout(r, 10))
    release('novo')
    expect((await both).map((r) => r.data)).toEqual(['novo', 'novo'])
    expect(asked).toBe(1)
  })
})
