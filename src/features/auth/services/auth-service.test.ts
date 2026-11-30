import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('auth service role mapping', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.restoreAllMocks()
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    vi.stubEnv('VITE_DATA_SOURCE', 'api')
  })

  it('grants librarians the same application role as administrators', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        token: 'test-token',
        expira: '2026-11-30T12:00:00Z',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 2,
        nombreCompleto: 'Pedrito',
        correo: 'pedrito@example.com',
        rol: 'Librarian',
        estado: 'Active',
        fechaCreacion: '2026-11-01T12:00:00Z',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { loginUser } = await import('./auth-service')

    const user = await loginUser({ email: 'pedrito@example.com', password: 'password' })

    expect(user).toMatchObject({
      name: 'Pedrito',
      role: 'admin',
      backendRole: 'Librarian',
    })
  })

  it('maps the numeric librarian role to staff access', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        token: 'test-token',
        expira: '2026-11-30T12:00:00Z',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 2,
        nombreCompleto: 'Pedrito',
        correo: 'pedrito@example.com',
        rol: 1,
        estado: 'Active',
        fechaCreacion: '2026-11-01T12:00:00Z',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { loginUser } = await import('./auth-service')

    await expect(loginUser({ email: 'pedrito@example.com', password: 'password' }))
      .resolves.toMatchObject({ role: 'admin', backendRole: 'Librarian' })
  })

  it('registers new public accounts with the reader role code', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({
        token: 'test-token',
        expira: '2026-11-30T12:00:00Z',
      }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        id: 4,
        nombreCompleto: 'Jaime',
        correo: 'jaime@example.invalid',
        rol: 3,
        estado: 'Active',
        fechaCreacion: '2026-11-29T12:00:00Z',
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { registerUser } = await import('./auth-service')

    await registerUser({
      name: 'Jaime',
      email: 'jaime@example.invalid',
      password: 'TestPassword#1',
    })

    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      nombreCompleto: 'Jaime',
      correo: 'jaime@example.invalid',
      contrasena: 'TestPassword#1',
      rol: 3,
    })
  })
})
