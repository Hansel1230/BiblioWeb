import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ACCESS_TOKEN_KEY, TOKEN_EXPIRATION_KEY, saveAccessToken } from '../auth/session'

describe('api client', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.restoreAllMocks()
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    vi.stubEnv('VITE_API_TIMEOUT_MS', '10')
    window.localStorage.clear()
  })

  it('sends the Bearer token and accepts 204 responses', async () => {
    saveAccessToken('access-token', new Date(Date.now() + 60_000).toISOString())
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const { apiPostWithoutBody } = await import('./client')

    await expect(apiPostWithoutBody<void>('/api/auth/logout')).resolves.toBeUndefined()

    const request = fetchMock.mock.calls[0][1] as RequestInit
    const headers = request.headers as Headers
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/auth/logout')
    expect(request.method).toBe('POST')
    expect(headers.get('Authorization')).toBe('Bearer access-token')
    expect(headers.get('Accept')).toBe('application/json')
  })

  it('accepts a successful 200 response with no body', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 200 })))
    const { apiPatchWithoutBody } = await import('./client')

    await expect(apiPatchWithoutBody<void>('/api/reservations/30/reject')).resolves.toBeUndefined()
  })

  it('does not send authorization when no token is stored', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const { apiPost } = await import('./client')

    await expect(apiPost<{ ok: boolean }, { value: string }>('/api/auth/login', { value: 'public' }))
      .resolves.toEqual({ ok: true })

    const request = fetchMock.mock.calls[0][1] as RequestInit
    const headers = request.headers as Headers
    expect(headers.get('Authorization')).toBeNull()
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(request.credentials).toBeUndefined()
  })

  it('preserves a 403 API error for permission feedback', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      mensaje: 'No tiene permisos para realizar esta operación.',
    }), {
      status: 403,
      headers: { 'Content-Type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetchMock)
    const { apiGet } = await import('./client')

    await expect(apiGet('/api/admin-only')).rejects.toMatchObject({
      status: 403,
      message: 'No tiene permisos para realizar esta operación.',
    })
  })

  it('refreshes once after 401 and retries the original request', async () => {
    saveAccessToken('expired-token', new Date(Date.now() + 60_000).toISOString())
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        token: 'refreshed-token',
        expira: new Date(Date.now() + 60_000).toISOString(),
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }))
    vi.stubGlobal('fetch', fetchMock)
    const { apiGet } = await import('./client')

    await expect(apiGet<{ ok: boolean }>('/api/private')).resolves.toEqual({ ok: true })

    expect(fetchMock).toHaveBeenCalledTimes(3)
    const refreshRequest = fetchMock.mock.calls[1][1] as RequestInit
    expect((refreshRequest.headers as Headers).get('Authorization')).toBe('Bearer expired-token')
    const retryRequest = fetchMock.mock.calls[2][1] as RequestInit
    expect((retryRequest.headers as Headers).get('Authorization')).toBe('Bearer refreshed-token')
  })

  it('reports timeout separately from network errors', async () => {
    const fetchMock = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')))
    }))
    vi.stubGlobal('fetch', fetchMock)
    const { apiGet } = await import('./client')

    await expect(apiGet('/api/slow')).rejects.toMatchObject({
      status: 0,
      code: 'TIMEOUT',
    })
  })

  it('clears the session and emits unauthorized after refresh failure', async () => {
    saveAccessToken('expired-token', new Date(Date.now() + 60_000).toISOString())
    const unauthorized = vi.fn()
    window.addEventListener('biblioweb:unauthorized', unauthorized)
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(new Response(null, { status: 401 }))
      .mockResolvedValueOnce(new Response(null, { status: 401 })))
    const { apiGet } = await import('./client')

    await expect(apiGet('/api/private')).rejects.toMatchObject({ status: 401 })

    expect(unauthorized).toHaveBeenCalledOnce()
    expect(window.localStorage.getItem(ACCESS_TOKEN_KEY)).toBeNull()
    expect(window.localStorage.getItem(TOKEN_EXPIRATION_KEY)).toBeNull()
    window.removeEventListener('biblioweb:unauthorized', unauthorized)
  })
})
