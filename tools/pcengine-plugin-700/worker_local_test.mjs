// Local harness for bannerhub-worker.js: runs fetch() with a fake env, a fixed
// clock and a fake network (GitHub Pages -> files of the repo checkout, every
// other host -> echo). Usage: node worker_local_test.mjs <old.js> <new.js> <repo>
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const [oldJs, newJs, repo] = process.argv.slice(2)
const PAGES = 'https://the412banner.github.io/bannerhub-api'
const upstream = []
const realDateNow = Date.now
Date.now = () => 1796900000000

globalThis.fetch = async (input, init = {}) => {
  const u = String(input)
  if (u.startsWith(PAGES)) {
    const p = path.join(repo, u.slice(PAGES.length))
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return new Response(fs.readFileSync(p), { status: 200 })
    return new Response('not found', { status: 404 })
  }
  const hdrs = {}
  for (const [k, v] of Object.entries(init.headers || {})) hdrs[k.toLowerCase()] = v
  upstream.push({ url: u, method: init.method || 'GET', headers: hdrs, body: init.body ?? null })
  return new Response(JSON.stringify({ code: 200, msg: 'upstream-echo', data: { url: u } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } })
}
const env = {
  TOKEN_STORE: { get: async (k) => (k === 'bannerhub_token' ? JSON.stringify({ token: 'REAL-TOKEN' }) : null), put: async () => {} },
  SUPABASE_URL: 'https://supabase.invalid', SUPABASE_SERVICE_KEY: 'x',
}
const load = async (f) => (await import(pathToFileURL(path.resolve(f)).href + '?' + Math.random())).default
const W0 = await load(oldJs)
const W1 = await load(newJs)
const H = 'https://bannerhub-api.the412banner.workers.dev'
const call = async (W, p, init = {}) => {
  upstream.length = 0
  const r = await W.fetch(new Request(H + p, init), env, { waitUntil() {} })
  return { status: r.status, body: await r.text(), up: upstream.map((x) => ({ ...x })) }
}
const post = (obj, headers = {}) => ({ method: 'POST', body: JSON.stringify(obj), headers: { 'Content-Type': 'application/json', ...headers } })
const failures = []
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  ' + extra : ''}`); if (!ok) failures.push(name) }

// 1) unchanged behaviour for existing clients (old vs new, same request)
const same = [
  ['/game/mobile/v1/plugin/latest?plugin_name=pcengine&plugin_version=111&schema_version=7'],
  ['/v6/game/mobile/v1/plugin/latest?plugin_name=pcengine&plugin_version=1&schema_version=5'],
  ['/game/mobile/v1/plugin/latest'],
  ['/v6p/simulator/v2/getAllComponentList?page=1&page_size=1000'],
  ['/v6p/simulator/v2/getComponentList?type=2&page=1&page_size=200'],
  ['/v6/simulator/v2/getComponentList', post({ type: 1 })],
  ['/simulator/v2/getComponentList', post({ type: 1 })],
  ['/simulator/v2/getAllComponentList'],
  ['/v6p/simulator/v2/getImagefsList'],
  ['/v6p/simulator/v2/getImagefsDetail'],
  ['/v6/simulator/v2/getImagefsDetail'],
  ['/simulator/v2/getImagefsDetail'],
  ['/v6p/simulator/v2/getContainerList'],
  ['/v6p/simulator/v2/getContainerDetail?id=2'],
  ['/v6p/simulator/v2/getDefaultComponent'],
  ['/v6p/simulator/executeScript', post({ gpu_vendor: 'Qualcomm', game_type: 0 })],
  ['/simulator/executeScript', post({ gpu_vendor: 'arm', game_type: 1 })],
  ['/v6p/heartbeat/game/update', post({ a: 1 })],
  ['/heartbeat/game/start'],
  ['/jwt/refresh/token', post({ token: 'x' })],
  ['/v6/jwt/refresh/token', post({ token: 'x' })],
  ['/simulator/getTabList'],
  ['/simulator/configList?game_id=1', { headers: { sign: 's', clientparams: 'c' } }],
  ['/v6p/simulator/v3/getAllComponentList'],
  ['/card/getIndexList', post({ token: 'fake', page: 1 })],
  ['/v6/game/v3/getGameDetail?id=5', { headers: { sign: 's' } }],
  ['/v7x/simulator/v3/getAllComponentList'],
]
for (const [p, init] of same) {
  const a = await call(W0, p, init), b = await call(W1, p, init)
  const ok = a.status === b.status && a.body === b.body && JSON.stringify(a.up) === JSON.stringify(b.up)
  check(`unchanged ${init?.method || 'GET'} ${p}`, ok, ok ? '' : `\n   old=${a.status} ${a.body.slice(0, 160)}\n   new=${b.status} ${b.body.slice(0, 160)}`)
}

// 2) new /v7 + /v7p behaviour
let r = await call(W1, '/v7/game/mobile/v1/plugin/latest?plugin_name=pcengine&plugin_version=200&schema_version=50')
let j = JSON.parse(r.body)
check('v7 plugin manifest schema 50 -> 201', j.data.update_type === 'plugin' && j.data.plugin_version === '201' &&
  j.data.schema_version === '50' && j.data.plugin_name === 'pcengine' && /^[0-9a-f]{32}$/.test(j.data.md5) &&
  /^[0-9a-f]{64}$/.test(j.data.sha256) && typeof j.data.file_size === 'number' && j.data.apk_url.startsWith('https://') &&
  !j.data.apk_url.includes('?'), JSON.stringify(j.data))
r = await call(W1, '/v7p//simulator/v3/getAllComponentList?page=1&page_size=1000')
j = JSON.parse(r.body)
const all = j.data.list
const req = ['file_md5', 'file_size', 'id', 'logo', 'display_name', 'name', 'type', 'version', 'version_code', 'download_url']
const bad = all.filter((e) => req.some((k) => e[k] === undefined))
check('v7p getAllComponentList = v6p shape, required fields present', r.up.length === 0 && all.length > 100 && bad.length === 0,
  `rows=${all.length} missingReq=${bad.length}`)
const v6 = JSON.parse((await call(W1, '/v6p/simulator/v2/getAllComponentList?page=1&page_size=1000')).body)
check('v7p getAllComponentList identical to v6p', JSON.stringify(v6.data) === JSON.stringify(j.data))
r = await call(W1, '/v7p/simulator/v3/getComponentList?type=2&page=1&page_size=200')
j = JSON.parse(r.body)
check('v7p getComponentList GET type filter', j.data.list.length > 0 && j.data.list.every((e) => e.type === 2), `rows=${j.data.list.length}`)
const anyId = all.find((e) => e.type === 4)?.id ?? all[0].id
r = await call(W1, `/v7p/simulator/v3/getComponentDetail?id=${anyId}`)
j = JSON.parse(r.body)
check('v7p getComponentDetail from own catalog', r.up.length === 0 && j.code === 200 && j.data.id === anyId && j.data.fileType === 4)
r = await call(W1, '/v7p/simulator/v3/getComponentDetail?id=999999')
check('v7p getComponentDetail unknown id -> 404 code, no upstream', r.up.length === 0 && JSON.parse(r.body).code === 404)
for (const p of ['getContainerList', 'getImagefsList', 'getImagefsDetail?id=1', 'getDefaultComponent', 'getContainerDetail?id=2']) {
  const a = await call(W1, `/v7p/simulator/v3/${p}`), b = await call(W1, `/v6p/simulator/v2/${p}`)
  check(`v7p ${p} == v6p`, a.body === b.body && a.up.length === 0)
}
r = await call(W1, '/v7p/simulator/v3/executeScript', post({ game_id: '1', steam_appid: '', gpu_vendor: 'Qualcomm', gpu_version: '', gpu_device_name: '', gpu_system_driver_version: '', game_type: 0 }))
j = JSON.parse(r.body)
check('v7p executeScript has component/deps/container/imagefs', ['component', 'deps', 'container', 'imagefs'].every((k) => j.data[k] !== undefined) && r.up.length === 0)
r = await call(W1, '/v7p/heartbeat/game/update', post({ source_game_id: '1' }))
check('v7p heartbeat stubbed, not forwarded', r.up.length === 0 && JSON.parse(r.body).code === 200)
r = await call(W1, '/v7p/simulator/v3/diagnosis/launch-status', post({ game_id: 1, launch_status: 1 }))
check('v7p diagnosis/launch-status stubbed', r.up.length === 0 && JSON.parse(r.body).code === 200)
r = await call(W1, '/v7p/jwt/refresh/token', post({ token: 'FAKE-1', clientparams: 'c' }))
j = JSON.parse(r.body)
check('v7p jwt refresh -> 7.0 shape, echoes caller token', j.code === 200 && j.data.access_token === 'FAKE-1' && j.data.refresh_token === 'FAKE-1' && r.up.length === 0)
r = await call(W1, '/v7p/jwt/v3/refresh/token', { method: 'POST', headers: { token: 'FAKE-2' } })
check('v7p jwt v3 path alias', JSON.parse(r.body).data.access_token === 'FAKE-2')
r = await call(W1, '/v7p/simulator/v3/configList?game_id=7&page=1', { headers: { sign: '1796900000.abc', 'X-Device-Id': 'dev', clientparams: 'cp', token: 'FAKE', time: '1' } })
const u0 = r.up[0] || {}
check('v7p v3 passthrough keeps signing headers, swaps token, oversea gateway',
  r.up.length === 1 && u0.url === 'https://landscape-api-oversea.vgabc.com/simulator/v3/configList?game_id=7&page=1' &&
  u0.headers.sign === '1796900000.abc' && u0.headers['x-device-id'] === 'dev' && u0.headers.clientparams === 'cp' && u0.headers.token === 'REAL-TOKEN',
  JSON.stringify(u0))
r = await call(W1, '/v7p/game/v3/getGameDetail', post({ game_id: 1 }, { sign: 's' }))
check('v7p POST passthrough keeps body', r.up.length === 1 && r.up[0].body === JSON.stringify({ game_id: 1 }) && r.up[0].method === 'POST')
r = await call(W1, '/v7p/game/v3/cts/report', post({ x: 1 }))
check('v7p cts report -> static stub (no upstream)', r.up.length === 0)
r = await call(W1, '/v7p/simulator/getTabList')
check('v7p getTabList static', r.up.length === 0 && r.status === 200)

Date.now = realDateNow
console.log(failures.length ? `\n${failures.length} FAILED` : '\nALL PASS')
process.exit(failures.length ? 1 : 0)
