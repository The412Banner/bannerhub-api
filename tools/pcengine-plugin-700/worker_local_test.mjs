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

const RELEASE = 'https://github.com/The412Banner/bannerhub-api/releases/download/'
const ASSET_DIR = process.env.PLUGIN_ASSET_DIR || ''
globalThis.fetch = async (input, init = {}) => {
  const u = String(input)
  if (u.startsWith(RELEASE)) {
    // GitHub answers release downloads with a 302 to a signed URL; a fetch()
    // that follows redirects ends at that URL. Model the end result only.
    const f = path.join(ASSET_DIR, u.split('/').pop())
    if (!ASSET_DIR || !fs.existsSync(f)) return new Response('missing asset', { status: 404 })
    const bytes = fs.readFileSync(f)
    const r = new Response(bytes, { status: 200, headers: { 'Content-Length': String(bytes.length), 'Content-Type': 'application/octet-stream' } })
    Object.defineProperty(r, 'url', { value: 'https://objects.githubusercontent.com/github-production-release-asset/x?X-Amz-Signature=y' })
    return r
  }
  if (u.startsWith(PAGES)) {
    const p = path.join(repo, u.slice(PAGES.length))
    if (fs.existsSync(p) && fs.statSync(p).isFile()) return new Response(fs.readFileSync(p), { status: 200 })
    return new Response('not found', { status: 404 })
  }
  const hdrs = {}
  for (const [k, v] of Object.entries(init.headers || {})) hdrs[k.toLowerCase()] = v
  upstream.push({ url: u, method: init.method || 'GET', headers: hdrs, body: init.body ?? null })
  if (globalThis.UPSTREAM_MODE === '401') return new Response(JSON.stringify({ code: 401, msg: 'Please login first' }), { status: 401 })
  if (globalThis.UPSTREAM_MODE === '100008') return new Response(JSON.stringify({ code: 100008, msg: 'token expired' }), { status: 200 })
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
  // v6 must stay byte-identical when the 7.0-only V70_OVERLAY changes
  ['/v6p/simulator/v2/getAllComponentList?page=1&page_size=1000'],
  ['/v6p/simulator/v2/getComponentList?type=1&page=1&page_size=500'],
  ['/v6p/simulator/v2/getComponentList?type=2&page=1&page_size=500'],
  ['/v6/simulator/v2/getAllComponentList'],
  ['/v6p/simulator/v2/getContainerList'],
  ['/v6p/simulator/v2/getContainerDetail?id=11'],
  ['/v6p/simulator/v2/getImagefsList'],
  ['/v6p/simulator/v2/getImagefsDetail?id=1'],
  ['/v6/simulator/v2/getImagefsDetail?id=1'],
  ['/simulator/v2/getAllComponentList'],
  ['/simulator/v2/getImagefsDetail'],
  ['/v6p/simulator/executeScript', post({ game_id: '1', gpu_vendor: 'Qualcomm', game_type: 1 })],
  ['/v6p/simulator/executeScript', post({ game_id: '1', gpu_vendor: 'Qualcomm', game_type: 0 })],
]
for (const [p, init] of same) {
  const a = await call(W0, p, init), b = await call(W1, p, init)
  const ok = a.status === b.status && a.body === b.body && JSON.stringify(a.up) === JSON.stringify(b.up)
  check(`unchanged ${init?.method || 'GET'} ${p}`, ok, ok ? '' : `\n   old=${a.status} ${a.body.slice(0, 160)}\n   new=${b.status} ${b.body.slice(0, 160)}`)
}

// 2) new /v7 + /v7p behaviour
let r = await call(W1, '/v7/game/mobile/v1/plugin/latest?plugin_name=pcengine&plugin_version=200&schema_version=50')
let j = JSON.parse(r.body)
check('v7 plugin manifest schema 50 -> 202', j.data.update_type === 'plugin' && j.data.plugin_version === '202' &&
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
{
  // 7.0 = v6 catalog + V70_OVERLAY (replaced by name, new rows appended)
  const v6names = new Set(v6.data.list.map((e) => e.name))
  const added = all.filter((e) => !v6names.has(e.name))
  const fex = all.filter((e) => e.name === 'Fex_20261207')
  const vc = all.find((e) => e.name === 'vcredist2015'), vc6 = v6.data.list.find((e) => e.name === 'vcredist2015')
  check('v7p getAllComponentList = v6p + 7.0 overlay', added.length === 45 && all.length === v6.data.list.length + 45 &&
    fex.length === 1 && fex[0].sub_type === 'Fex' && vc && vc6 && vc.id === vc6.id && vc.file_md5 !== vc6.file_md5,
    `v6=${v6.data.list.length} v7=${all.length} added=${added.length}`)
  const ids = all.map((e) => e.id)
  check('v7p overlay ids unique', new Set(ids).size === ids.length)
}
r = await call(W1, '/v7p/simulator/v3/getComponentList?type=2&page=1&page_size=200')
j = JSON.parse(r.body)
check('v7p getComponentList GET type filter', j.data.list.length > 0 && j.data.list.every((e) => e.type === 2), `rows=${j.data.list.length}`)
const anyId = all.find((e) => e.type === 4)?.id ?? all[0].id
r = await call(W1, `/v7p/simulator/v3/getComponentDetail?id=${anyId}`)
j = JSON.parse(r.body)
check('v7p getComponentDetail from own catalog', r.up.length === 0 && j.code === 200 && j.data.id === anyId && j.data.fileType === 4)
r = await call(W1, '/v7p/simulator/v3/getComponentDetail?id=999999')
check('v7p getComponentDetail unknown id -> 404 code, no upstream', r.up.length === 0 && JSON.parse(r.body).code === 404)
for (const p of ['getDefaultComponent', 'getContainerDetail?id=2']) {
  const a = await call(W1, `/v7p/simulator/v3/${p}`), b = await call(W1, `/v6p/simulator/v2/${p}`)
  check(`v7p ${p} == v6p`, a.body === b.body && a.up.length === 0)
}
{
  const il = JSON.parse((await call(W1, '/v7p/simulator/v3/getImagefsList')).body)
  const idt = JSON.parse((await call(W1, '/v7p/simulator/v3/getImagefsDetail?id=1')).body)
  check('v7p imagefs = GameHub 7 firmware 1.6.7', il.data[0].version === '1.6.7' && il.data[0].version_code === 55 &&
    idt.data.version === '1.6.7' && /^[0-9a-f]{32}$/.test(idt.data.file_md5))
  const cl = JSON.parse((await call(W1, '/v7p/simulator/v3/getContainerList')).body)
  const p11 = cl.data.filter((c) => c.name === 'proton11.0-arm64x')
  const cd = JSON.parse((await call(W1, `/v7p/simulator/v3/getContainerDetail?id=${p11[0]?.id}`)).body)
  check('v7p container proton11.0-arm64x = 1.2.8 (list + detail)', p11.length === 1 && p11[0].version === '1.2.8' &&
    p11[0].isSteam === 1 && cd.data && cd.data.version === '1.2.8')
}
r = await call(W1, '/v7p/simulator/v3/executeScript', post({ game_id: '1', steam_appid: '', gpu_vendor: 'Qualcomm', gpu_version: '', gpu_device_name: '', gpu_system_driver_version: '', game_type: 0 }))
j = JSON.parse(r.body)
{
  const e7 = JSON.parse((await call(W1, '/v7p/simulator/v3/executeScript', post({ game_id: '1', gpu_vendor: 'Qualcomm', game_type: 1 }))).body).data
  const g = e7.component.filter((c) => c.type === 2)
  check('v7p executeScript Qualcomm recommends rutabaga-26.11.17', g.length === 1 && g[0].name === 'rutabaga-26.11.17' &&
    e7.component_ids.includes(g[0].id) && !e7.component_ids.includes(48))
}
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

// 3) the exact 7.0 host contract for the PC Engine manifest + download
//    (GameHub 7.0.0 English host: gva.s, qzd, sys.a, uit.e/g/p/o, bor.f,
//    jkn.y0/x03.a, v1t case 8, mit). Throws on the first rule it breaks.
const crypto = await import('node:crypto')
const EXTENDED_KEYS = ['plugin_id', 'version_name', 'abi', 'descriptor_url', 'descriptor_sha256', 'descriptor',
  'catalog_sha256', 'closure_generation', 'cleanup_generation', 'required_cleanup_generation', 'min_artifact_floors',
  'selected_artifacts', 'route', 'minimum_host_version_code', 'reason', 'retryable', 'unavailable_reason']
function host70ParseManifest(bodyText, sentPluginName, hostSchema) {
  const top = JSON.parse(bodyText) // gva.s: BaseResult<JsonObject> {code,msg,time,data}
  const allowed = new Set(['code', 'msg', 'time', 'data'])
  for (const k of Object.keys(top)) if (!allowed.has(k)) throw new Error(`envelope: unknown key ${k}`)
  if (!Number.isInteger(top.code)) throw new Error('envelope: code not an int')
  if ('msg' in top && typeof top.msg !== 'string') throw new Error('envelope: msg not a string')
  if ('time' in top && typeof top.time !== 'string') throw new Error('envelope: time not a string')
  if (top.code !== 200) throw new Error('x03.a(): code != 200')
  const d = top.data
  if (d === null || typeof d !== 'object' || Array.isArray(d)) throw new Error('data not an object')
  if (Object.keys(d).some((k) => EXTENDED_KEYS.includes(k))) throw new Error('sys.a: would take the EXTENDED parser')
  const g = (k) => { if (!(k in d)) return null; if (typeof d[k] !== 'string') throw new Error(`uit.g: ${k} must be a JSON string`); return d[k] }
  const p = (k) => { const v = g(k); if (v === null || v.trim() === '') throw new Error(`uit.p: ${k} missing`); return v }
  if (g('update_type') === 'app') throw new Error('uit.t: app update')
  if (p('plugin_name') !== sentPluginName) throw new Error('plugin_name not echoed')
  if (!/^-?\d+$/.test(p('schema_version')) || Number(p('schema_version')) !== hostSchema) throw new Error('schema mismatch')
  if (p('update_type') !== 'plugin') throw new Error('update_type != plugin')
  const ver = p('plugin_version'); if (!/^\d+$/.test(ver) || Number(ver) <= 0) throw new Error('plugin_version not a positive long')
  const apk = p('apk_url')
  const uitO = (s) => {
    if (s.length < 1 || s.length > 4096 || [...s].some((c) => c < '!' || c > '~')) throw new Error('uit.o: chars')
    const u = new URL(s)
    if (!u.hostname || u.username || u.password || u.search || u.hash || !u.pathname.startsWith('/')) throw new Error('uit.o: shape')
    if (u.protocol !== 'https:') throw new Error('uit.o: not https')
  }
  uitO(apk)
  const md5 = p('md5').toLowerCase(); if (!/^[0-9a-f]{32}$/.test(md5)) throw new Error('md5 regex')
  const sha = g('sha256'); if (sha && !/^[0-9a-f]{64}$/.test(sha.toLowerCase())) throw new Error('sha256 regex')
  let size = null
  if ('file_size' in d) {
    if (typeof d.file_size !== 'number' || !Number.isInteger(d.file_size) || d.file_size < 0) throw new Error('file_size must be a non-negative JSON integer')
    size = d.file_size > 0 ? d.file_size : null
  }
  const canon = (v) => { // bor.f: canonical JSON, integers only
    if (v === null) return 'null'
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']'
    if (typeof v === 'object') return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}'
    if (typeof v === 'string' || typeof v === 'boolean') return JSON.stringify(v)
    if (!Number.isInteger(v) || v < 0 || v > 9007199254740991) throw new Error('bor.f: non-canonical JSON number')
    return String(v)
  }
  canon(d)
  return { versionCode: Number(ver), apk, md5, sha256: sha && sha.toLowerCase(), size, uitO }
}
async function host70Download(W, m) {
  // uit.a/mit: GET apk_url (Accept-Encoding: identity), 2xx, final URL ==
  // apk_url (v1t case 8), Content-Length == file_size, sha256 + md5 match.
  if (!m.apk.startsWith(H + '/')) throw new Error(`apk_url is not on this Worker (${m.apk}); a GitHub URL redirects and fails v1t`)
  upstream.length = 0
  const r = await W.fetch(new Request(m.apk, { headers: { 'Accept-Encoding': 'identity' } }), env, { waitUntil() {} })
  if (r.status < 200 || r.status >= 300) throw new Error(`HTTP ${r.status}`)
  const finalUrl = m.apk // served by this origin itself with a 200 (no redirect)
  m.uitO(finalUrl)
  const len = r.headers.get('Content-Length')
  if (len !== null && (Number(len) < 1 || Number(len) >= 0x10000001 || (m.size && Number(len) !== m.size))) throw new Error('Content-Length vs file_size')
  const bytes = Buffer.from(await r.arrayBuffer())
  if (m.size && bytes.length !== m.size) throw new Error('size')
  if (m.sha256 && crypto.createHash('sha256').update(bytes).digest('hex') !== m.sha256) throw new Error('sha256 of bytes')
  if (crypto.createHash('md5').update(bytes).digest('hex') !== m.md5) throw new Error('md5 of bytes')
  return bytes
}
try {
  const q = '?plugin_name=pcengine&plugin_version=200&schema_version=50'
  const r7 = await call(W1, '/v7/game/mobile/v1/plugin/latest' + q)
  const m = host70ParseManifest(r7.body, 'pcengine', 50)
  check('7.0 host contract: compact manifest accepted (envelope, string fields, apk_url, md5/sha256, size, canonical JSON)', m.versionCode === 202)
  if (ASSET_DIR) {
    const bytes = await host70Download(W1, m)
    check('7.0 host contract: APK served from the declared apk_url, length + sha256 + md5 match', bytes.length === m.size)
  } else {
    console.log('SKIP  download check (set PLUGIN_ASSET_DIR to the folder with the built APKs)')
  }
  const r6 = await call(W1, '/game/mobile/v1/plugin/latest?plugin_name=pcengine&plugin_version=111&schema_version=7')
  check('schema 7 manifest still the GitHub asset (6.x hosts follow redirects)', JSON.parse(r6.body).data.apk_url.startsWith(RELEASE))
  const bad = await call(W1, '/v7/pcengine-plugin/../simulator/v2/getAllComponentList')
  check('plugin file route only serves listed files', bad.status !== 200 || !bad.body.includes('pcengine'))
  const nf = await call(W1, '/v7/pcengine-plugin/other.apk')
  check('unknown plugin file -> 404', nf.status === 404)
  const v6file = await call(W1, '/v6/pcengine-plugin/pcengine-201-50-bannerhub-v7.apk')
  check('/v6 does not get the 7.0 file route', v6file.up.every((x) => !x.url.startsWith(RELEASE)))
} catch (e) {
  check('7.0 host contract', false, String(e.message || e))
}

// 4) no 401 / token-expired reply ever reaches a 7.0 client
for (const mode of ['401', '100008']) {
  globalThis.UPSTREAM_MODE = mode
  const a = await call(W1, '/v7p/simulator/v3/configList?game_id=1', { headers: { sign: 's' } })
  const ja = JSON.parse(a.body)
  check(`v7p passthrough upstream ${mode} -> HTTP 200 code 500`, a.status === 200 && ja.code === 500)
  const b = await call(W1, '/v7p/simulator/getGameLoadingPromptList', post({ game_id: 1 }))
  check(`v7p loading-tips branch upstream ${mode} -> HTTP 200 code 500`, b.status === 200 && JSON.parse(b.body).code === 500)
  const c0 = await call(W0, '/v6/simulator/getGameLoadingPromptList', post({ game_id: 1 }))
  const c1 = await call(W1, '/v6/simulator/getGameLoadingPromptList', post({ game_id: 1 }))
  check(`v6 loading-tips upstream ${mode} unchanged (old == new)`, c0.status === c1.status && c0.body === c1.body)
}
globalThis.UPSTREAM_MODE = ''

Date.now = realDateNow
console.log(failures.length ? `\n${failures.length} FAILED` : '\nALL PASS')
process.exit(failures.length ? 1 : 0)
