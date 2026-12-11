import { build } from 'esbuild'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const directory = await mkdtemp(join(tmpdir(), 'brand-sphere-reach-'))
const originalFetch = globalThis.fetch
try {
  const output = join(directory, 'agentReach.mjs')
  await build({ entryPoints: ['news-worker/src/agentReach.ts'], outfile: output, bundle: true, platform: 'node', format: 'esm' })
  const { agentReach } = await import(pathToFileURL(output).href)
  const env = { REACH_SERVICE_URL: 'https://bridge.example', REACH_SERVICE_TOKEN: 'test-only' }
  const post = value => new Request('https://app.example/api/agent-reach', { method: 'POST', body: JSON.stringify(value) })
  assert.equal((await agentReach(new Request('https://app.example/api/agent-reach'), {})).body.configured, false)
  assert.equal((await agentReach(post({}), {})).status, 503)
  globalThis.fetch = () => { throw new Error('Validation must happen before fetch') }
  for (const url of ['http://facebook.com', 'https://localhost/', 'https://facebook.com.attacker.test/', 'https://u:p@facebook.com/', 'https://facebook.com/?secret=value']) {
    assert.equal((await agentReach(post({ url }), env)).status, 400)
  }
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.redirect, 'error')
    assert.equal(options.headers.Authorization, 'Bearer test-only')
    return Response.json({ ok: true, items: [] })
  }
  assert.equal((await agentReach(post({ url: 'https://facebook.com/example' }), env)).status, 200)
  globalThis.fetch = async () => Response.json({ ok: false, error: { code: 'PLATFORM_BLOCKED', hint: 'private details' } }, { status: 502 })
  const blocked = await agentReach(post({ url: 'https://facebook.com/example' }), env)
  assert.equal(blocked.body.code, 'PLATFORM_BLOCKED')
  assert.ok(!JSON.stringify(blocked).includes('private details'))
  globalThis.fetch = async () => { throw new Error('connection reset') }
  assert.equal((await agentReach(post({ url: 'https://facebook.com/example' }), env)).status, 502)
  console.log('Agent Reach proxy checks passed: setup status, URL validation, secret forwarding, platform blocks and transport errors.')
} finally {
  globalThis.fetch = originalFetch
  await rm(directory, { recursive: true, force: true })
}
