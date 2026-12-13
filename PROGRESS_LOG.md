# BannerHub API — Progress Log

Chronological record of significant changes to the catalog data, the Cloudflare Worker, and the build system. Newest entries at the bottom.

## 2026-12-12 — BannerHub v7: PC Engine plugin 201-50 (schema 50) + Worker /v7 /v7p (branch `feat/v7-plugin-200`, NOT deployed, no release)

**Why:** GameHub 7.0.0 (English) only installs PC Engine plugins with schema 50 (`SCHEMA_VERSION` meta must be 50; our 111-7 is schema 7). The stock 200-50 talks to XiaoJi directly, picks the Test server (dev2, 401) when the host is debuggable, and reports telemetry. BannerHub v7 needs its own patched 200-50 behind the Worker.

**Input:** stock `base.apk` from a 7.0.0 install, `com.xiaoji.egggame.plugin.pcengine` 200 / "200-50", BUILD_HASH `jenkins-932-1b898dc781d8`, sha256 `f3d43ade…71e4`, 24,049,398 B, signed by XiaoJi `f6dc8925…9775` (v3).

**Built (local, `/root/work/bh7/plugin700/`):**

| File | Size | md5 | sha256 |
|---|---|---|---|
| `pcengine-201-50-bannerhub-v7.apk` (serve; rebuilt 23:3x EST with edits 10–11) | 24,868,600 | `68ddcfc72c36e58ba59b77c001f94e07` | `27f344ebef7a776bd7fb8981037c76ebafb96088485e9c10d14b0e7b1297dcef` |
| `pcengine-200-50-bannerhub-v7-resigned.apk` (rollback: genuine, re-signed only) | 24,049,400 | `3c9c7201ff30476240835e0ea3bb06ec` | `0248ad42e2160a38405d912ac635e521e3af6385d59a795223e9fcc6356ce9a8` |

Both signed with `keystore/bannerhub.keystore` (cert `10895a31…894ce0ba`, same as the v6/v7 host), v3 verified. Patched APK vs stock: only `classes.dex`, `classes2.dex`, `AndroidManifest.xml`, `res/uy.png` and the signature files differ (CRC check); `classes3.dex`, all native libs, assets and `resources.arsc` are copied raw.

**Build method (PRoot-safe, recipe in `tools/pcengine-plugin-700/`, `build.sh`):** `apktool d -r` → `patch_smali.py` (method-scoped, count-checked anchors) → `apktool b` with raw resources (no aapt2, so no SIGILL; 2 min) → take only classes.dex/classes2.dex → `zip -d`/`zip` into a copy of the stock APK → `axml_version.py` (versionCode 201, versionName appended to the manifest string pool) → zipalign → apksigner. Round trip proven first: rebuilding the unmodified smali gives the same type/proto/field/method/class counts (only unreferenced R8 marker strings drop). The patched dex was decoded again and matches the patch source (label names only). `build.sh` re-run from scratch gives the same classes.dex/classes2.dex/manifest/badge bytes (APK hash differs only by zip timestamps; the re-signed genuine is byte-identical). classes.dex ids after patch: methods 63,148 / fields 64,110 (limit 65,535).

**Plugin edits (7.0 names; all in classes.dex unless noted):**
1. `xjp/dt9.<clinit>` (server env enum): Online cn+oversea hosts `landscape-api-{cn,oversea}.vgabc.com` → `bannerhub-api.the412banner.workers.dev/v7p`; Beta + Test hosts → the same (safety net). The marker sits in the host field, so the plugin's path signer (`b35`/`n1a`) still recognises the host and signs `/simulator/v3/…` without the marker.
2. `xjp/ae.<clinit>`: env forced to Online (`sget dt9.g` before `sput ae.b`), ignoring `server_environment` and `getDebug()`.
3. `xjp/ac7.<init>(zb7)` (OkHttpClient constructor): protocols = `singletonList(Protocol.HTTP_1_1)` instead of `Builder.s` — covers every OkHttp/Ktor client in the plugin (6.3.1 patched only the Ktor engine).
4. `xjp/un5.e(dc9,Function4,cont)` ("Install ImageFs" task): on "ImageFs package invalid" calls new `xjp/bhfs.waitPackages` (classes2; polls the registry until ImageFs + the task's container are Downloaded/Extracted/INSTALLED, 60×500 ms, max 3 in a row) and re-runs `vic.B(dc9,true)` from the local dc9/Function4 (p1/p2 are null on a resumed call — the 6.3.1 version jumped back to the fresh path); success resets `bhfs.retries`.
5. `xjp/vic.<init>` (resource registry manager): after the unified store is loaded, `bhinj.load(vic)` (classes2) runs `vic.v("sp_bh_injected_components", jhc.class, fn)`; rows already Extracted/INSTALLED under the same name+category are skipped, incomplete rows ignored.
6. `xjp/m48` new field `e:I`; `xjp/r48.c(type,page,size,cont)` (simulator/v3/getComponentList fetcher, reached by all 10 picker sites via `r48.b`): stores the type on the continuation, and at the success exit calls `bhpick.merge(list,type)` (classes2) which appends registry rows of that type that are Extracted/INSTALLED and not listed yet (translators must pass `es2.B()`, as catalog rows do).
7. Telemetry (TELEMETRY_700.md PC-P1…P7): `xjp/e2.invokeSuspend` 3 device-performance URLs → `https://127.0.0.1:1/bannerhub-blocked/…` (P1); `xjp/q22.a()` → return-void, no sampling/start-up upload (P1b); heartbeat start/update/end path strings in `xjp/fw.v`, `xjp/g61.B`, `xjp/aj2.invokeSuspend` → loopback URLs (P2; failures are caught and logged by the tracker); `xjp/u6a.a(String,cont)` launch gate → returns `zo2(Unit)` at entry (P3: no server veto, token + Steam id no longer sent); `xjp/gg9.a(k13)` BI event queue → return-void (P4); `xjp/e20.b(String,Pair[])` and `xjp/e20.c(String,List)` Firebase relay → return-void (P5); task-center events (`xjp/uf5`) and game-extension events (`xjp/r36`) URLs → loopback after `ce.b()` (P7).
8. `res/uy.png` (drawable/wine_logo, launch badge, byte-identical to 6.3.1's) → the BannerHub badge from -p6.
9. Manifest: versionCode 200→201, versionName "201-50-bannerhub-v7" (host rule: printable, ≤128 chars); SCHEMA_VERSION 50, ABI, BUILD_HASH, entryClass untouched.
10. `xjp/c79.i(Application)` (PC instance bootstrap check "PC instance bootstrap does not match the loaded artifact"): `artifactVersion` compare `const-wide/16 v5, 0xc8` (200) → `0xc9` (201). The host fills `artifactVersion` from the installed versionCode, so stock 200 would have thrown here; keeping versionCode 200 instead is not an option — `uit.h` treats an equal versionCode as up to date (`vit`), so stock 200 would never be replaced.
11. `xjp/hy.b(hna)` (TokenRefreshPlugin onTokenInvalid → `DELETE FROM auth_token` via `ud`/`x4`; called twice from `xjp/jna`): returns `Unit` at entry, so a refresh failure never deletes the seeded BannerHub token row.

**Not changed (open):** the Nanjing gateway `xjp/ce` (`api-international-gamehub.xiaoji.com`: public config, game-compat snapshots, feature flags, game-extension catalog, controller mappings, vcontroller icons) still goes to XiaoJi, as in 6.3.1. Moving it to the Worker means the Worker has to re-sign with XiaoJi's Nanjing scheme (the plugin only signs hosts in its own set; part of the body-flattening code did not decompile) — needs a deploy + device test first. 7.0 has no Box64 translator any more (FEX + new cross86); the plugin hides type-1 rows whose name/sub_type is not FEX/cross86, so our Box64 rows simply do not show.

**Worker (`bannerhub-worker.js`, not deployed):**
- `PCENGINE_PLUGIN_BY_SCHEMA['50']` → 201-50 on release `pcengine-plugin-700` (URL placeholder; asset not uploaded). Schema 5/7 and no-param manifests unchanged.
- New prefixes `/v7` (host) and `/v7p` (plugin): set `is60` (all 6.x stubs/shape fixes apply) + new `is70`; only reachable when the path starts with exactly those markers.
- `V70_PATH_ALIASES`: `simulator/v3/{getAllComponentList,getComponentList,getContainerList,getContainerDetail,getDefaultComponent,getImagefsDetail,getImagefsList}` → the v2 handlers, `simulator/v3/executeScript` → `/simulator/executeScript`, `game/v3/cts/report` → static stub, `jwt/v3/refresh/token` → refresh. 7.0 serializers checked against our output: EnvLayerEntity/EnvListData/GameEnvConfigEntity/BaseResult required fields unchanged (7.0 adds optional `dotnet_runtime`, `sub_type`, `sync_type`).
- 7.0 JWT refresh reply `{code,msg,data:{access_token,refresh_token}}` echoing the caller's token (7.0 RefreshResponse has no `token` field).
- `simulator/v3/getComponentDetail?id=` answered from our own catalog (7.0 plugin uses it to resolve a component download source; XiaoJi does not know our ids).
- Report stubs (never forwarded): `simulator/v3/diagnosis/launch-status`, `events/v3/device-performance-session-summary`. Heartbeat stays on the existing is60 stub.
- Everything else under `/v7`/`/v7p` → `https://landscape-api-oversea.vgabc.com` with the caller's headers kept (7.0 signs in headers; `token` is not signed) and `token` swapped for the shared real token. The old generic proxy (header-stripping, 5.x host) is untouched for every other client.
- Local harness `tools/pcengine-plugin-700/worker_local_test.mjs` (old vs new Worker, fake network = repo files): 27 existing /v6, /v6p, bare and schema-5/7 requests give byte-identical responses and upstream calls; 21 new /v7p checks pass.

**Proof level:** compiled + local Worker tests only. NOT device-tested, Worker NOT deployed, release NOT created.

**Device test still owed:** host (other agent) must accept the plugin (signer policy / "force Insecure validation" port, manifest via `/v7`); plugin download + install from our manifest; plugin uses `/v7p` (zero XiaoJi Gin hosts in its logs); env Online on a debuggable build; firmware 1.4.2 install on 7.0 (7.0 may want a newer imagefs — not checked); a game launch (launch gate stub); HTTP/1.1 imagefs download complete; Component Manager inject → picker → launch; logcat for FATAL/VerifyError (the dead code after the early returns is normal for ART, not proven on device).

**Follow-up 2026-12-12 ~23:00 EST — checked against the 7.0 HOST parser (porter asked about a "new, larger" schema-50 format):**
- The 7.0 host fetches `game/mobile/v1/plugin/latest` (`e96.c`, query `plugin_name`/`plugin_version`/`schema_version`) and decodes `BaseResult<JsonObject>` (`gva.s`; success = `code` 200, `y03.Success`). `qzd` then picks the parser by keys: if the data has none of the `sys.a` keys (`plugin_id`, `version_name`, `abi`, `descriptor*`, `catalog_sha256`, `*_generation`, `min_artifact_floors`, `selected_artifacts`, `route`, …) it uses the COMPACT parser `uit.e`, otherwise the extended one (`mys` serializer: descriptor + closure generations). Compact is still fully supported for PC Engine: `uit.e` → `git` → `uit.h` → `yit` → `s1` → `uit.b`, which builds the candidate identity from the DOWNLOADED APK (versionName, ABI, sha256). So our compact reply stays; no extended shape needed.
- Compact rules (smali `uit.e`, `uit.g/p/o`, `bor.f`): `plugin_name` = sent value, `schema_version` = 50, `update_type` "plugin" ("app"/"unavailable" = no install), every text field a JSON **string**, `plugin_version` > 0, `apk_url` https/no query/no fragment, `md5` 32 hex (required), `sha256` 64 hex (optional), `file_size` a non-string non-negative integer, only integers anywhere (canonical-JSON hash). Our reply meets all of them.
- **Found and fixed:** the compact download (`mit`, final-URL callback `v1t` case 8) requires the URL the bytes finally came from to EQUAL `apk_url` and to pass `uit.o` (no query). A GitHub release asset 302s to `objects.githubusercontent.com/...?X-Amz-...`, so it can never pass on 7.0. Schema 50 now declares `https://bannerhub-api.the412banner.workers.dev/v7/pcengine-plugin/pcengine-201-50-bannerhub-v7.apk`; the Worker fetches that file from the release (redirects followed server-side) and streams it back as a plain 200 with the release Content-Length (`PCENGINE_PLUGIN_FILES_V70`, also the re-signed 200 for rollback). Content-Length must equal `file_size`, and sha256 + md5 of the bytes must match. Schema 5/7 keep their GitHub URLs (6.x hosts follow redirects, proven).
- **Signer:** 7.0 has no `ValidationStrategy` any more and never compares the plugin certificate with the app or a pin. It only requires a non-empty signer (`gtj` "Candidate APK has no readable valid signer", `ky` → `cmr.g`, `dlp` "Installed PC artifact has no readable signer"). Other install checks: package = `com.xiaoji.egggame.plugin.pcengine`, versionCode = manifest `plugin_version`, versionName printable ≤128 (`djr.b`), `SCHEMA_VERSION` = 50, `ABI` = arm64-v8a, `BUILD_HASH` printable ≤256 (`slr.g`), installed file sha256 = downloaded sha256, entry class `closeBridgeForHost` shape (`qpr`), class_index built by the host from the APK at install. The 201-50 APK meets all of them (aapt + apksigner). The Game Library `assets/plugin/capabilities.json` rule does not apply to PC Engine.
- Local harness now also models the 7.0 host: parses the `/v7` reply with the rules above and downloads `apk_url` from the Worker, checking length, sha256 and md5 against the built APK: pass (plus the 27 unchanged-behaviour checks).

**Follow-up 2026-12-12 ~23:40 EST — bootstrap version check + token delete:**
- Edits 10 and 11 above (exact compare confirmed in smali: `c79.smali:8045`; `hy.b` callers `jna.smali:2910/3745`). APK rebuilt: md5 `68ddcfc7…`, sha256 `27f344eb…` (previous `06888ff5…` superseded, kept locally only). Re-decoded dex matches the patch source for every edited class.
- Worker: schema-50 md5/sha256 updated; `/v7`/`/v7p` never return 401 now — upstream HTTP 401 or body code 401/100008/100009 on the v7 passthrough (and on the loading-tips/config branch when `is70`) becomes HTTP 200 `{code:500, msg:"BannerHub: upstream refused the shared token"}`. The Worker's own v7 handlers never produce 401. `/v6` and bare traffic on the shared branch are unchanged (tested old == new with a 401 upstream).
- Local harness: all pass (27 unchanged-behaviour checks, v7 routes, 7.0 host contract incl. download of the new APK, 401/100008 masking).

**Deploy steps (await user go):** 1) `gh release create pcengine-plugin-700 --prerelease --target <full sha>` with both APKs (+ sha256 in notes); 2) check the release asset is 24,868,600 B with md5 `68ddcfc7…`, and after step 3 that `https://bannerhub-api.the412banner.workers.dev/v7/pcengine-plugin/pcengine-201-50-bannerhub-v7.apk` answers 200 directly (no redirect) with the same length/md5; 3) deploy `bannerhub-worker.js` from this branch via the CF REST API keeping all 6 bindings; 4) live checks: `/game/mobile/v1/plugin/latest?schema_version=7&plugin_name=pcengine` still returns 111, `schema_version=50` returns 201, `/v6p/simulator/v2/getImagefsDetail` still 1.4.2, `/v7p/simulator/v3/getAllComponentList` 630 rows. Rollback: point `'50'` at the re-signed 200-50 (pluginVersion '200' — devices that already have 201 will not downgrade; clear plugin data) or redeploy main.

## 2026-09-27 — Component Manager v2 built (pre14)

- bannerhub-revanced `f34f537` = pre14 (staged): manual inject of `.wcp` (tar zstd/xz/gzip/plain) and driver `.zip` with per-category layout mapping (vendored XZ decoder), plus the 3.8.1-style download screen over the same 7 sources (Arihany WCPHub, Kimchi/StevenMXZ/MTR/Whitebelyash drivers, Nightlies feed, Nightly builds). Registers via `sp_bh_injected_components`, read by plugin -p4 (109-7, live). Not device-tested.
- Rollback unchanged: `rollback-631-pre12` (app), `rollback-631-plugin-p3` (Worker → -p3).

## 2026-09-27 — status note before context compaction (Component Manager)

- pre13 (`3699dfc`, staged) + plugin 109-7 (-p4, Worker `de6847a`) = Component Manager v1: `.tzst` archives + extracted folders only. Device test pending (test file `/sdcard/Download/inject-test/Injected_Turnip_V31_test.tzst`).
- User requirement: parity with 3.8.1 means `.wcp` and `.zip` inputs too (the community formats; tzst is only our catalog's format). Next slice: unzip on device → extract into `usr/home/components/<name>/` in the plugin layout (driver `libvulkan_freedreno.so` + `meta.json`; DXVK/VKD3D `profile.json` + `system32/`/`syswow64/`; Box64/FEX dlls) → register `state:"Extracted"` — the folder path the -p4 loader already supports, so no plugin change needed.
- Rollback points unchanged: revanced `rollback-631-pre12`, api `rollback-631-plugin-p3` (Worker → -p3).

## 2026-09-27 — pcengine plugin 109-7 (-p4): Component Manager injected-components loader

- `pcengine-plugin-631` + `pcengine-109-7-bannerhub-v6-p4.apk` (27,757,319 B, md5 `b1baa337…`, sha256 `dac368dc…`) = -p3 + a hook in the plugin's registry manager constructor that, on every `:pcengine` start, loads the host's `sp_bh_injected_components` prefs (same JSON shape as `sp_winemu_unified_resources` values) through the plugin's own generic loader and registers each entry as a component (skipped if the registry already has that name Extracted/INSTALLED). Reflection-loaded helper class in classes2.dex because classes.dex is at the 65,535 method-ref cap. versionCode 109 / versionName 109-7.
- Worker `de6847a`: schema-7 manifest → 109/-p4. Schema 5 and firmware untouched. Rollback: tag `rollback-631-plugin-p3` (Worker → -p3).
- App side (bannerhub-revanced `3699dfc`, pre13): Component Manager under Banner Tools → Components: inject `.tzst`/folders from storage, list, remove; writes the injected prefs + copies into the plugin's own component paths.

## 2026-09-27 — CHECKPOINT before the Component Manager / injector (option B)

State to roll back to if the injector work goes wrong:
- bannerhub-revanced: branch `feat/gog-rust-engine-631` @ `258b5cf` = tag **`rollback-631-pre12`** (pre12 APK in `/sdcard/Download/BannerHub-631-pre12/`, sha256 `58af392f…`). `gamehub-631-build` still @ `1f383ae` (pre7 line, tag `rollback-631-pre7`).
- bannerhub-api: main @ `aa936e0` = tag **`rollback-631-plugin-p3`**; Worker deployed from it (schema 7 → `pcengine-108-7-bannerhub-v6-p3.apk`, md5 `ff4d0c66…`; schema 5 → -h1e 100; firmware 1.4.2). Older plugin builds (-p1 `0f03c851…`, plain 107-7 `72619fc5…`) stay on release `pcengine-plugin-631`.
- Plugin build lineage: `~/pcengine-work/631/repack_p3.py` (dex swap + res/uy.png badge + AXML versionCode/versionName). Rule: bump versionCode AND versionName together as `<code>-<schema>`.

Plan (option B): plugin repack -p4 adds one unconditional `mhb.r("sp_bh_injected_components", ComponentRepo, fn)` call after the unified store loads → user XML merged every start; host extension gets a Component Manager (inject from storage into usr/home/components/<name>/ + write COMPONENT:<name> record into the injected XML; list/remove; 5 categories) reached from Banner Tools. Recon: memory `project_bannerhub_v6_component_injector_631_recon`.

## 2026-09-27 — pcengine plugin 107-8 (-p2): BannerHub launch badge + auto-update versionCode

- `pcengine-plugin-631` + `pcengine-107-8-bannerhub-v6-p2.apk` (27,757,319 B, md5 `23444c4a…`, sha256 `1060257d…`) = -p1 + `res/uy.png` (the 240×72 "Powered by GAMEFUSION" launch-screen bitmap, the plugin's copy of the old host `wine_logo` slot) replaced with the BannerHub logo, and the binary manifest `versionCode` 107→108 so installed 107 plugins auto-update. versionName stays 107-7; SCHEMA_VERSION 7 / ABI meta untouched; v6 cert.
- Worker `99097e0`: schema-7 manifest → 108/-p2. Schema 5 and firmware surfaces unchanged (verified). Rollback: point the entry back at -p1.

## 2026-09-26 (night) — 6.x getAllComponentList de-dup + sluggish/ANR triage

- `c53b56f`: `is60` getAllComponentList now one row per (type,name) — first occurrence kept. `data/custom_components.json` carries 8 duplicate-name GPU-driver pairs (ids 1227/1228, 1237/1238, 1239/1240, 1241/1242, 1243/1244, 1232/1233, 1235/1236, 1290/1291: same name/version, distinct md5 — flagged in the 07-29 audit, never resolved). The 6.x plugin's component registry is name-keyed, so it flip-flopped `syncEntryMetadataIfNeeded` between the two rows on every catalog refresh. 5.x still gets the raw file. Deployed; /v6 + /v6p = 630 unique rows.
- ANR seen on the 6.3.1 plugin process (`PcEnginePluginSettingsHostActivity`, "Input dispatching timed out", 178% CPU at the ANR, stack dump failed). Two loops removed (heartbeat-401 token wipe → 30 s retries; duplicate-name reconcile); afterwards zero flip-flops / 401s / ANRs and the user reports it smoothed out. Root of the 167% burst not captured — watcher script `/data/local/tmp/bh_watch.sh` on the device dumps threads if it recurs.
- Open: rename the 8 duplicate pairs properly in `custom_components.json` (needs to know which build is which — base vs OneUI/sync?) so 5.x users can pick both.

## 2026-09-26 (late) — 107-7-p1 patched plugin + 6.x heartbeat stub + getImagefsList; 6.3.1 launch chain device-proven

- `6b8990d`: schema-7 manifest → `pcengine-107-7-bannerhub-v6-p1.apk` (27,757,319 B, md5 `0f03c8516f66275046118a171cf84f01`, sha256 `71960603…`) = XiaoJi 107-7 + the -h1e edits (Online catalog hosts → `…workers.dev/v6p`, HTTP/1.1 forced on the Ktor/OkHttp downloader, `ru4.waitPackages` imagefs/container poll). Deployment `7e2715ad…`.
- `4f1fb70`: `is60 && /heartbeat/game/*` → 200 stub. The 6.3.1 plugin POSTs `heartbeat/game/update` with the BannerHub fake token; proxied to XiaoJi that is a 401, and the plugin's TokenRefreshPlugin answers a 401 by deleting its `auth_token` row → its profile flow (Room join of `user_account` + current `auth_token`) goes null → every download observer (keyed by userId) becomes `emptyFlow` → "Download observer ended before terminal state" + never-ending spinners + a 30 s retry loop. Also `is60 && /simulator/v2/getImagefsList` → our 1.4.2 row in upstream's list shape (was a 402 passthrough). 5.x untouched (heartbeat still passthrough, verified). Deployment `9ffb0a95…` / version `22519911…`. ⚠️ CF propagation lag ~20–60 s after PUT.
- Device (BannerHub v6 1.0.0-631-pre3 Normal, `banner.hub`): plugin from our manifest ✓, catalog = ours ✓ (0 upstream URLs in egggame.db), firmware 1.4.2 from R2 ✓, ImageFs/Container/Components/Deps ✓ (6.3 s), Wine proton11.0-arm64x running ✓, game renders and runs (user-confirmed). Precondition discovered: the 6.3.1 plugin reads the logged-in user from the app DB (`user_account`/`auth_token` in `egggame.db`), not from the host's in-memory auth that Bypass-login fakes — rows were seeded by hand for this test; the durable fix belongs in the bannerhub-revanced Bypass-login extension.
- Rollback unchanged: tag `pre-631-plugin` / worker version `8d9f6df1…`; plain re-signed 107-7 still on the release.

## 2026-09-26 — pcengine plugin 107-7 for GameHub 6.3.1 (schema 7), keyed Worker manifest

### What changed
- Release `pcengine-plugin-631`: `pcengine-107-7-genuine.apk` (XiaoJi, sha256 `91e8b4e3…`) + `pcengine-107-7-bannerhub-v6.apk` (re-signed with the v6 keystore only, sha256 `5e6beaf0…`, md5 `72619fc5…`, 26,929,927 B). Pulled from a stock 6.3.1 install; upstream URL `gamehub-cdn.masnet.cn/uploads/plugin/20260923/207b400f….apk`.
- Worker `554e7dc`: `PCENGINE_PLUGIN_BY_SCHEMA['7']` → 107-7. `/game/mobile/v1/plugin/latest` picks by the host's `schema_version`; every other schema (6.1.x = 5) and the no-param default still return the -h1e 100 manifest byte-for-byte. Firmware/imagefs untouched (live-verified 1.4.2 on 5.x, `/v6`, `/v6p`).
- Deployed from pushed HEAD, live == repo (102,615 B), 6/6 bindings intact. Deployment `be4dab8f-46c8-449a-99aa-1f44e04a1565`, version `c8ae3997-7222-4197-9656-8fa48f6006e1`.

### Rollback
- Repo: tag `pre-631-plugin` = `refs/backup/20260926/pre-631-plugin` = `d1060a5`.
- Worker: previous deployment `d8d88b51-9548-4f42-8ce8-5b63b4eb5234` / version `8d9f6df1-a69f-41fc-b0dd-8ce12c48c322` (2026-07-31); local snapshot `.worker-backups/cfg_worker_deployed_20260926-195533.js` (== `d1060a5`'s `bannerhub-worker.js`). Redeploy that file with `.worker-backups/deploy-meta-bannerhub-api.json`.

### Not done
- 107-7 is re-signed only: XiaoJi's catalog host literals + no HTTP/1.1 fix inside it (the 610 `-h1e` plugin patches need re-deriving on 107-7 before component/firmware traffic from a 6.3.1 host routes through this API).
- `simulator/v2/getImagefsList` still falls through to vgabc (host has called it since 6.2.0).

## 2026-05-02 — GameHub 6.0 catalog + Worker hardening session

End-to-end session that moved 6.0 from "wrapper fix landed" to "fully documented + Steam working + zero unknowns in the type table."

### Catalog adds / bumps

- **`Fex_20260428` version_code 1 → 2** in `data/custom_components.json` (commit `93b16a6`). Matches the authoritative Xiaoji SharedPreferences entry. Binary on the GitHub release was already byte-identical to upstream — no re-upload, only the catalog version bump triggered a rebuild of all 22 generated endpoint files.
- **`Turnip_v26.2.0_R1` added** as a new entry (id 1297, type 2, 3.21 MB, md5 `c1ea3d75…`). Binary uploaded to the `Components` GitHub release; `npm run build` regenerated catalog files. Same commit `93b16a6`.
- **Earlier hand-edit (`caf1c20`) was wrong** — it edited the generated `simulator/v2/getAllComponentList`/`getComponentList` files directly, which would have been clobbered on the next build. Rectified by moving the change to `data/custom_components.json` and rebuilding properly.

### Worker behavior changes (all gated to `/v6/`, 5.x untouched)

- **Steam type 7 → 8 remap on `/v6/`** (commit `163b4be`, deployment_id `84eb21e4…`). New helper `remapSteamFor60(e)` runs in both `getComponentList` and `getAllComponentList` BEFORE the type filter, so a 6.0 client requesting `type=8` actually receives the promoted entries. 5.x clients keep type 7 via the pass-through path.
- **Steam client allowlist on `/v6/`** (commit `5114722`, deployment_id `59317385…`). New `keepForSteamClientAllowlist60(e)` predicate + `ALLOWED_STEAM_CLIENTS = new Set(['steam_client_0403'])`. Drops upstream's `steam_9866232/233` from `/v6/` responses while keeping them visible on the 5.x path. 6.0 picker now sees only `steam_client_0403`.
- **`isSteam` (camelCase) mirror on `/v6/getContainerList`** (commit `76aa2f5`, deployment_id `d623e44…`). Dedicated handler before the `GITHUB_ROUTES` generic catch-all. For each container, mirrors `is_steam` → `isSteam` verbatim — values 1, 2, 0 preserved. 5.x containers still pass through with snake-case `is_steam` only.
- **Removed dead `is_steam` default from `reshapeFor60`** (same commit). Was setting snake-case `is_steam = 0` on every component — wrong field name (6.0 reads `isSteam` camelCase) AND wrong category (the flag belongs on containers, not components). 6.0 never read it.

### Live verification snapshots after each deploy

- `/v6/getComponentList?type=8` → 1 entry (`steam_client_0403`)
- `/v6/getComponentList?type=7` → 0 entries (bucket emptied by remap)
- `/v6/getAllComponentList` Steam-named entries → only `steam_client_0403` at type 8 (plus type-5 agents `steamagent`, `SteamAgent2`)
- `/v6/getContainerList` → 10 containers, all carry `isSteam` (6 at value 1, 4 at value 2)
- `/simulator/v2/getContainerList` (5.x) → 10 containers, `isSteam` absent on all, snake-case `is_steam` preserved (6 at 1, 4 at 2)
- `/v6/getAllComponentList` components → zero entries carry either `is_steam` or `isSteam` (dead default removed)

### README hybrid restructure (commits `6db016a` + cascade through `6a1d878`)

User picked Option C (hybrid) over Options A (additive) and B (full restructure) after evaluating three rendered HTML previews saved to `/storage/emulated/0/Download/`. Hybrid = additive at the global level + targeted clarity fixes:

1. **Heads-up callout** at the top — points readers from the implicitly-5.3.5 default content to `§ GameHub 6.0 support`.
2. **Renamed** existing `## Component Types` → `## Component types (GameHub 5.3.5)` so the table isn't presumed universal.
3. **Added `bannerhub-revanced`** row to the Related Repositories table (was overdue — that repo is the 6.0 client).
4. **New `## GameHub 6.0 support` H2** between the renamed 5.3.5 table and `## Directory Structure`. Subsections: client identification (`/v6/` gate), endpoint behavior table, `reshapeFor60` field changes, 6.0 component-type table, Steam handling (clients + agents + `isSteam` containers), install bootstrap, known gaps.

Cascade fixes that landed alongside:
- Dropped undefined "sidecar" jargon from type-3/4 status cells (`a466f9b`).
- Promoted types 2/3/4 from 🟡 → ✅ after user confirmed end-to-end picker → download → game-launch on device (`b4c42b5`).
- Updated table intro to count 4 confirmed rows (`a00a09e`).
- Collapsed the two Steam rows (type 7 + type 8) into a single divergence row keyed on the 6.0 type (`d92909a`).
- Promoted type 8 (Steam) to ✅ confirmed live after on-device test of the type-7→8 remap (`207b4d3`).
- Promoted type 5 (Games / Steam agents) and type 6 (Libraries / Runtime deps with vcredist/dotnet examples) to ✅ confirmed after user clarified upstream classifications (`41dd937`, `ed77791`).
- Updated the `is_steam` subsection → `isSteam on containers (not components)` after the camelCase mirror landed (`6a1d878`).

**Final state of 6.0 type table: 7/7 confirmed (1, 2, 3, 4, 5, 6, 8) — zero 🟡 rows. Only known divergence: Steam clients (5.3.5 type 7 → 6.0 type 8). Steam agents stay type 5 in both versions.**

### Empirical receipts checked into the repo

- `data/sp_winemu_strings_by_type.txt` (376 lines, commit `2d33dee`) — every `COMPONENT:*` key the 6.0 host wrote to `sp_winemu_unified_resources.xml` on a real device, grouped by type. Linked from the 6.0 type table intro.
- `data/sp_winemu_all_components12_by_type.txt` (365 lines, commit `7c4b398`) — every component the upstream `sp_winemu_all_components12.xml` catalog ships, grouped by type. Linked from the 5.3.5 type table intro.

### Open follow-ups
- Probe whether XiaoJi added any **type 9+ categories** in the KMP rewrite (only known unknown in the type space).
- The `convert-drivers.ts` script header still has `GITHUB_REPO = 'Producdevity/gamehub-lite-api'` — wrong repo (upstream of this fork). If anyone runs it as-is, the GitHub upload step targets the upstream's release, not ours. Worth fixing before next driver batch import.
- `ADDING_NEW_COMPONENTS.md` is silent on `.wcp` / `.zip` / `.tar.xz` format flexibility — host-side `ComponentInjectorHelper.java` detects format by magic bytes (PK / zstd / xz). Only `.tzst` is documented as the canonical on-release format here. Consider a short "Accepted formats" addendum.

## 2026-05-06 — VKD3D-Proton 3.0.1 catalog adds

Upstream VKD3D-Proton tagged `v3.0.1` at commit `3b10bd7a` (2026-05-06, same SHA as the prior `v3.0b` master HEAD plus the changelog commit). Added the Winlator WCP Hub stripped builds to the catalog so 6.0 picker exposes them.

### Catalog adds (commit `a83d3b8`)

- **`vkd3d-proton-3.0.1` added** (id 1298, type 4, 3.13 MB, md5 `83de62e6…`). Source: `/storage/emulated/0/Download/vkd3d-repack/vkd3d-proton-3.0.1.wcp` from WCP Hub. Repacked `.wcp → .tzst` with `profile.json` stripped (catalog convention — verified against the existing `vkd3d-proton-3.0b` component which also lacks a profile.json). DLL sha256 hashes preserved bit-identically through the repack.
- **`vkd3d-proton-arm64ec-3.0.1` added** (id 1299, type 4, 3.14 MB, md5 `61957eab…`). Same source/process for the ARM64EC variant. First arm64ec VKD3D entry in the custom catalog — earlier versions (3.0a/3.0b/2.x) ship standard-only.
- Both binaries uploaded to the `Components` GitHub release as `<md5>.tzst`. `npm run build` regenerated 21 endpoint files. Pushed to `master` and `main`.

### Repack process (.wcp → catalog .tzst)

WCP Hub `.wcp` files are zstd-compressed tar with `system32/`, `syswow64/`, AND `profile.json` (Winlator's per-component manifest). Catalog `.tzst` files are zstd-compressed tar with `system32/` + `syswow64/` only — no `profile.json`. Conversion: extract → delete `profile.json` → `tar -cf - … | zstd -19`. md5 and file_size are recomputed after repack (the strip changes both).

## 2026-05-06 — SMXZ Turnip backlog catalog adds

Backfilled the StevenMXZ/Adreno-Tools-Drivers releases from `v27.1` (2026-03-30) through `v30` (2026-05-01) into the catalog as type 2 GPU drivers, ids 1300-1308 (commit `c8f5479`). Single push, all 9 binaries uploaded as `<md5>.tzst` to the `Components` release.

### Naming — `SMXZ_` prefix to disambiguate from existing entries

StevenMXZ's `Turnip_v26.2.0_R1.zip` ships `vulkan.ad07XX.so` (Adreno 07xx Mesa Main test driver), while the existing catalog `Turnip_v26.2.0_R1` (id 1297) is from Banners-Turnip and ships the standard `libvulkan_freedreno.so`. Same upstream release tag name, different binaries — would collide in the picker. All SMXZ entries get an `SMXZ_` prefix to keep them visually distinct. Future imports from this repo should follow the same convention.

### Adds (commit `c8f5479`)

| id | name | source release | size |
|---|---|---|---|
| 1300 | `SMXZ_Turnip_Gen8_V27` | v27.1 | 1.82 MB |
| 1301 | `SMXZ_Turnip_Autotuner_v26.1.0` | v26.1.0_auto | 2.45 MB |
| 1302 | `SMXZ_Turnip_v26.2.0_R1` | v26.2.0-R1 | 2.47 MB |
| 1303 | `SMXZ_Turnip_Gen8_V28` | v28 | 2.48 MB |
| 1304 | `SMXZ_Turnip_v26.2.0_R2` | v26.2.0-R2 | 2.47 MB |
| 1305 | `SMXZ_Turnip_Gen8_V29` | v29 | 1.88 MB |
| 1306 | `SMXZ_Turnip_v26.2.0_R3` | turnip_v26.3.0_r3 (asset is R3) | 1.88 MB |
| 1307 | `SMXZ_Turnip_v26.2.0_R3_OneUI` | turnip_v26.3.0_r3 (OneUI variant) | 1.88 MB |
| 1308 | `SMXZ_Turnip_Gen8_V30` | v30 | 1.88 MB |

The `Gen8_*` line targets the Adreno A8xx Snapdragon Gen8 SoCs; the `v26.2.0_R*` and `Autotuner` line target Adreno 07xx with custom shader libraries. Both ship as Adreno-tools-style ZIPs with `meta.json` + `*.so`.

### ZIP → tzst repack (Adreno-tools format)

Mirrors `add-components.py`'s repack path so md5s are reproducible: extract ZIP → tar with `sorted(os.listdir(extract))` → `zstd -19`. Output preserves the original `meta.json` + `.so` (unlike the WCP→tzst flow, which strips `profile.json`). Existing `Turnip_v26.2.0_R1` (id 1297) was repacked the same way — its tzst contains `./libvulkan_freedreno.so` only because the underlying zip from Banners-Turnip ships only the `.so`, no `meta.json`.

## 2026-05-06 — Picker ordering: newest-at-bottom for types 1/2/4 (commit `166dd9f`)

Flipped the in-app picker order for **Box64/FEX (type 1)**, **GPU drivers (type 2)**, and **VKD3D (type 4)** so newer entries appear at the **bottom** of each list. DXVK (3), Games (5), Libraries (6), and Steam (7) keep their existing ordering — newest-first for manifests, name-sorted for simulator endpoints. Honored consistently in both per-type manifests and the cross-type simulator endpoints, so the order is the same regardless of which path the client takes.

### Implementation

- **`src/registry/registry.ts`**: exported new `PICKER_NEWEST_LAST_TYPES = new Set([1, 2, 4])` as the single source of truth. Added `sortByIdAscending()` method. Modified the (misnamed) `sortByTypeAndIdDescending()` to: keep type-asc grouping, switch to id-asc within types in the set, fall through to name-with-numeric-collation for everything else.
- **`src/generators/manifest-generator.ts`**: imports `PICKER_NEWEST_LAST_TYPES` and conditionally picks `sortByIdAscending` vs. `sortByIdDescending` based on type.
- **`src/generators/simulator-generators.ts`**: unchanged — the registry change flows through automatically since both `getAllComponentList` and `getComponentList` go through `sortByTypeAndIdDescending`.

### Verified live (post-Pages rebuild)

```
VKD3D:       [7, 59, 208, 356, 384, 1298, 1299]   ← newest at bottom (1299)
GPU drivers: 251 entries, ends [1304, 1305, 1306, 1307, 1308] ← SMXZ Turnips at bottom
Box64/FEX:   32 entries, ends [1157, 1159, 1294]  ← Fex_20260428 at bottom
```

### Open follow-up

- The registry method `sortByTypeAndIdDescending` is now even more of a misnomer (sorts asc for some types, by name for others). Worth renaming to `sortForListEndpoints` in a future cleanup pass. Skipped here to keep the diff minimal — name change would touch the two call sites in `simulator-generators.ts` and any future grep readers.

## 2026-05-06 — WHITE A8xx Turnip backlog catalog adds (commit `f09f417`)

Backfilled the whitebelyash/freedreno_turnip-CI A8xx Gen8 line from `tu_v25` (2026-04-15) through `tu_v26` (2026-05-05) — 5 entries, ids 1309-1313:

| id | name | source release |
|---|---|---|
| 1309 | `WHITE_A8xx_Turnip_v25` | tu_v25 |
| 1310 | `WHITE_A8xx_Turnip_v25.1` | tu_v25.1 |
| 1311 | `WHITE_A8xx_Turnip_v25.2` | tu_v25.2 |
| 1312 | `WHITE_A8xx_Turnip_v25.3` | tu_v25.3 |
| 1313 | `WHITE_A8xx_Turnip_v26` | tu_v26 |

### Naming convention codified

`WHITE_` mirrors the `SMXZ_` precedent established earlier today. Both StevenMXZ and whitebelyash publish A8xx Gen8 turnip builds and would naming-collide without prefixes. Banners-Turnip remains the unprefixed default. Convention saved to memory (`feedback_bannerhub_api_driver_prefixes.md`) so future imports auto-apply.

## 2026-05-07 — Firmware 6.0 bump 1.3.4 → 1.3.5 (commit `687a9ac`)

Replaced the 6.0 firmware served on the `/v6/` gate. Same single endpoint, same gating logic, just newer asset.

### What changed
- `bannerhub-worker.js` `getImagefsDetail` 6.0 branch:
  - `version: '1.3.4'` → `'1.3.5'`
  - `version_code: 24` → `25`
  - `download_url`: `imagefs_v134.zst` → `imagefs_v135.zst`
  - `file_md5`: `76a186c04196c0ffe31ea1ab88705b83` → `d2242c284e42cbbe49289caf4506b95d`
  - `file_size`: `168,890,206` → `171,913,896` (~164 MB)
- New asset uploaded to `Components` release on `The412Banner/bannerhub-api`. Source: user-provided `imagefs_v135.zst` from device.
- `imagefs_v134.zst` kept on the release as rollback safety per user direction.

### Deploy
Curl REST PUT to `accounts/{acct}/workers/scripts/bannerhub-api` with KV-binding metadata block (per memory's no-wrangler pattern). `success: true`, etag `2668f3acc1bab28bd9f5656cc9b59b4860de0f5f268a15b0081e425412e61b95`.

### Verification (live)
- `GET /v6/simulator/v2/getImagefsDetail` → `version: "1.3.5"`, new url/md5/size ✅
- `GET /simulator/v2/getImagefsDetail` (no `/v6/`) → `version: "1.3.3"` from static `imagefs.zst` (5.x path untouched) ✅
- `HEAD imagefs_v135.zst` → 200, redirected to GitHub blob-storage CDN ✅

## 2026-05-07 — vjoy/Scheme cloud-share login bypass (Worker-side)

### Symptom
6.0.1 added a "cloud share schemes / vjoy layouts" UI screen. On all BannerHub variants the screen showed **"Please login first"** even with our login bypass active. Proven via logcat:
```
VJoy_MainRecommend: loadFeedPage error(...): Business(code=401, message=Please login first)
```

### Diagnosis
- **The 401 is server-side**, not a client gate. Bypass-login makes the *client* think it's logged in, so the client makes the request — but the request goes upstream **unauthenticated** and upstream rejects.
- Captured the request shape via temporary debug-intercept that wrote to `bannerhub_debug_*` KV keys. The vjoy feed is `GET /v6/vcontroller/recommendMapList?game_id=0&is_official=2&page=1&page_size=20` with headers `clientparams`/`sign`/`time` for integrity but **no token header, no token in query, no Authorization**. The client just doesn't include any auth credential for this endpoint family.
- Existing worker fall-through proxy strips ALL incoming headers (only sets `Content-Type`) and forwards GETs as-is with no token injection. Result: upstream sees an anonymous request → 401.

### Fix
New custom handler covering the full vjoy/Scheme endpoint family:
- `vcontroller/*` (recommendMapList, shareMap, getMapByShareCode, etc.)
- `simulator/configList`, `simulator/getConfigById`, `simulator/shareConfig`, `simulator/deleteShareConfig`, `simulator/reportConfigApply`
- `readLayoutType/*`, `writeLayoutType/*`

Handler logic:
1. Read `bannerhub_token` from `TOKEN_STORE` KV (the rotating-real-token already maintained for other endpoints).
2. Forward all original request headers verbatim, dropping only hop-by-hop and CF-injected ones (`host`, `connection`, `content-length`, `cf-*`, `x-forwarded*`, `x-real-ip`).
3. Inject `token: <realToken>` header.
4. For POST: also swap any in-body `token` field and recompute the `sign` via the existing `generateSignature()`.
5. Forward to `landscape-api.vgabc.com`; pass response through.

### Verification
Live test with the captured request reproduces:
```
code: 200, msg: Success
data: {list: [...real vjoy layouts...], page: 1, page_size: 20, total: ...}
```
Real entries returned: "GTA5专用按键" (id 1, downloadCount 14882), "Gamehub 2" (id 13, downloadCount 5355), etc.

### Deploy
Curl REST PUT to `accounts/{acct}/workers/scripts/bannerhub-api`. `success: true`.

### Commit pending
After device-confirm, push to master + main.

## 2026-05-08 — Firmware 6.0 bump 1.3.5 → 1.3.6

Same shape as the 1.3.4 → 1.3.5 cutover. Single endpoint touched, `/v6/` gate untouched, 5.x path stays on 1.3.3.

### What changed
- `bannerhub-worker.js` `getImagefsDetail` 6.0 branch:
  - `version: '1.3.5'` → `'1.3.6'`
  - `version_code: 25` → `26`
  - `download_url`: `imagefs_v135.zst` → `imagefs_136.zst`
  - `file_md5`: `d2242c284e42cbbe49289caf4506b95d` → `bc95fcb8dc02dac7d61e1be7dd374aeb`
  - `file_size`: `171,913,896` → `171,913,961` (+65 bytes vs 1.3.5)
- Comment block at line 501 + the endpoint comment updated `1.3.5` → `1.3.6`.
- New asset `imagefs_136.zst` uploaded to `Components` release on `The412Banner/bannerhub-api`. Source: user-provided file in Downloads, dated 2026-05-08 04:23.
- `imagefs_v135.zst` kept on the release as rollback safety per user direction (matches v134 retention pattern).

### What's actually different in 1.3.6
File listing identical to 1.3.5 (7,799 entries, byte-for-byte). The only meaningful delta is `usr/lib/libGameScopeVK.so` — rebuilt, **2,218,920 → 2,218,904 B (-16 B)**, MD5 `17993261…` → `6d611691…`. Same Vulkan ICD JSON (`api_version 1.3.216`). Looks like a quiet recompile of the AI Frame Generation compositor; no UI-surfaced version change.

### Deploy
Curl REST PUT to `accounts/{acct}/workers/scripts/bannerhub-api` with the same KV-binding metadata block as the v135 cutover.

### Verification (live)
- `GET /v6/simulator/v2/getImagefsDetail` → `version: "1.3.6"`, new url/md5/size
- `GET /simulator/v2/getImagefsDetail` (no `/v6/`) → still `version: "1.3.3"` from static `imagefs.zst` (5.x path untouched)
- `HEAD imagefs_136.zst` on the Components release → 200

### `base.tzst` verification (separate check, same day)
User had a `base_136.tzst` in Downloads (40,612,198 B, MD5 `3d5c31b1346985d582f04d239004b4d7`); compared byte-for-byte against the live `base.tzst` the API serves at `Components/base.tzst`. Result: **byte-identical**. XiaoJi did not change the Wine-prefix scaffold for 1.3.6 — `libGameScopeVK.so` rebuild is the only payload delta. No worker change needed for `base`; existing entry id 8 / type 5 / version 1.0.0 / code 1 still points at the correct blob.

## 2026-05-08 — Proton 11 ARM64EC v1.0.0 → v1.0.1 (sub_data added)

GameHub's new unified-resources XML (firmware 1.3.6 / GameHub 6.0.1) bumped `CONTAINER:proton11.0-arm64x` from `version 1.0.0 / versionCode 1` to `version 1.0.1 / versionCode 2` and added a `subData` block — the only Proton container that previously lacked one. Main wine tarball (`wine_proton_11.0_arm64x.tar.zst`, md5 `ffcaf1de…44c`, 240,592,439 B) is unchanged: byte-for-byte identical between the upstream v1.0.0 release and the v1.0.1 file the user pulled today (verified via `cmp -l` exit 0 + matching SHA256).

### What changed
- New asset `f71af255a6cd68348da825dcd698df76.tzst` (32,316,723 B, md5 self-named) downloaded from `zlyer-cdn-comps-en.bigeyes.com/ux-landscape/pc_zst/f71a/f2/55/…` and uploaded to `Components` release on `The412Banner/bannerhub-api`.
- `data/containers.json` id=11: bumped `version 1.0.0 → 1.0.1`, `version_code 1 → 2`, added `sub_data` block (sub_file_name = parent's md5 `ffcaf1de…44c.tzst` per convention; sub_download_url + sub_file_md5 = `f71af255…`).
- `simulator/v2/getContainerDetail/11`: same three fields updated.
- `simulator/v2/getContainerList`: id=11 entry updated identically.

### Why
Proton 11 was the lone outlier in `containers.json` without a `sub_data` block — every other Proton/Wine container shipped one. With XiaoJi now publishing a companion tarball for it, our /v6/ clients should serve the same shape so the unpacker has access to whatever is in the new sub-file.

### Verification (live)
Pages deploy run `25572650189` succeeded in 9s after pushing master → main (master alone is not enough — Pages source is `main`).

- `GET https://the412banner.github.io/bannerhub-api/simulator/v2/getContainerDetail/11` → `version: "1.0.1"`, `sub_data` populated ✅
- `GET https://bannerhub-api.the412banner.workers.dev/v6/simulator/v2/getContainerDetail?id=11` → identical, with `sub_data` ✅
- `GET https://bannerhub-api.the412banner.workers.dev/v6/simulator/v2/getContainerList` → id=11 entry has `sub_data` + `isSteam: 1` mirror ✅
- `HEAD .../Components/f71af255a6cd68348da825dcd698df76.tzst` → 200, 32,316,723 B ✅

### Worker not redeployed (intentional)
`/v6/getContainerDetail` (worker.js:624-638) and `/v6/getContainerList` (worker.js:866-879) are pure proxies — every request runs `fetch(${GITHUB_BASE}${path})` against Pages. No worker-side cache, no inlined data. Worker picked up the new Pages content on the very next request post-deploy. Worker only needs a redeploy when its own behavior changes (new endpoint, new reshape rule, new gate). Catalog/data bumps ship via Pages alone.

---

## 2026-05-09 — `FEXCore-2605` added (commit `1f3dc69`)

New FEXCore release dropped — added to the catalog via the standard `add-components.py` pipeline.

### Catalog entry
- **id 1314, name `FEXCore-2605`, type 1** (Box64/FEX), version `2605`, version_code 1
- **file_md5** `02fc4d33b36a3cb6df08030962303405`, **file_size** 1,105,631 B (1.05 MB)
- **download_url** `https://github.com/The412Banner/bannerhub-api/releases/download/Components/02fc4d33b36a3cb6df08030962303405.tzst`
- Source `.wcp` came from `/storage/emulated/0/Download/FEXCore-2605.wcp` (1.62 MB before recompression)
- Profile inside: `type=FEXCore`, `versionName=2605`, files `system32/libarm64ecfex.dll` + `system32/libwow64fex.dll` (so it slots straight into ARM64EC + WoW64 paths just like the prior 25xx/26xx entries)

### One pre-step before running the script
The upstream `profile.json` has no `name` field — the script's fallback uses `versionName` ("2605"), which would have committed as bare `"2605"` and required a post-hoc rename commit (cf. `4f88c6b`). Patched in `name: "FEXCore-2605"` before repacking, so the entry landed with the correct prefix on first commit. No follow-up rename needed.

### Verification
- `git log --oneline -1` → `1f3dc69 feat: add 1 component(s) — FEXCore-2605`
- `git push origin master` ✅, `git push origin master:main` ✅ (Pages-from-main rule honored)
- `HEAD https://github.com/The412Banner/bannerhub-api/releases/download/Components/02fc4d33b36a3cb6df08030962303405.tzst` → 302 redirect to release-assets blob ✅
- `data/custom_components.json` entry present with id=1314 and matching md5
- `npm run build` regenerated all manifest endpoints (script wouldn't have committed otherwise)

### Worker not redeployed
Catalog-only change. Pages serves the regenerated manifest files; the worker passes through unchanged. Same pattern as the Proton 11 v1.0.1 catalog bump on 2026-05-08.

---

## 2026-05-10 — 6.0 Firmware v1.3.6 → v1.3.7 (worker /v6/ branch + sidecar)

GameHub's unified-resources XML bumped `IMAGE_FS:Firmware` to `1.3.7 / versionCode 27`. Upstream payload at `https://uxdl.mac520.com/ux-landscape/pc_zst/82e9/82/61/imagefs.zst` (md5 `82e98261…`, 171,913,811 B). 5.x stays pinned at 1.3.3 — only the 6.0 worker branch + sidecar asset move.

### What changed
- New asset `imagefs_137.zst` (171,913,811 B, md5 `82e98261e4dbe0a59bbdf2d390ac771d`) uploaded to the `Components` release alongside the existing `imagefs_136.zst` (kept for rollback) and `imagefs.zst` (5.x's 1.3.3 binary, untouched).
- `bannerhub-worker.js:830-857` inline `/v6/` JSON updated: `version 1.3.6 → 1.3.7`, `version_code 26 → 27`, `download_url …imagefs_136.zst → …imagefs_137.zst`, `file_md5 → 82e98261…`, `file_size → 171913811`. Comment bumped to "5.x stays on 1.3.3 / 6.0 gets 1.3.7."
- Pages source (`data/imagefs.json` + `simulator/v2/getImagefsDetail`) **NOT changed** — 5.x must keep serving 1.3.3 per the 5.3.5-pinned variant strategy.

### Incident note — restore during this session
Initial draft of this change clobbered `imagefs.zst` on the release with 1.3.7 content (intending to ship Pages-side too). Caught before commit: 5.x clients in the wild would have failed md5 verification against the still-1.3.3 advertised manifest. Recovery:
1. Pulled the original 1.3.3 binary from `Producdevity/gamehub-lite-api` release (mirror source from `0185126`, md5 `27fd5164…` confirmed) → re-uploaded as `imagefs.zst` to The412Banner release with `--clobber`.
2. Reverted local edits to `data/imagefs.json` + `simulator/v2/getImagefsDetail` via `git checkout`.
3. Re-uploaded 1.3.7 content under the sidecar name `imagefs_137.zst`.
Live state restored before any clients saw the broken manifest/binary mismatch (window <10 min).

### Verification (live)
Worker deployment id `a5489569985749d69a87d6b58dd01fa2`, modified `2026-05-10T23:52:55Z`.
- `GET /v6/simulator/v2/getImagefsDetail` → `version=1.3.7, vc=27, md5=82e98261…, size=171913811, url=…/imagefs_137.zst` ✅
- `GET /simulator/v2/getImagefsDetail` (5.x) → `version=1.3.3, vc=23, md5=27fd5164…, size=168943620, url=…/imagefs.zst` ✅
- `HEAD .../imagefs_137.zst` → 200, 171,913,811 B ✅
- `HEAD .../imagefs.zst` → 200, 168,943,620 B (5.x intact) ✅

### Pages not redeployed
Source-of-truth files (`data/imagefs.json`, `simulator/v2/getImagefsDetail`) deliberately not changed — only `bannerhub-worker.js` committed. The 5.x manifest published from `main` is still pinned at 1.3.3.

---

## 2026-05-10 — Catalog sync vs upstream unified XML (14 components)

Diffed live `sp_winemu_unified_resources.xml` (firmware 1.3.7 / GameHub 6.0) against our `data/sp_winemu_all_components12.xml` + `data/custom_components.json`. Deltas: 1 version bump + 13 new components. All 14 mirrored to the Components release at md5-named filenames.

### SteamAgent2 — version bump
- `data/custom_components.json` id=1295 bumped: `version 1.0.1 → 1.0.2`, `version_code 2 → 3`, `file_md5 e31b0c0e… → 216fccca808125c3c1eaf910cdbc32dd`, `file_size 970765 → 969498`, `file_name e31b0c0e….tzst → 216fccca….tzst`, `download_url` re-pointed at new asset.
- New asset uploaded; old `e31b0c0e….tzst` left on release (no rollback signal yet).

### 13 new components (ids 1315–1327)

| id | name | type | md5 | size |
|---|---|---|---|---|
| 1315 | `Fex_20260509` | 1 (FEX) | `413f44586f2fccaf93a2792f6198495d` | 1,675,639 |
| 1316 | `GOOD` | 5 (Games) | `5c4e8b3c447f3015bcadd12e94a5c23f` | 25,508,581 |
| 1317 | `Turnip_26.2.0_R3_OneUI` | 2 (GPU) | `6894a06d588c2cf485f2a3ad1103d1df` | 2,431,230 |
| 1318 | `Turnip_v26.1.0_R6` | 2 | `38b2d5398d927470009ff5a66967811d` | 3,114,826 |
| 1319 | `Turnip_v26.2.0_R3` | 2 | `65ea8b61f2313c3b76c3fac205322a4f` | 2,430,930 |
| 1320 | `dxvk-1.12.0-sarek` | 3 (DXVK) | `580d0b9ce2bead84f33c7c1a790854ba` | 9,789,808 |
| 1321 | `dxvk-1.12.0-sarek-dyasync` | 3 | `a84304e53659142aa820558a51ec7640` | 6,255,786 |
| 1322 | `turnip_v26.1.0_b10` | 2 | `05743ec8d638c60cf7329060c94d09c5` | 2,352,100 |
| 1323 | `turnip_v26.1.0_b11` | 2 | `e2b8d9aa9e3a64d67e24e0c4930d45cb` | 2,349,702 |
| 1324 | `turnip_v26.1.0_b12` | 2 | `d6c6e7719f84ba2729c58f710e4783dc` | 3,226,771 |
| 1325 | `turnip_v26.1.0_b7-git_2` (v1.0.2 vc3) | 2 | `143478654f8b8180fef596fbfa131552` | 2,318,118 |
| 1326 | `turnip_v26.1.0_b9` | 2 | `3ae13ec0a178d3eeec7005d5c1388a80` | 2,352,436 |
| 1327 | `turnip_v26.2.0_b1` | 2 | `5d92be400392ef2e16c42b4d0c24f680` | 2,432,554 |

### Source workflow
Per `ADDING_NEW_COMPONENTS.md`: appended to `data/custom_components.json`, uploaded binaries to `Components` release at the canonical `<md5>.tzst` filename, ran `npm run build` to regenerate 16+ manifest files. All 14 confirmed present in `simulator/v2/getAllComponentList` post-build (total entries 514 → 535).

### Worker not redeployed
Catalog-only change. Both 5.x (Pages pass-through) and 6.0 (`/v6/` reshape) pick up the new entries the moment Pages publishes from `main` — no worker logic touched. Same pattern as the FEXCore-2605 add on 2026-05-09 and the Proton 11 v1.0.1 bump on 2026-05-08.

### Note on `GOOD` (id 1316)
Type-5 (Games/Settings) entry with an unusually terse name and 25.5 MB payload. Flagged at diff time but added per user request — review on device before assuming it's a real settings pack vs an upstream test artifact.

### Unaddressed delta — RESOLVED below
~~`CONTAINER:wine10.6-arm64x-2` (id=6) `sub_data` mirror~~ — addressed in the follow-up commit (next section).

---

## 2026-05-10 — wine10.6-arm64x-2 `sub_data` mirror (final container without one)

GameHub's unified XML now ships `CONTAINER:wine10.6-arm64x-2` with a `subData` companion — the same shape change Proton 11 got on 2026-05-08 (`8351de2`). After this commit, all 10 containers in `containers.json` carry a `sub_data` block.

### What changed
- New asset `758f0f8dbdb9935a261ca0730f119540.tzst` (110,075,894 B / 105 MB, md5 self-named) downloaded from `uxdl.mac520.com/ux-landscape/pc_zst/758f/0f/8d/…` and uploaded to the `Components` release on `The412Banner/bannerhub-api`. Upstream `subFileName` was `10.6_arm64x-2_warm_up_pkg.tzst`; mirrored under the canonical md5-named filename per release convention.
- `data/containers.json` id=6 (`wine10.6-arm64x-2`): added `sub_data` block — `sub_file_name = aeb9ee7dccf887d5d543963ce823f1cc.tzst` (parent md5 per convention), `sub_download_url` pointing at our `758f0f8d….tzst`, `sub_file_md5 = 758f0f8dbdb9935a261ca0730f119540`.
- `simulator/v2/getContainerDetail/6` + `getContainerList` regenerated via `npm run build` — main wine tarball untouched.

### Why
wine10.6 was the only outlier in `containers.json` without a `sub_data` block after the Proton 11 fix. Upstream now publishes one. Our `/v6/` clients should serve the same shape so the unpacker has access to whatever's in the warm-up package (likely fast-path runtime preload, naming consistent with the Proton 11 sidecar).

### Verification (live, commit `bbb4381`)
Pages build status `built`. Verified end-to-end:
- `GET /v6/simulator/v2/getContainerDetail?id=6` → `sub_data` populated with the new sidecar URL/md5 ✅
- `GET /simulator/v2/getContainerList` (5.x via Pages) → id=6 entry includes the `sub_data` block ✅
- `HEAD .../Components/758f0f8dbdb9935a261ca0730f119540.tzst` → 200, 110,075,894 B ✅
- Main wine tarball `wine_10.6_arm64x-2.tar.zst` (md5 `aeb9ee7d…`, 220,083,873 B) unchanged.

All 10 containers in `containers.json` now carry a `sub_data` block. `wine10.6-arm64x-2` was the last outlier post-Proton-11.

### Worker not redeployed
Container endpoints are pure pass-throughs (`/v6/getContainerDetail` proxies Pages verbatim; `/v6/getContainerList` only adds the `isSteam` camelCase mirror). Same deploy pattern as Proton 11 v1.0.1 catalog bump on 2026-05-08.

---

## 2026-05-10 — Fix: 5.x `getComponentList` server-side type filter

Reported by user investigating `gamehub.lite` (5.3.5 BannerHub variant): GPU drivers / DXVK / VKD3D / Box64 tabs all showed every component instead of the type-specific subset. Root cause: the worker's 5.x branch on `/simulator/v2/getComponentList` proxied to Pages and dropped the `?type=N` query string. Pages is static, ignores query strings, and serves a single 535-entry file. Every tab got the same payload back.

### Why the regression happened
Pre-self-host (before `0185126` on 2026-03-26): worker forwarded to the upstream Xiaoji API, which filtered server-side. Self-host pivot moved the catalog to GitHub Pages — at that point the 5.x branch became a dumb pass-through. The `51ee1c0` v6-gate split on 2026-05-02 codified the dumb pass-through for 5.x and left filtering in place only on the `/v6/` branch (where the worker also reshapes/remaps/allowlists). Two months of every 5.x picker showing the full catalog.

### What changed
- `bannerhub-worker.js:731-757`: hoisted the `type` parsing out of the 6.0-only block (parses query string for GET, JSON body or form-urlencoded body for POST — both paths use the same parser).
- New 5.x branch applies `all.filter(i => i.type === type)` against the parsed catalog from Pages, then re-stringifies `list` to preserve the legacy 5.x list-of-string wrapper (`parseListField` comment block).
- No reshape, no Steam remap, no allowlist on 5.x — those remain 6.0-only. `is_ui` / `gpu_range` and snake_case fields stay intact.
- 6.0 branch (lines 770+) unchanged structurally — it now re-uses the hoisted `type` variable.

### Verification (live, deploy `49a92d4d5c084238989b31ba53aac469`)
Every type 1–7 returns only its own type, list shape stays stringified:
- `5.x ?type=1` → 34 entries, all type 1
- `5.x ?type=2` → 265 entries, all type 2
- `5.x ?type=3` → 44 entries, all type 3
- `5.x ?type=4` → 7 entries, all type 4
- `5.x ?type=5` → 65 entries, all type 5
- `5.x ?type=6` → 117 entries, all type 6
- `5.x ?type=7` → 3 entries, all type 7
- `5.x` (no `?type`) → all 535 entries (matches upstream pass-through behavior)
- `5.x POST form-urlencoded type=3` → 44 entries, all type 3 (covers POST clients too)
- `6.0 /v6/ ?type=2` → 265 entries, real array (not stringified), reshape applied ✅
- `6.0 /v6/ ?type=8` → 1 entry (`steam_client_0403`), Steam allowlist intact ✅

### Client side: no app update needed
The two app variants route to separate URL paths (5.x → bare, 6.0 → `/v6/…`) at the smali redirect level. Both already exist in the wild today — the fix lives entirely in the worker's `is60`-false branch. `gamehub.lite` users see filtered tabs on the next request after deploy.

## 2026-05-11 — getLocalGameDetail forwarded with auth headers (commit `79d3d0d`, deploy `5fd6c6a7b34c47b8b7bd75b091fb43ba`)

### Symptom
Imported PC games on the patched 6.0 client (`bannerhub-revanced` gamehub-602-build) landed with no cover art. Vanilla GameHub 6.0 (Genshin-package APK talking directly to `landscape-api.vgabc.com`) showed full cover art on the same imports.

### Investigation
- Smali analysis of `GameHub_6.0.2.apk` traced the import flow:
  - `Lmf0;` = `AppNavKey.PcImportEdit` (carries only `exePath`)
  - `Lj46;` = the Compose lambda dispatching the screen — reads `Lmf0;->d` and calls `Ljc5;->e(String, Lq3g;, Composer, Int)V`
  - `Lq3g;` = the ViewModel — Koin-injected, holds `LocalGameInfoSvrEntity` recognition result
- `q3g.smali:1203` literal `"simulator/getLocalGameDetail"` followed at `:402-407` by construction of `LocalImportGameArgs(fileStr, otherFileStr)` (POST body).
- Response schema `LocalGameInfoSvrEntity` (`com/xiaoji/egggame/game/domain/model/`) has `game_id`, `steam_appid`, `name`, `logo`, `cover_image`, `back_image`, `description`, `square_image`, `hero_capsule` — every cover-art field is here.
- Vanilla logcat (`com.miHoYo.GenshinImpact`) captured `DISPOSE overlay=mf0` twice for two imports, plus in-flight Ktor CancellationException at dismissal — confirming the call fires. URL itself isn't logged (Ktor logging off on vanilla), but smali evidence was airtight.

### Root cause
The worker's `/v6/` prefix is stripped at line 507. `/v6/simulator/getLocalGameDetail` then hit the generic fall-through proxy (line ~984 "All other routes") which forwards body with token-swap but sets `forwardHeaders = { 'Content-Type': 'application/json' }` — every client header (`clientparams`/`sign`/`time`) gets dropped. Upstream `landscape-api.vgabc.com/simulator/getLocalGameDetail` treated the request as anonymous and returned empty `data` (no recognition match), so the ViewModel surfaced a blank entity → blank cover art on the library tile.

### Fix
Added `url.pathname === '/simulator/getLocalGameDetail'` to the existing vjoy/Scheme authenticated-proxy condition (block originally added in `0792400`). That branch already does the right thing:
- copies inbound headers verbatim (drops only Host/CF/X-Forwarded-* hop-by-hop)
- injects `token: <bannerhub_token>` from KV
- for POSTs with a body-side `token` field, swaps + re-signs (no-op here — `LocalImportGameArgs` has only `file_str` + `other_file_str`)
- forwards to `landscape-api.vgabc.com/simulator/getLocalGameDetail` and pipes the response back

### Verification (live)
Device-confirmed on the `com.xiaoji.egggame` build (`bannerhub-revanced` gamehub-602-build) immediately after deploy — imported games now show cover art.

### 5.x impact
Zero. BannerHub 3.7.1 (5.3.5) talks straight to `landscape-api*.vgabc.com` — the worker isn't on its network path. Even if a 5.x client somehow hit the worker, the new condition fires only for the literal path, and 5.x's import flow has its own code path unrelated to the worker.

### Release-notes ripple
The "Imported games have no cover art by default" warning carried in `bannerhub-revanced` v1.0.0-600 / v1.0.1-601 / v1.0.0-602 release notes should be dropped from the next ReVanced stable's notes — fix is server-side and live for all existing patched APKs without an app update.

## 2026-05-11 — Custom DXVK additions (1.9.4-async, 1.7.3-async) — Helio G99 fallback

### Why these specifically
Added **for Helio G99 users** (MediaTek SoC, Mali-G57 MC2 GPU — e.g. Retroid Pocket 4 Pro, Anbernic RG556, AYN Odin Lite, base Retroid Pocket 5). The existing DXVK lineup in BannerHub-API starts at 2.3.1 and is heavy on `gplasync` / `arm64ec` variants — those don't run well on Mali-G57-class silicon. The simpler 1.x async path is known to work where 2.x regresses.

When triaging "DXVK crashes / glitches on G99" reports going forward: point users at id=1328 (1.9.4-async) first, id=1329 (1.7.3-async) as a further fallback.

### Source files
User had two older async-patched DXVK builds in Winlator `.wcp` format (xz-compressed tar) sitting in the Termux home: `dxvk-1.9.4-async.wcp` and `dxvk-1.7.3-async.wcp`.

### Why they needed repacking
The `.wcp` files are Winlator container packages with a `profile.json` manifest at the root + `system32/`/`syswow64/` DLL trees. BannerHub-API's existing DXVK entries are GameHub-format `.tzst` — same DLL layout, zstd compression, **no manifest** (GameHub's container import just unpacks the trees straight into the wine prefix; a stray `profile.json` would land as noise in the prefix root). Wrapping format was the only blocker — DLLs (`d3d9`/`d3d10`/`d3d10_1`/`d3d10core`/`d3d11`/`dxgi`) are valid PE binaries that drop in unchanged.

### Repack pipeline
For each file:
1. `xz -dc <file>.wcp | tar -xf -` into a scratch dir
2. Delete `profile.json`
3. `tar -cf - system32 syswow64 | zstd -19 -o <tmp>.tzst`
4. `md5sum <tmp>.tzst` → use that as the final filename per repo convention
5. `gh release upload Components <md5>.tzst --repo The412Banner/bannerhub-api`

### Resulting entries (`data/custom_components.json`)
| id | name | display_name | md5 | size |
|---|---|---|---|---|
| 1328 | DXVK-1.9.4-async | DXVK-1.9.4-async | `acb1b8a2f851285747443a0d4b7b0629` | 3,346,298 B |
| 1329 | DXVK-1.7.3-async | DXVK-1.7.3-async | `f74724b310f964e761f123b9863a815c` | 3,167,495 B |

Both `type: 3`, `version_code: 1`. Built with `npm run build` — `dxvk_manifest` total 44 → 46.

### Push
- Commit `a356629` on `master` (after rebase onto upstream's Discord README commit `0cbf752`).
- `master` fast-forwarded onto `main` (Pages serves from `main`).
- Live verification: `curl https://raw.githubusercontent.com/The412Banner/bannerhub-api/main/components/dxvk_manifest` → total 46, both IDs visible. Asset URLs return HTTP 302 (redirect to release CDN).

### Notes
- Author email amended from `d.roethlein88@gmail.com` (private on GitHub, push rejected) → `205237651+The412Banner@users.noreply.github.com` to match prior commits.
- These are older DXVK series (1.x) — most existing entries are 2.3.1 / 2.4.1 / 2.5.x / 2.6.x / 2.7.1. Specifically chosen to give Helio G99 / Mali-G57-class users a working DXVK path (see "Why these specifically" above).
- For BannerHub release-notes ripple: the next stable's notes should mention these as "older DXVK builds for Mali-based devices like Helio G99" rather than just generic legacy fallbacks.


## 2026-05-12 — base.tzst v1.0.0 → v1.0.1 mirror (40 MB → 83 MB)

Upstream GameHub 5.3.5 / 6.0 catalogs ship base id=8 at version 1.0.1 (md5 `96df60f3cff612a9747e56cae9d4c6e8`, 83,424,612 B). We were still serving 1.0.0 (3d5c31b…4d7, 40,612,198 B) on every client path. Verified by inspecting a fresh GameHub 5.3.5 install's `<string name="base">` row.

### Asset upload
- Downloaded from upstream CDN: `https://uxdl.mac520.com/ux-landscape/pc_zst/96df/60/f3/96df60f3cff612a9747e56cae9d4c6e8.tzst`
- md5 + size verified against upstream JSON before upload
- Uploaded to `Components` release as **`base_v101.tzst`** (version-suffixed for rollback, same pattern as `imagefs_137.zst`)
- Original `base.tzst` (40 MB v1.0.0) kept on the release as rollback artifact

### Metadata bumped in nine files (lockstep)
1. `components/games_manifest`
2. `components/downloads`
3. `data/sp_winemu_all_components12.xml` — inner entry + outer wrapper `"version":"1.0.0"` → `"1.0.1"`
4. `simulator/executeScript/generic`
5. `simulator/executeScript/generic_steam`
6. `simulator/executeScript/qualcomm`
7. `simulator/executeScript/qualcomm_steam`
8. `simulator/v2/getComponentList`
9. `simulator/v2/getAllComponentList`

Field changes per row: `download_url` → `…/Components/base_v101.tzst`, `file_md5` → new, `file_size` → 83424612, `version` → 1.0.1, `version_code` → 2. **`file_name` stays "base.tzst"** (matches upstream convention; clients save local file as base.tzst regardless of URL).

### Affected clients
- **BannerHub 3.7.1** (GameHub 6.0.x base) — `/v6/` static-proxy path (worker ~660-668 just reshapes, doesn't pin a separate base)
- **Bannerhub-Lite 1.0.2** (GameHub Lite 5.1.4 base) — `executeScript` Add-Game path

### Push
- Commit `9889ff6` on `main` → `master:main` push for Pages parity (Pages source = `main`).
- Worker NOT redeployed — its `/v6/` base handling routes through Pages.

### Lockstep gotcha
Same trap as the imagefs `c8d7f21` miss (executeScript variants left stale for ~22 h). The script that did this bump (`base-tzst-mirror/bump.py`) enumerates all 9 paths from a single grep on the old md5 — anyone updating base metadata in the future should do the same enumeration to avoid leaving half the clients on the old version.

## 2026-05-12 — reshapeFor60 fixes for 6.0 install failure on base v1.0.1

User hit `task install components failed` immediately on Brawlhalla launch in `bannerhub-revanced` 6.0.2 (against the BannerHub Worker). Same container settings worked on vanilla GameHub 6.0.2 / 6.0.4 talking to upstream Xiaoji, and on BannerHub 3.7.2 (which goes through our 5.x passthrough), so the failure was scoped to the `/v6/` reshape path.

### Diagnostic — upstream XML comparison
User shared their on-device `sp_winemu_unified_resources.xml` from a working vanilla 6.0.x install. Field-by-field diff against our `/v6/` `getComponentList` response on `base`:

| Field | Upstream `/v6/` | Our `/v6/` before fix |
|---|---|---|
| `fileType` | 4 | **0** |
| `is_steam` / `isSteam` | 0 (present) | **missing** |
| All other fields | match | match |

Distribution across all 351 upstream COMPONENT entries: **fileType=4 universally**, **isSteam=0 universally** (zero special-cases, including the Steam client itself and base). The pre-existing `reshapeFor60` comment hardcoding `base.fileType = 0` ("Wine prefix scaffold so unpacker uses base-layout extractor") was either always wrong on 6.0 or specifically wrong for base v1.0.1 (83 MB) — empirical upstream evidence says fileType=4 for base and works.

### Fixes (both in `reshapeFor60`, `/v6/`-only by construction)

- **`e.fileType = 4` unconditionally** — replaced the `(e.name === 'base') ? 0 : 4` special-case. Was previously a no-op anyway since source XML defines `fileType=0` everywhere and reshape only fired when undefined.
- **`if (e.is_steam === undefined) e.is_steam = 0`** — restores the field upstream sends. Snake-case on the wire; kotlinx `@SerialName` maps it to camelCase `isSteam` in the on-device cache. Previously omitted on the assumption that 6.0 doesn't read `isSteam` on components — but missing-field vs zero-value is a real difference for kotlinx-strict.

### Deploys
- `e86579f9…` — fileType=4 only
- `3ee299be…` — fileType=4 + is_steam=0

### Verification
- `/v6/` base: `fileType=4`, `is_steam=0`, MD5 `96df60f3…` unchanged
- `/v6/` GPU drivers: `fileType=4` (also flipped from previously-incorrect 0)
- `5.x` base: untouched — still passes raw upstream XML through (`gpu_range` present, `fileType` absent), reshape never fires for non-`/v6/` traffic
- BannerHub 3.7.2 and other 5.x clients unaffected

### Pending verification
Brawlhalla launch on a freshly-rebuilt `bannerhub-revanced` 6.0.4 APK. User noted comparison was muddied by mixing 6.0.4 upstream XML with a 6.0.2 ReVanced build; rebuild against 6.0.4 base in progress. If install task still fails after this fix, next suspect is the `executeScript` handler which is currently shared between 5.x and 6.0 (no `/v6/` gate) and serves the static catalog files verbatim with `fileType=0`.

## 2026-05-12 — Full upstream-XML audit + 2 follow-up `/v6/` reshape fixes

User shared their on-device `sp_winemu_unified_resources.xml` from a working vanilla GameHub 6.0.x install (362 entries: 351 COMPONENT + 10 CONTAINER + 1 IMAGE_FS). Ran a full field-by-field audit of every shared entry between upstream and our `/v6/` response.

### Headline findings

**Set parity is clean:**
- 0 upstream entries missing from our `/v6/` response
- 176 BannerHub additions on top (Proton 11, custom Turnips, Box64/FEX variants, etc.)

**`fileType` + `isSteam` now match upstream after this morning's two fixes (`ac8ae07`):** all 351/351 entries align.

**Two real divergences remained after the morning fixes:**

1. **`status` flag mismatch on 9 entries.** Upstream marks `status=1` on the "currently active / recommended" component per category — base, steam_client_0403, vkd3d-2.12, dxvk-2.3.1-async, vcredist2019, SteamAgent2, Fex_20260509, Turnip_v26.2.0_R3, turnip_v26.1.0_R4. We were defaulting every component to `status=0`. The install task likely gates "use this as the default for new containers" on this flag, which would have explained why base + steam_client_0403 + vkd3d-2.12 (the trio a Steam game install touches first) didn't auto-install cleanly even after `fileType=4` landed.

2. **17 `.yml` install scripts on stale versions.** Upstream had bumped vcredist2005/8/10/12/15/22, mono / mono-10.1.0 / mono-10.3.0 / mono-10.4.1, gecko, physx, K-Lite, VulkanRT, XLiveRedist, cjkfonts, oalinst to fresher versions (most v1.0.1, K-Lite to v1.0.6, vcredist2015 to v1.0.2, mono-10.4.1 to v1.0.3). Our static catalog still served v1.0.0 across the board.

### Fixes

**Status fix** (`cb225c3`, deploy `fd8eaf4047324ae3acb44fb391a189b2`):
- New `UPSTREAM_STATUS1` `Set<string>` of 9 names in the worker.
- `reshapeFor60` forces `e.status = UPSTREAM_STATUS1.has(e.name) ? 1 : 0`.
- Hardcoded set, needs manual maintenance if upstream rotates a recommended component.

**`.yml` install-script sync** (`b0f23ac`, deploy `6fbbdfc71b59476b894fe075ef173b32`):
- Downloaded all 17 upstream `.yml` files from `uxdl.mac520.com` (public CDN, MD5-verified).
- 16 unique blobs (mono-10.1.0 and mono-10.4.1 share the same `294e578d…` content).
- Uploaded to the `Components` GitHub release with md5-named filenames.
- New `UPSTREAM_YML_OVERRIDES` `Map<string, OverrideSpec>` in the worker.
- `reshapeFor60` looks up by name and overrides `file_md5`, `file_size`, `file_name`, `version`, `version_code`, `download_url` when a match is found.

Both fixes are `/v6/`-only by construction (`reshapeFor60` only runs inside the `is60` branch). 5.x clients verified untouched on live deploy — still serve the pre-existing v1.0.0 `.yml` entries via the raw passthrough.

### Remaining intentional differences (not bugs)
- `downloadUrl` on 351/351 differs (github.com vs uxdl.mac520.com) — by design, same MD5 = same content.
- `id` on 46 entries differs (different numbering schemes between BannerHub and upstream; doesn't affect functionality).
- `fileName` cosmetic mismatches (`name.tzst` vs `<md5>.tzst`) on 52 entries.
- `displayName` set to component name in our catalog, upstream uses empty string — cosmetic.
- 4 game-settings entries (ACM, DeadSpace(2023), WRC10, id Software) categorized as type=6 in our catalog vs type=5 upstream — could cause UI misplacement under the "Games" category but not install failure. Not fixed in this round.
- 2 binary mismatches outside the .yml sync: `steamagent` (same size, different MD5 — possibly repacked) and `vkd3d-proton-3.0.1` (real size diff: upstream 5.0 MB, ours 3.1 MB). Left alone pending decision on whether to mirror.

## 2026-05-12 (afternoon) — getDefaultComponent steamClient swap on /v6/ (Steam library launch fix)

After the morning's catalog reshape fixes (`ac8ae07`/`cb225c3`/`b0f23ac`), user rebuilt `bannerhub-revanced` against 6.0.4 (CI run 25747297755 all green) and retested Brawlhalla. **Still failed** with "task install components failed" — but now scoped to *Steam-library game launches* specifically (Brawlhalla came in via Steam-sync after logging into Steam in-app).

### Triage
- Failure timing: after "checking environment and firmware" passes, during the component-install pass.
- Implication: container/imagefs preflight succeeded; launch task moved on to fetching install spec.
- Grep of 6.0.4 smali (`/tmp/gh604_smali/`) for `"simulator/"` URL strings surfaced `/simulator/v2/getDefaultComponent` — an endpoint the worker didn't have an explicit handler for. Curl confirmed it falls through to the `GITHUB_ROUTES` static proxy on both 5.x and `/v6/`, returning the per-game default component bundle.
- Static file returns `steamClient = { name: "steam_9866233", type: 7, download_url: ".../steam_9866233.tar.zst" }`.

### Root cause
The default-Steam-client record references `steam_9866233` (type=7). On `/v6/` this entry is unreachable two ways:
- `keepForSteamClientAllowlist60` (allowlist = `{steam_client_0403}`) drops `steam_9866233` from `/v6/getComponentList`.
- `remapSteamFor60` promotes type=7 → type=8, so the type-7 bucket on `/v6/` is empty by design.

The 6.0 launch task fetches the default bundle, tries to validate/install `steam_9866233`, finds nothing matching in `/v6/` catalog, and surfaces the generic failure toast. EXE-import launches don't hit this code path (no Steam client needed), which is why earlier PC-game launches looked fine.

### Fix (commit `dc04845`, deploy `7afe847cc5224e1482b99743b1b46784`)
New handler `if (is60 && url.pathname === '/simulator/v2/getDefaultComponent')` — fetches the static file, then rewrites `data.steamClient` to a fully reshape-compatible `steam_client_0403` record:

```
name: 'steam_client_0403'
type: 8
fileType: 4
status: 1
file_md5: '08c498cef5c15d710d253681751068c1'
file_size: 64897035
download_url: '.../Components/08c498cef5c15d710d253681751068c1.tzst'
version: '1.0.0'
version_code: 1
```

All other fields in the bundle (`dxvk`, `vkd3d`, `container`, `gpu`, `translator`) pass through untouched.

### Verification (live)
- `/v6/`: `steamClient.name = steam_client_0403`, type 8, fileType 4, status 1, md5-named url ✅
- 5.x (no `/v6/` prefix): `steamClient.name = steam_9866233`, type 7, original url ✅ untouched

### Pending verification
User to retry Brawlhalla launch on bannerhub-revanced 6.0.4 with this fix live. Steam library should now launch end-to-end since the install task gets a self-consistent Steam client record on the `/v6/` catalog.

## 2026-05-12 (late afternoon) — `/v6/` executeScript missing required `deps` field

After round-4 deploy, user retried Brawlhalla launch — still `task install components failed`. The Steam library launch was now getting past the Steam-client-record check (round 4 unblocked that), but failing elsewhere in the install pass.

### Triage — decompile the 6.0.4 deserializer
The `simulator/executeScript` response is consumed by 6.0's kotlinx `GameEnvConfigEntity$$serializer`. Decompiled `/tmp/gh604_smali/smali_classes4/com/xiaoji/egggame/common/winemu/data/bean/GameEnvConfigEntity$$serializer.smali` and parsed the descriptor — each `Lr0h;->j(String name, boolean optional)` call defines a field, with `optional=false` meaning kotlinx-strict throws `MissingFieldException` if the field is absent.

**Required fields per the 6.0.4 schema:**
- `component`, `deps`, `container`, `imagefs`

**Optional fields (kotlinx defaults apply if missing):**
- `translations`, `controller`, `audio_driver`, `start_param`, `launch_windowed_mode`, `environment`, `cpu_limitations`, `directx_panel`, `video_memory`, `surface_format`, `disable_window_manager`, `gameId`, `totalDownloadSize`

Our static executeScript variants (`simulator/executeScript/{generic,qualcomm}{,_steam}`) carry every required field **except `deps`** — that field was added to the 6.0 schema, post-dating our static files (which were authored for 5.x). 5.x's lenient deserializer never cared about the absence, so same response continued to work there.

### Fix (commit `a15d319`, deploy `fc803738469948a4b84c089c55f5bce7`)
`/v6/`-only injection in the `/simulator/executeScript` handler: after fetching the static response, if `is60` is set, parse, inject `data.deps = []` when missing, and return. 5.x branch unchanged — still serves the raw text passthrough.

The other 4 missing fields are optional with kotlinx defaults — kotlinx-strict's `@Serializable data class GameEnvConfigEntity(...)` provides defaults for `OPTIONAL` fields, so they don't need to be in the wire response.

### Verification (live)
- `/v6/` executeScript Steam-game: `deps` present, value `[]` ✅
- 5.x executeScript Steam-game: `deps` still absent ✅ (untouched)
- 5 component records still returned unchanged

### Pending verification
User to retry Brawlhalla launch on bannerhub-revanced 6.0.4 with rounds 1–5 all live. This was the missing-required-field shoe to drop after the catalog and getDefaultComponent fixes.

## 2026-05-12 (evening) — getGameLoadingPromptList auth passthrough — **THE actual unblocker**

After round 5, Brawlhalla launch retest still failed with "task install components failed." The earlier rounds had built the right catalog shape, but the launch task was failing on a different endpoint entirely. To stop guessing, **set up a live Cloudflare Workers tail** (`120c6b766df54ffc8fce0b31d7fb3b00`) and added a diagnostic `console.log` line at the top of the worker fetch handler logging every request URL + method + is60 flag. Connected via `wss://tail.developers.workers.dev/...` with the `trace-v1` subprotocol and the websockets python lib (Termux interpreter).

### Tail capture
With the user launching Brawlhalla three times in a row at ~13:35 EDT, the tail captured the full request graph. Filtering out concurrent traffic from other live users, the smoking gun was:

```
13:34:36 POST /v6/simulator/getGameLoadingPromptList -> 400
13:35:25 POST /v6/simulator/getGameLoadingPromptList -> 400
13:36:45 POST /v6/simulator/getGameLoadingPromptList -> 400
```

Reproduced with a bare curl: `{"code":400,"msg":"Invalid parameters","data":null,"time":"..."}` — same generic-proxy-strips-auth class as the `getLocalGameDetail` fix from 2026-05-11 (`79d3d0d`). The endpoint isn't in the worker's auth-passthrough block, so it falls through to the generic proxy at line ~1100 which resets the request headers to `{Content-Type: application/json}` only — dropping `clientparams`/`sign`/`time`. Upstream treats the request as anonymous and rejects with 400.

### Fix (commit `e132cad`, deploy `9a782221b16b4444b629fc55b57bee61`)
Added `url.pathname === '/simulator/getGameLoadingPromptList'` to the auth-passthrough condition that already serves `getLocalGameDetail` + vjoy/Scheme endpoints. Header forwarding + token injection now applies. Within ~30s of deploy, live tail showed legitimate clients flipping from 400 → 200.

### Verification
User confirmed Brawlhalla launch works on bannerhub-revanced 6.0.4 with rounds 1–6 all live — **but only after manually setting the Steam client and some game settings** in the container/per-game settings UI. The auto-defaults still don't pick up the right Steam client end-to-end. The server-side `getDefaultComponent` swap (round 4) returns `steam_client_0403`, but per-game settings may persist a different choice or the Compose UI's "Steam client" picker may not auto-bind to it on first launch.

**Open question / next investigation when revisiting:** why the auto-defaults aren't sufficient — likely either the container's per-game `PcGameSettings.steamClient` row isn't being seeded from `getDefaultComponent` on first save, or there's another endpoint between `getDefaultComponent` and the picker that we still serve stale data for. Tail-driven debug recipe documented above is the path forward.

### Wider lesson
The 6.0 launch flow has at least two auth-required endpoints we'd missed: `getLocalGameDetail` (fixed 2026-05-11) and `getGameLoadingPromptList` (fixed today). Both fail silently when stripped to the anonymous proxy and surface generic install errors. Anytime a 6.0 install flow fails with no specific component name, the tail-driven diagnostic loop is much faster than reshaping speculatively: deploy a `console.log`, tail it, ask the user to repro, grep for non-200s in the burst window. Diagnostic log line in `fetch()` left in place for future triage.

### Brawlhalla install-failure fix summary (rounds 1–6, all 2026-05-12)
| Round | Commit | What | Why it didn't fully fix it alone |
|---|---|---|---|
| 1 | `ac8ae07` | fileType=4 + is_steam=0 in reshapeFor60 | catalog ok, but install task uses other endpoints |
| 2 | `cb225c3` | UPSTREAM_STATUS1 set | status flag, not load-bearing for this game |
| 3 | `b0f23ac` | UPSTREAM_YML_OVERRIDES (17 .yml) | install-script versions, not load-bearing here |
| 4 | `dc04845` | getDefaultComponent steamClient → 0403 | required, but launch task also calls other endpoints |
| 5 | `a15d319` | executeScript inject `deps:[]` | required for kotlinx-strict, but launch task fails earlier |
| **6** | **`e132cad`** | **getGameLoadingPromptList → auth-passthrough block** | **THIS was the actual unblocker** |

Rounds 1–5 each closed real gaps but weren't the final blocker. The actual culprit was an unauthenticated 400 on a single endpoint the launch task fetches before the install pass.

## 2026-05-13 — /v6/ component metadata parity round 7 (commit `bff436c`, deploy `ea097a5a7e3d4a0ea315927f7e62bbe6`)

Field-by-field diff against a real upstream 6.0.4 `sp_winemu_unified_resources.xml` (provided by user) surfaced two non-zero drifts on the 17 entries in `UPSTREAM_YML_OVERRIDES` (Round 3 of the 2026-05-12 install-failure work):

- **fileName cosmetic drift.** All 17 entries served md5-named filenames (`b9d6016c3aab2bb836c8335b2e06a04b.yml`) while upstream sends friendly names (`mono.yml`, `K-Lite.yml`, `vcredist2022.yml`, …). Switched to friendly names; `download_url` still points to our GH-release-md5-named files so payload is unchanged.
- **Two missing `UPSTREAM_STATUS1` entries.** Upstream marks `mono` + `mono-10.4.1` as `status=1` (currently-active mono pair). Added both to the set so the 6.0 install task sees them as recommended defaults.

`fileMd5`, `fileSize`, `version`, `versionCode` were already a perfect match across all 17 entries; only the two parity items above were drifting.

### Verification
Live `POST /v6/simulator/v2/getComponentList type=6` post-deploy returns:
- `mono` / `mono-10.1.0` / `mono-10.3.0` / `mono-10.4.1` with `file_name=mono.yml` / `mono-10.1.0.yml` / etc., `status=1/0/0/1` matching upstream.
- 13 other override entries (K-Lite, VulkanRT, XLiveRedist, cjkfonts, gecko, oalinst, physx, vcredist2005/2008/2010/2012/2015/2022) with friendly fileNames.

5.x raw passthrough untouched (the override map only runs inside the `is60` branch).

## 2026-05-14 — imagefs firmware 1.3.7 → 1.3.8 (commit `2d88572`, deploy `46900b4660e44d31916a8f9525b035e2`)

Upstream Xiaoji (`uxdl.mac520.com/ux-landscape/pc_zst/51ff/98/0c/imagefs.zst`) bumped Firmware id=1 from 1.3.7 → 1.3.8 (versionCode 27 → 28). Verified against a real vanilla 6.0.x device `sp_winemu_unified_resources.xml` (Firmware row marked `state: INSTALLED` at 1.3.8). md5 `51ff980cbd8bc314730d1d8e119faece`, size 171,675,606 B (-238,205 B vs 1.3.7).

### What actually changed (3 of 6,801 files, plus 2 consumer relinks)

End-to-end extract + structural diff:

| 1.3.7 path | 1.3.8 path | What's different |
|-|-|-|
| `usr/lib/libjxl.so` | `usr/lib/libjxl_winemu.so` | SONAME renamed + ELF layout reshuffled |
| `usr/lib/libjxl_cms.so` | `usr/lib/libjxl_cms_winemu.so` | SONAME renamed |
| `usr/lib/libjxl_threads.so` | `usr/lib/libjxl_threads_winemu.so` | SONAME renamed |
| `gdk-pixbuf-2.0/.../libpixbufloader-jxl.so` | (same path) | NEEDED → `_winemu` names |
| `imlib2/loaders/jxl.so` | (same path) | NEEDED → `_winemu` names |

**Verified pure SONAME rename, not a code change:**
- `.text` byte-identical for all 3 libs (2,499,288 B / 7,040 B / 97,848 B)
- `.rodata`, `.data.rel.ro`, `.plt`, `.rela.dyn`, `.rela.plt` at identical file offsets + sizes
- Public dynamic-symbol surfaces match exactly (`diff` of dyn-syms is empty)
- Same NDK r27c, Android API 24, aarch64 toolchain

**File-size growth is pure ELF page-alignment padding.** The new build relocated `.dynsym`/`.dynstr`/`.note.android.ident` to fresh 64KB-aligned offsets at the file tail (e.g. `0x2c0000`, `0x2d0000`). `e_phnum` 10 → 11 covers the gap. No new code, strings, or symbols.

**`libGameScopeVK.so` byte-identical to 1.3.7** (sha256 `c8f4809c7dbbf0add52fdf702a07e4cdbe8f9e2fa31d10ce37e3bb59e782c943`). The 1.3.6→1.3.7 `DirectRendering::Present()` drop-frame patch is preserved unchanged — zero AI frame-gen regression risk.

**Upstream motivation:** the `_winemu` suffix is defensive against Bionic-linker namespace collisions — newer Android versions / OEM ROMs (especially OnePlus 12, MIUI 14) bundle a system `libjxl.so` for HEIF-JXL gallery decode. Bionic's app-private namespace can resolve to the system copy first under some load orders, and the renamed soname forces the per-app copy to win. No client-visible behavior change.

### Files touched (7 sites holding imagefs metadata, all bumped in one commit)
1. `bannerhub-worker.js` — `/v6/` inline branch (only file requiring worker re-deploy)
2. `data/imagefs.json`
3. `simulator/v2/getImagefsDetail`
4. `simulator/executeScript/generic`
5. `simulator/executeScript/generic_steam`
6. `simulator/executeScript/qualcomm`
7. `simulator/executeScript/qualcomm_steam`

### Asset rollout
`imagefs_138.zst` (171,675,606 B) uploaded to `The412Banner/bannerhub-api` Components release prior to the metadata commit. Previous `imagefs_137.zst` retained for rollback.

### Verification (post-deploy)
- `https://bannerhub-api.the412banner.workers.dev/simulator/v2/getImagefsDetail` → `version: 1.3.8`, `version_code: 28`, `md5: 51ff980c…`, `download_url: …/imagefs_138.zst`
- `https://bannerhub-api.the412banner.workers.dev/v6/simulator/v2/getImagefsDetail` → same payload
- All 4 `executeScript/{generic,qualcomm}{,_steam}` variants on `main` branch confirmed serving 1.3.8 metadata
- Asset HEAD on Components release returns 200 + `content-length: 171675606`

### Memory updates
- [[bannerhub-api-imagefs-routing]] — bumped to 1.3.8; note the metadata-site count now SEVEN (was 6) because the worker inline `is60` block is the 7th
- [[imagefs-firmware-libGameScopeVK-delta-history]] — extend with 1.3.8 row (libGameScopeVK.so byte-identical; the 1.3.8 delta is entirely outside that lib)

## 2026-05-14 — GPU catalog: VIVSI driver add + MTR bulk rename (commits `87a244e`, `abb6752`, `cfca1be`)

Two changes in one day's session against the GPU driver catalog (component type=2).

### 1. New driver: VIVSI_Turnip_710-720-722_v2.5.6 (id=1330)

User supplied `Turnip-710-720-722-v2.5.6.zip` from their Downloads. AdrenoTools-format zip containing:
- `libvulkan_freedreno.so` (18.3 MB unstripped, NDK r29, Android API 28+, aarch64)
- `meta.json` declaring Mesa 26.2.0 / Vulkan 1.4.350, author `vauzi`, target chips Adreno 710 / 720 / 722

Repackaged as `.tzst` to match the catalog's existing format (zstd-19 tar containing just `./libvulkan_freedreno.so`), md5 `81de750512d55045b940e7d11c56c938`, 2.5 MB compressed. Uploaded to the Components release, added to `data/custom_components.json` at id=1330 with `VIVSI_` prefix following the existing third-party convention (`SMXZ_` StevenMXZ, `WHITE_` whitebelyash). `npm run build` regenerated 21 downstream files.

**Fills the catalog's Snapdragon 7-series Adreno gap** (we had heavy A8xx/Elite coverage but nothing dedicated to 710/720/722 — SD 7 Gen 1 / 7+ Gen 2 / 7+ Gen 3 chips). Bumped GPU driver total 265 → 266.

### 2. MTR driver bulk rename — 37 entries to consistent `MTR_Turnip_<ver>_<chip>[_<mod>]` (commit `cfca1be`)

User pointed out two MTR entries broke the space-separated convention:
- `Turnip-MTR-v1.8.7-A840P` (id 1203)
- `Turnip-MTR-v1.8.7a-A8XX` (id 1204)

Decided to do a full bulk rename to align with the existing third-party prefix convention. New scheme:
- **Prefix:** `MTR_` (matches SMXZ_/WHITE_/VIVSI_)
- **Separators:** underscores throughout (no hyphens between tokens)
- **Chip ID** (A840 / A840P / A8XX / Axxx) immediately after version
- **Modifier suffixes** (Test, a, RC3, Smart, b, p) always at the very end as their own underscore-separated token

Examples:

| Old | New |
|-|-|
| `Turnip MTR v1.8 A840P RC3` | `MTR_Turnip_v1.8_A840P_RC3` |
| `Turnip MTR v1.8.3 A840P-Test` | `MTR_Turnip_v1.8.3_A840P_Test` |
| `Turnip MTR v1.8.8 A8XX-a` | `MTR_Turnip_v1.8.8_A8XX_a` |
| `Turnip MTR v1.9.1-b Axxx` | `MTR_Turnip_v1.9.1_Axxx_b` |
| `Turnip MTR v3.2.0-p Axxx` | `MTR_Turnip_v3.2.0_Axxx_p` |
| `Turnip-MTR-v1.8.7a-A8XX` | `MTR_Turnip_v1.8.7_A8XX_a` |

All 37 MTR entries renamed in `data/custom_components.json` via a single Python regex pass; `npm run build` regenerated 20 downstream catalog files (580+ line churn but no binary changes — `file_md5` / `file_size` / `download_url` all unchanged). Components bind by `id`, so users with a renamed driver installed in a container see the new name automatically on next picker refresh; no install state lost.

### Verification (post-Pages-deploy)
- `GET /simulator/v2/getComponentList?type=2` (5.x path) — id=1330 VIVSI present + 0 MTR entries match the old `Turnip MTR …` / `Turnip-MTR-…` patterns
- `POST /v6/simulator/v2/getComponentList type=2` (6.0 worker path) — same, with `fileType=4` / `is_steam=0` reshape applied via `reshapeFor60`
- Asset HEAD on `81de750512d55045b940e7d11c56c938.tzst` returns 200, content-length 2,597,443

### Memory updates
- [[bannerhub-api-gpu-driver-naming-prefixes]] — added `MTR_` and `VIVSI_` entries; documented the full `<PREFIX>_<line>_<version>[_<modifier>...]` underscore-only scheme with suffix-at-end rule; added "How to apply" guidance for future bulk renames (`data/custom_components.json` + `npm run build`)

## 2026-05-15 — Proton 11 ARM64x container v1.0.1 → v1.0.2 (5.x)

5.x-vs-upstream container audit found `proton11.0-arm64x` (id 11) one revision behind upstream: we served v1.0.1 / vc 2 (`ffcaf1de…`, 240,592,439 B) while upstream shipped v1.0.2 / vc 3 (`19f1e3ed…`, 251,416,426 B) — a genuinely different/larger build (`wine_11_arm64x_out.tar.zst`), not a stale mirror. Upstream's binary was not on our release (404).

### Actions
- Uploaded the new main + sub_data to the `Components` release **md5-named** (non-destructive — old `wine_proton_11.0_arm64x.tar.zst` / `f71af255…` retained for rollback):
  - `19f1e3ed3fe6985953039820681faa0f.tar.zst` (251,416,426 B, end-to-end md5 verified)
  - `10e4cb165a42dd2a4416b7fbff687bc6.tzst` (32,186,652 B, sub_data)
- `data/containers.json` id=11: version 1.0.1→1.0.2, version_code 2→3, `file_md5`/`file_size` → upstream's, `download_url` → md5-named asset. `file_name` kept as `wine_proton_11.0_arm64x.tar.zst` (client-facing label unchanged).
- `sub_data` scheme preserved exactly: `sub_file_name` = `<new main md5>.tzst`, `sub_download_url`/`sub_file_md5` = sub's own md5 (`10e4cb16…`).
- `npm run build` regenerated `getContainerList` + `getContainerDetail/11`; timestamp-only churn on other endpoints reverted to keep the diff scoped (matches prior P11 commit `8351de2` convention).

### Scope
- **5.x only.** The `/v6/` `sp_winemu_unified_resources.xml` artifact + version scheme still needs the same bump — tracked as the next step.
- Unrelated audit findings (17 stale `.yml` helpers, `turnip_v26.2.0_b2/b3`, type 5↔6 game-config labels) deferred.

## 2026-05-15 — Add Box64-0.4.3 (type 1) custom component

User-supplied `Box64-0.4.3-0a7b7d4f6-Bionic.wcp` (profile.json: `type=Box64`, `versionName=Box64-0.4.3-0a7b7d4f6-Bionic`, single `box64`→`${bindir}/box64`). User confirmed the in-app **display name should be `Box64-0.4.3`** (short form, matching the existing Box64 catalog naming — not the full versionName the `add-components.py` auto-deriver would have used). A second candidate `Box64-Hybrid-Bionic-a2c23e110.wcp` was found in the same Download dir but explicitly dropped by the user — only 0.4.3 added.

### Actions
- md5 `f5a5de984166acf774eb0771a56e4deb`, size 2,829,556 B (verified on the copy before upload).
- Uploaded to the `Components` GH release as md5-named `f5a5de984166acf774eb0771a56e4deb.tzst` (`--clobber`; was not previously present). wcp = zstd-tar = same container as tzst, so uploaded byte-for-byte (no repack — mirrors `add-components.py` behavior for non-ZIP inputs).
- Hand-added `data/custom_components.json` entry (did NOT run `add-components.py` — its auto-derived name/auto-push would have mislabeled the component): `id=1331` (script convention = max custom id 1330 + 1; verified free, no XML collision), `name`/`display_name`=`Box64-0.4.3`, `version`=`0.4.3`, `version_code`=1, `type`=1. Clean 12-line append, no reformat churn.
- `npm run build` regenerated 21 files. `components/box64_manifest` total 34→35; new entry id=1331 present with `display_name=Box64-0.4.3`, correct md5/size/url, `is_ui=1`; also in `getComponentList`/`getAllComponentList`/`downloads`. Pre-existing missing-file warnings (turnip/dxvk/settings backlog) unrelated — my asset was NOT in the missing list (found on release).
- Commit `4c86229` `feat: add 1 component(s) — Box64-0.4.3` (identity `The412Banner <the412banner@users.noreply.github.com>`, no Claude co-author trailer). Staged with `git add -u` only — the local `.tzst`, the stray `.bak`, and `gamehub_reports/` deliberately excluded. Pushed to `origin/main` and `origin/master` (both 9bdbfa7→4c86229).

### Deploy
- **No Cloudflare worker redeploy** — `bannerhub-worker.js` unchanged; the worker fetches the catalog from GitHub Pages (served from `main`) at runtime and merges by name. Pages build for `4c86229` kicked off (status: building). ~30–60 s + CDN before `the412banner.github.io/.../components/box64_manifest` and the in-app picker show `Box64-0.4.3`.
- The wcp's internal `profile.json` still reads `Box64-0.4.3-0a7b7d4f6-Bionic`; only the catalog metadata users see is the short `Box64-0.4.3` (consistent with how every other Box64 entry's md5-named file diverges from its catalog name).

## 2026-05-15 — imagefs 1.3.8 → 1.4.1 (5.x + v6); base verified unchanged

User supplied the upstream v6 device strings for Firmware 1.4.1 and base, asked to serve 1.4.1 to both 5.x and v6 and to replace base only if changed.

### base.tzst — NO action (verified identical)
- Downloads `base.tzst` md5 `96df60f3cff612a9747e56cae9d4c6e8`, 83,424,612 B = byte-identical to currently-served `base_v101.tzst` (v1.0.1/vc2) and to the user's v6 base string. Not new, unchanged → nothing done. (9-file base lockstep untouched.)

### imagefs 1.4.1 — bumped across all 7 lockstep sites
- New values: version `1.4.1`, version_code `31`, md5 `643024d54f11d01196ffdb2918dc3c85`, size `172206649`, asset `imagefs_141.zst`, file_name stays `imagefs.zst`. Downloads `imagefs141.zst` md5/size verified against the user's v6 string before upload.
- Uploaded `imagefs_141.zst` (172,206,649 B) to the `Components` release; confirmed live (HTTP 200, content-length match) **before** pushing metadata.
- **7-site lockstep** — confirmed via `src/index.ts` that `npm run build` regenerates only 3 (`getImagefsDetail`, `executeScript/generic`, `executeScript/qualcomm`). The 2 `executeScript/*_steam` variants + the worker inline `is60` block are NOT generated → hand-patched (this is the `c8d7f21`-class footgun, now documented in memory). Sites: (1) `bannerhub-worker.js` inline+comment, (2) `data/imagefs.json`, (3) `getImagefsDetail`, (4) `executeScript/generic`, (5) `executeScript/qualcomm`, (6) `executeScript/generic_steam`, (7) `executeScript/qualcomm_steam`. Repo-wide grep post-patch: OLD md5/asset = 0 everywhere, NEW present in all 7.
- Reverted pure-timestamp churn on 14 unrelated endpoints (`git checkout --`, P11 `8351de2` convention). Commit `5dc29a9` `feat(imagefs): bump 1.3.8 -> 1.4.1 for 5.x + v6 (7-site lockstep)` — exactly 7 files, 42/42, identity `The412Banner <the412banner@users.noreply.github.com>`, no co-author. Pushed `origin/main` + `origin/main:master`.

### Deploy + verification
- Pages built for `5dc29a9` (status: built). Cloudflare worker redeployed (multipart PUT, `keep_bindings:["secret_text"]` + KV TOKEN_STORE re-declared) → `success:true`, deployment `51c9f71fc809475e889357034d46730f`; settings confirm SUPABASE_URL + SUPABASE_SERVICE_KEY + TOKEN_STORE all preserved.
- Live-verified 1.4.1 on every path: `/v6/simulator/v2/getImagefsDetail` (worker inline), `/simulator/v2/getImagefsDetail` (worker→Pages proxy), Pages direct, `POST /simulator/executeScript {qualcomm,1}` (5.x Add-Game), and all 4 Pages executeScript variants (generic/generic_steam/qualcomm/qualcomm_steam).

### imagefs 1.3.8 → 1.4.1 binary delta (authoritative full-tree md5 diff)

Both `.zst` extracted (601M / 604M), per-file md5 manifests built and diffed (space-safe NUL-path method — an initial space-in-filename artifact on `openal/.../Default HRTF.mhr` was disproven; md5 `eac9bb28…` identical both).

**Of ~6801 files: 0 content-changed, 0 removed, exactly 2 ADDED.** Not a SONAME rename (1.3.7→1.3.8 was; 1.4.1 is not).

- **ADDED `./usr/lib/libGameScopeV2.so`** — 2,210,904 B, md5 `848887d5dd22a645a5fd501dc9337a62`. New Vulkan ICD driver: exports `vk_icdGetInstanceProcAddr` / `vk_icdGetPhysicalDeviceProcAddr` / `vk_icdNegotiateLoaderICDInterfaceVersion`; ELF aarch64 NDK r27; NEEDED set identical to `libGameScopeVK.so` (EGL/GLESv2/GLESv3/X11/xcb). A *second/alternate* GameScope ICD shipped alongside the old one — not a replacement.
- **ADDED `./usr/share/vulkan/GameScopeVK_icd.json`** — 159 B, system-wide ICD manifest, `library_path` → `/data/data/com.winemu/files/usr/lib/libGameScopeV2.so` (api 1.3.216).
- **`libGameScopeVK.so` byte-identical** (md5 `9447d8dff507228bc9183c8146a4482f` both) → existing AI frame-gen path unaffected. All `libjxl*_winemu`, wine, everything else byte-identical. The pre-existing per-user `~/.config/vulkan/icd.d/GameScopeVK_icd.json` (unchanged, in both) still points at `libGameScopeVK.so`; both ICDs coexist.
- ⚠️ **Footgun:** new system-wide ICD json hardcodes `/data/data/com.winemu/files/...`. On BannerHub/renamed-package builds that path won't resolve → `libGameScopeV2.so` unreachable via this ICD until a launch-time per-package V2 manifest writer is added (same class as BannerHub's `BhFrameGenWriter.ensureIcdJsonForCurrentPackage()`). Old VK frame-gen still works (per-user ICD written by the app). Net user impact of the 1.4.1 firmware bump: **none negative** — purely additive; the V2 path is dormant on renamed packages until explicitly wired.

Memory `bannerhub-api-imagefs-routing` updated with the delta + footgun. Diff workdir `~/imagefs-diff-138-141` removed after recording (fully reproducible from the Components release).

## 2026-05-16 — add 6 components (5 GPU drivers + 1 Box64)

Six files staged in `~/API/`, added via a controlled one-shot pipeline (mirrors `add-components.py` repack/upload logic but with scheme-locked names; commit `6f4fc11`, pushed `main` + `master`).

| ID | Name | Type | Source file | md5 |
|----|------|------|-------------|-----|
| 1332 | `SMXZ_Turnip_Gen8_V31` | 2 | `Turnip_Gen8_V31.zip` | `62ee5dab…` |
| 1333 | `SMXZ_Turnip_v26.2.0_R4` | 2 | `Turnio_v26.2.0_R4.zip` | `37d2828e…` |
| 1334 | `SMXZ_Turnip_v26.2.0_R4_OneUI` | 2 | `Turnip_v26.2.0_R4_OneUI.zip` | `43fc8012…` |
| 1335 | `MTR_WN_Turnip_v1.01_Axxx_b` | 2 | `WN-Turnip-1.01-b_Axxx.zip` | `f2889fc0…` |
| 1336 | `MTR_WN_Turnip_v1.01_Axxx_p` | 2 | `WN-Turnip-1.01-p_Axxx.zip` | `eb698f6c…` |
| 1337 | `Box64-Hybrid-Bionic` | 1 | `Box64-Hybrid-Bionic-a2c23e110.wcp` | `ba326af5…` |

### Naming decisions (user-directed)

- **WinNative `WN-Turnip-1.01-*` drivers are MTR builds** → keep the existing `MTR_` prefix, insert `WN` segment after it: `MTR_WN_Turnip_v1.01_Axxx_{b,p}`. No new WN_/WINNATIVE_ prefix introduced. `-b`/`-p` = balanced/performance modifier, kept last per the underscore scheme.
- **R4 builds get the `SMXZ_` prefix.** The bare `Turnip_v26.x_R*` / `Turnip_26.2.0_R3_OneUI` catalog entries are legacy pre-`cfca1be`-normalization duplicates; the current convention (R1/R2/R3, Gen8 V27–V30) is `SMXZ_`. OneUI mirrors its SMXZ sibling `SMXZ_Turnip_v26.2.0_R3_OneUI` (with `v`).
- **Box64 Hybrid-Bionic:** dropped the `-a2c23e110` commit suffix → `Box64-Hybrid-Bionic`, version `Hybrid-Bionic` (mirrors the `Box64-<version>` pattern, e.g. `Box64-0.4.1-fix`).
- SMXZ drivers carry `version: "1.0.0"` (matches siblings); MTR/WN carry `version: "WN-1.01-{b,p}"`.

### Verification

- All 6 md5s confirmed present on the `Components` release (none in `npm run build`'s pre-existing missing-files warning, which lists only older unrelated components).
- Picker order confirmed: `PICKER_NEWEST_LAST_TYPES = {1,2,4}` → both types sort by ID ascending, newest last. The 5 drivers stack at the bottom of the GPU picker after `VIVSI_Turnip_710-720-722_v2.5.6`; `Box64-Hybrid-Bionic` at the bottom of the Box64 picker after `Box64-0.4.3`.
- `total_components` 539 → 545 (+6). Embedded archive metadata left untouched (catalog `display_name` is independent of in-archive `name`).

## 2026-05-16 — GPU driver picker flipped to newest-first

User request: GPU drivers should list newest at the TOP, not the bottom.

- Removed type **2** from `PICKER_NEWEST_LAST_TYPES` in `src/registry/registry.ts` (now `{1, 4}`). Type 2 falls into the default branch → `sortByIdDescending` → highest ID (newest) first.
- The set has two consumers: `manifest-generator.ts` (the `drivers_manifest` picker) **and** `registry.ts:196` inside `sortByTypeAndIdDescending`, used by the `getComponentList` / `getAllComponentList` / `getContainerDetail/*` simulator endpoints. Flip is therefore consistent across the picker and those endpoints.
- **Box64 (type 1) and VKD3D (type 4) deliberately left newest-last** — user scoped the request to GPU drivers only. This is an intentional asymmetry (Box64 newest-bottom, GPU newest-top).
- No catalog data change — `custom_components.json` untouched; only generated files reordered. Verified: `drivers_manifest` top is now id 1336→1335→1334→1333→1332 (the 2026-05-16 adds), Box64 manifest unchanged. Commit `996f1d6`, pushed `main` + `master`.

## 2026-05-16 — GPU driver picker reverted to newest-last

User asked to change the GPU ordering method back. Restored type 2 in `PICKER_NEWEST_LAST_TYPES` (`{1,4}` → `{1,2,4}`), reverting the earlier same-day flip (`996f1d6`). GPU drivers, Box64, and VKD3D all newest-last again. No catalog data change — generated files reordered back. Verified `drivers_manifest` bottom = the 2026-05-16 adds (1332→1336). Commit follows.


## 2026-05-16 — 🐞 ROOT CAUSE: custom Box64/FEX/VKD3D .tzst have .wcp-style layout → extract EMPTY on v6 (NOT yet fixed)

### Symptom (from BannerHub V6 Lite `banner.hub.lite` device testing)
DiRT 3 (x86_64, gameId 131962) and other x86_64 titles fail to launch on v6 when a custom Box64 is selected — `:wine` dies ~12–107 s pre-Wine-init (Java WineActivity UI loads, native wine/box64 tree never spawns; `linker64` thrashes ~75 s, box64 finally exec'd from `usr/bin/box64` then process death → back to library). User suspected the custom Box64 components we added aren't working in v6 — **confirmed correct.**

### Diagnosis (definitive)
On-device `usr/home/components/` audit — custom comps extract to **empty dirs**:
- Box64: `Box64-0.4.3`, `Box64-0.4.1-fix`, `Box64-Hybrid-Bionic` = 0 files
- FEX: `Fex_20260428`, `FEXCore-2603`, `FEXCore-2605` = 0 files
- `vkd3d-proton-3.0.1` = 0 files
- Working (flat-packed): `Box64-0.4.1-2` (1), `Fex-20251025`/`Fex_20260509` (2), `dxvk-2.3.1-async`/`vkd3d-2.12` (2), drivers/mono/vcredist/oalinst/XLiveRedist/etc.

`curl` + `tar --zstd -tf` of the GitHub release assets:
- **WORKING** `Box64-0.4.1-2` (`cd7fe188….tzst`) → `./box64` (flat, bare binary at root)
- **BROKEN** `Box64-0.4.3` (`f5a5de98….tzst`) → `./` + `profile.json` + `box64`
- **BROKEN** `Box64-0.4.1-fix` (`4b6f4157….tzst`) → `./` + `box64` + `profile.json`
- **BROKEN** `Box64-Hybrid-Bionic` (`ba326af5….tzst`) → `./` + `profile.json` + `box64`

**Root cause:** the custom Box64 (and custom FEX/VKD3D) `.tzst` were repackaged from Winlator `.wcp` and retain the `.wcp` internal layout (`./` dir entry + `profile.json` + binary). The GameHub 6.0 / **v6** component extractor for type=1 expects a **flat archive with only the bare binary at root** (as stock `Box64-0.4.1-2`). Given the `.wcp`-style archive it makes the component dir but unpacks no usable binary → empty → per-game translator path resolves empty → x86_64 game dies pre-Wine. Worker `reshapeFor60` is NOT at fault — working vs broken `getAllComponentList` entries are byte-shape identical (display_name/download_url/file_md5/file_name/file_size/id/is_ui/logo/name/type/version/version_code); purely a release-asset payload-layout defect. (The 2026-05-15 `Box64-0.4.3` add already flagged the `.wcp` internal-name mismatch as a risk — this is that risk realized, and broader: the whole `.wcp` layout, not just the name.)

### Fix (NOT yet applied — pending user go-ahead)
Per broken component: re-extract, repackage flat (`tar -C <dir> --zstd -cf out.tzst <binary>` → `tar -tf` = exactly `./box64` / FEX / vkd3d payload; no `profile.json`, no `./` dir entry), re-upload the GitHub release asset, bump `file_md5`/`file_name`/`file_size`/`download_url` in lockstep across `components/box64_manifest`, `data/custom_components.json`, `components/downloads`, `simulator/v2/getComponentList`, `simulator/v2/getAllComponentList`, then `npm run build`. Audit ALL type=1/type=4 customs sourced from `.wcp` for the same defect. Durable rule → memory `bannerhub-api-box64-tzst-flat-layout`. Blocks the BannerHub V6 Lite Steam/Epic+game-launch merge-gate for x86_64 titles. Interim user workaround: select `Box64-0.4.1-2`.

### Scope correction + FIX APPLIED 2026-05-16

**Recursive on-device re-audit corrected the count from 7 → 5.** The first audit only counted top-level files, so components that legitimately extract into a `system32/`/`syswow64/` subdir false-flagged as empty:
- `vkd3d-proton-3.0.1` — archive has NO `profile.json`; extracted fine on device (`system32/`+`syswow64/` populated). **Not broken — left untouched.**
- `Fex_20260428` — archive is bare `libarm64ecfex.dll`+`libwow64fex.dll` at root, byte-identical layout to working `Fex_20260509`. Empty on device for an unrelated reason (never downloaded / transient), **not a packaging defect — left untouched** (re-uploading a correct asset would churn it for nothing; flagged for separate follow-up if it stays empty after a fresh download).

**5 genuinely layout-broken, repackaged + re-uploaded + catalog-updated:**

| Component | old md5 | new md5 | new size | new layout |
|---|---|---|---|---|
| Box64-0.4.3 | f5a5de98… | 2381fcfb… | 4590382 | `./box64` |
| Box64-0.4.1-fix | 4b6f4157… | 02ae1d3d… | 4796628 | `./box64` |
| Box64-Hybrid-Bionic | ba326af5… | fd9286b6… | 4590835 | `./box64` |
| FEXCore-2603 | 6008bf7c… | 0216e6a8… | 2300330 | `libarm64ecfex.dll`+`libwow64fex.dll` |
| FEXCore-2605 | 02fc4d33… | d2bc7916… | 1696433 | `libarm64ecfex.dll`+`libwow64fex.dll` |

Payloads verified post-repack: Box64 = ELF aarch64 PIE (matches working `Box64-0.4.1-2`); FEXCore = PE32+ ARM64 WINE DLLs. New assets `gh release upload … --clobber` to the `Components` release (all 5 confirmed present). `data/custom_components.json` updated surgically (file_md5/file_name/file_size[string-typed, matches 233-entry convention]/download_url; `version_code` 1→2 to force client re-download); `npm run build` regenerated the catalog (box64_manifest/downloads/getComponentList/getAllComponentList carry new md5s, zero residual old md5s; other regen = incidental build-`time` epoch bump). Prevention tooling (wcp→tzst converter + layout validator) added separately so this cannot recur — see follow-up entry. Commit + push (main+master): commit `983fd47`.

**VERIFIED ON DEVICE 2026-05-16** (`banner.hub.lite`, post GH-Pages propagation): user re-downloaded; `Box64-0.4.3` & `Box64-Hybrid-Bionic` now extract `box64` (files=1, were 0). With Box64-Hybrid-Bionic, box64 is exec'd from the component dir and **Wine fully boots** (`esync up and running`, ProcessHelper Wine-debug, ntoskrnl/init_peb) — the native tree that was 100% absent pre-fix. Packaging defect conclusively resolved. Separate residual (not this bug): DiRT 3 is 32-bit and `onStopGame`s with `err:wow:load_64bit_module c000007b` (STATUS_INVALID_IMAGE_FORMAT) under x64-Proton experimental wow64 — 32-bit/container/wow64 compat, tracked apart.

## 2026-05-20 — Tag `[Original GameHub Driver]` on XiaoJi-origin entries in custom_components.json

Follow-up to `1625da3` (blurb override on XML-sourced drivers). The override file targets the 84 type=2 entries in `sp_winemu_all_components12.xml` by id. But `data/custom_components.json` also carries XiaoJi-published drivers as separate entries (different id range 1104+, named to match upstream), and those weren't covered by the override layer — they had only generic family-template blurbs from the 2026-05-19 backfill.

Cross-referenced `data/custom_components.json` type=2 (188 entries) against `~/sp_winemu_unified_resources.xml` type=2 (118 entries, upstream 6.0.4 unified resources mirror) by case-insensitive `name` match → 32 overlap. Those 32 entries got `[Original GameHub Driver] ` prepended to their existing blurb via surgical text replacement (anchored on `"id": N,` → next `"blurb": "..."`, no JSON re-serialization → diff stays exactly 32 lines).

ids prefixed: 1104, 1107–1118, 1120–1128, 1297, 1317–1319, 1322–1327. Remaining 156 (MTR, SMXZ, WHITE, A8XX MR drafts, Banners Turnip, Mesa-git, PixelyIon, Danil's fork, Deck, etc.) untouched — confirmed non-XiaoJi community builds. Prefix style intentionally distinct from the override file's `original Gamehub Driver — ` (lowercase, em-dash) — bracketed form chosen per user direction; the two annotations apply to disjoint id ranges (XML 42–388 via override vs custom_components 1104+ inline). No build run; CI regenerates served JSON on push.

## 2026-05-21 — Catalog add: `DXVK-2.4.1-fix` (id 1339)

Added a new DXVK type=3 entry sourced from a hand-supplied `dxvk-2.4.1-fix.wcp` (sys-driver-fix variant of upstream DXVK 2.4.1). `scripts/wcp2tzst.sh --type dxvk` repacked the archive (stripped `profile.json`, no `./` wrapper) → md5 `3fa28e6e10c256a7ae4f55749f453d4f`, 8493387 bytes; `scripts/check_component_layout.sh` returned OK (10-DLL `system32/`+`syswow64/` layout, matching the existing DXVK sibling shape). Asset uploaded to the `Components` release; `data/custom_components.json` got a 13-line append (id 1339 — next free above the 1338 high-water mark) carrying name/version/version_code derived from the .wcp's internal `profile.json` (`versionName: "2.4.1-fix"`, `versionCode: 1`). `npm run build` regenerated 22 endpoint files — dxvk total 46 → 47; all other regen is just build-`time` epoch bumps. dxvk_manifest now serves id 1339 alongside the prior 17 custom DXVK entries.

## 2026-05-21 — Proton 9/10 x64 + Proton 9 arm64x `sub_data` 404 fix (commit `7c73883`)

**Device-verified shipped fix** for long-standing "Container installation failed" toast on x86_64 Proton layers across **BHL 1.0.2 + BannerHub 3.7.5 + bannerhub-revanced v6** (all three apps share the same `simulator/v2/getContainerList`).

### Root cause

Live logcat capture on `com.xiaoji.egggame` (BHL Original v1.0.2 / Pocket FIT) showed Drake.NET ConvertException on a 404 GH-Releases asset:

```
E runFailure: err = com.drake.net.exception.ConvertException:
  https://.../Components/751b2ec403b86ddd7357206f7a85b301.tzst …(null:89)
```

That URL was the `sub_data.sub_download_url` for `proton10.0-x64-1` (id 10) in `data/containers.json`. Engine fetches this ~4 MB supplementary tzst during container init; on 404, failure propagates via Drake.NET → `PcEmuSetupDialog.checkWineAndContainer$3$1.invokeSuspend` → toast `winemu_container_installation_failed` (R.string id `0x7f130c29`).

Three entries had broken hashes — pattern looked like a copy-paste mistake where `sub_file_name` was correct but `sub_download_url` + `sub_file_md5` carried unrelated hashes from a different/deleted revision:

| id | name | old broken hash | status | new hash |
|----|------|-----------------|--------|----------|
| 10 | proton10.0-x64-1   | `751b2ec…`                                  | 404 (URL)  | `ac15e5a378…` (real 4.08 MB tzst, matches top `file_md5`) |
| 4  | proton9.0-x64-3    | URL OK; `sub_file_md5=6f41b9c…`             | md5 hash file 404 | `83b3a2a16f…` (URL's filename hash) |
| 9  | proton9.0-arm64x-3 | `ae9d3f0…`                                  | 404 (URL)  | `2ff6952b6e…` (real 3.98 MB tzst, matches top `file_md5`) |

### Fix

Three surgical 2-line edits in `data/containers.json` (6 lines total). `npm run build` regenerated `simulator/v2/getContainerList` and `getContainerDetail/{4,9,10}`. Diff = 18 files; remaining 15 are build-`time` epoch bumps (executeScript pair, allComponentList, componentList, defaultComponent, imagefsDetail, getContainerDetail/{2,3,5,6,7,8,11}) — zero content drift.

### Engine-side semantics — sub_data (reusable)

- `download_url` (top) = wine binary archive (~150–220 MB, `wine_<flavor>.tar.zst`).
- `sub_data.sub_download_url` = supplementary tzst (~3.9–4.1 MB) — **REQUIRED** for container init to succeed; engine aborts the launch on its 404.
- Naming convention in working entries: filename = `<top file_md5>.tzst` (= `sub_file_name`).
- `sub_file_md5` is NOT verified against file content — proven by the working baseline `proton10.0-arm64x-2` (id 2) which carries a mismatched `sub_file_md5=439b7ec…` yet ships fine. Safest setting: = the URL filename hash so all three fields agree.

### Build-time validation gap (follow-up)

`checkMissingFiles` in `dist/index.js:51` walks `registry.getAllOriginalInfo()` which only contains component XML entries; container `sub_data` URLs are not in the validation set, so this class of bug ships silently. **Follow-up:** extend `getAllOriginalInfo()` (or add a parallel sweep) to surface containers' `sub_data.sub_download_url` for the same release-asset-presence check that catches missing component files today. Would have caught this in v1.0.1 pre-release. Filed as a soft TODO — not actioned this commit.

### Cross-app coverage

The `/v6/simulator/v2/getContainerList` handler in `bannerhub-worker.js:985` proxies the same static file and only mirrors `is_steam → isSteam`; `sub_data` passes through verbatim. So fixing the source file silently fixed bannerhub-revanced v1.5.1-604 (GameHub 6.0.4 base) at the same time, alongside BHL 1.0.2 and BannerHub 3.7.5 (both 5.x snake-case pass-through).

## 2026-05-22 — Proton sub_data fix follow-up: regression discovered, NOT shipped

Re-audited the May 21 fix after a user-side regression report. Findings below; no code changes pushed this session — diagnostic pending user input.

### User-reported symptom

BannerHub-ReVanced v1.5.1-604 (v6/GameHub 6.0.4 base): a game that previously booted with **sound + actual gameplay** now boots with **sound + black screen** since `7c73883` shipped. Classic missing-or-wrong wineprefix signature (Wine starts, audio drivers load, but renderer init fails → no frames presented).

### Audit results (live HEAD against `Components` release, ~17:00 EDT)

1. **The May 21 fix wrote the wrong `sub_file_md5` on all 3 touched entries.** Convention across every untouched working container (id 2, 3, 5, 6, 7, 8) is: `sub_file_name = <binary_md5>.tzst` AND `sub_file_md5 ≠ file_md5` (wineprefix is a separate file with its own content hash). The fix instead set `sub_file_md5 = file_md5` (binary archive's md5) for id 4/9/10.

   | id | name           | binary file_md5 | sub_file_md5 (post-fix) | match? |
   |----|----------------|-----------------|--------------------------|--------|
   | 2  | proton10.0-arm64x-2 | `6dcb13706c…` | `439b7ec0ae…` | ≠ ✓ correct |
   | 4  | proton9.0-x64-3     | `83b3a2a16f…` | `83b3a2a16f…` | **= ✗ wrong** |
   | 9  | proton9.0-arm64x-3  | `2ff6952b6e…` | `2ff6952b6e…` | **= ✗ wrong** |
   | 10 | proton10.0-x64-1    | `ac15e5a378…` | `ac15e5a378…` | **= ✗ wrong** |
   | 11 | proton11.0-arm64x   | `19f1e3ed3f…` | `10e4cb165a…` | ≠ ✓ correct |

2. **Files DO exist as real ~3.7–4 MB wineprefixes on the release.** HEAD/200:
   - `ac15e5a378….tzst` (id 10) → 4,082,239 B
   - `2ff6952b6e….tzst` (id 9)  → 3,983,209 B
   - `83b3a2a16f….tzst` (id 4)  → 3,909,211 B
   - Baseline `6dcb13706c….tzst` (id 2) → 3,882,744 B (sanity check)

3. **id 11 (proton11.0-arm64x) sub_data is separately 404.** `19f1e3ed3fe6985953039820681faa0f.tzst` does not exist on `Components`. NOT in scope of the May 21 fix — a new/separate breakage. Likely from the p11-banner build not uploading its paired wineprefix archive.

### Reconciling the "md5 not verified" claim from the May 21 entry

The May 21 PROGRESS entry asserts `sub_file_md5` isn't verified against file content (basis: id 2 ships fine with a mismatched md5). That holds — **install proceeds despite the mismatch**. So the symptom is NOT an install failure; the wineprefix successfully unpacks. The black-screen-with-sound therefore points to a different layer: **the wineprefix content itself is wrong shape for v6** (likely pre-v6 `xuser` user-dir convention vs v6's expected `steamuser` per the Winlator→GameHub layer mapping notes — Wine boots fine without `users/steamuser/` but the v6 launcher's renderer init relies on registry/path layout that's missing → audio works, video never starts).

This also explains why BHL 1.0.2 egggame device-verified the fix as working on May 21: egggame is a minimal smoke test that doesn't exercise the renderer init paths that fail on real games.

### Diagnostic pending — what to ask user when back online

Inside the broken v6 game's per-game settings dialog: **which Wine/Proton container is selected?**
- id 4 / 9 / 10  → confirms this regression's scope; fix per (A) below.
- id 11          → separate (missing wineprefix file); fix per (B) below.
- id 2           → root cause is elsewhere — investigate imagefs/component updates.

### Follow-up commits queued (NOT pushed)

**(A) Repair sub_data for id 4 / 9 / 10.** Two options to evaluate:
   - Cheap: re-derive `sub_file_md5` by hashing each release file. Doesn't fix black-screen if content is structurally wrong.
   - Real: repack the wineprefix archives from a known-good v6 donor (id 2's baseline or a fresh `proton11.0-arm64x` style prefix migrated for x64). Upload new tzsts, regenerate catalog. This is what likely needs to happen given the symptom.

**(B) Re-upload missing sub_data for id 11.** `19f1e3ed3fe6985953039820681faa0f.tzst` needs to either be uploaded fresh (from p11-banner build artifacts) or repointed at a working wineprefix. Currently every Proton 11 arm64x install on v6 fails at the sub_data step.

**(C) Build validator extension (carried over from May 21 TODO).** Extend `checkMissingFiles` / `getAllOriginalInfo()` to walk container `sub_data.sub_download_url`. Plus: warn if `sub_file_md5 == file_md5` (= the May 22 anti-pattern). Plus: warn if `sub_file_name`'s hash prefix ≠ `file_md5` (catches name/binary drift).

**(D) v6 installer instrumentation.** Does v6 surface ANY error when an unpacked sub_data wineprefix lacks `users/steamuser`? If silent, that's a UX bug — every "wineprefix shape wrong for v6" failure looks like a generic black screen. Worth logging.

### Repo state going home

`bannerhub-api` HEAD = `ab4a448` (May 21 docs commit on top of `7c73883`). Working tree clean. Nothing committed this session. May 21 fix remains live in production until follow-up (A)/(B) lands.

### Adjacent work this session (logged separately)

Outside `bannerhub-api`: decompiled `GameHub_6.0.2.apk` to `~/gh602-decompile/` (first time), traced the HUD "+" engine-name badge across 6.0.2/6.0.4 (saved as memory `reference_gamehub_hud_plus_badge`), and analyzed GPU Passthrough pacing regression vs 6.0.2 Native Rendering (folded into memory `reference_gamehub_gpu_passthrough`). All three live in `~/.claude/projects/-home-claude-user/memory/`. Relevant here only because v6 = GameHub 6.0.4 base, so the wineprefix `steamuser` convention is a 6.0.x expectation, not a 5.x one.

## 2026-05-22 evening (initial attempt, REVERTED) — /v6/ upstream-CDN override for Proton ids 4/9/10/11

User retrieved the upstream Xiaoji unified resources XML (`sp_winemu_unified_resources.xml` from `/storage/emulated/0/Download/`) — the SharedPreferences cache dumped from a GameHub 6.0.4 device. Extracted authoritative upstream URLs for the four affected Proton containers and wired a `/v6/`-only override in the worker. 5.x stays on the static catalog.

### Critical reframe of the May 21 fix

Parsing the upstream XML's `CONTAINER:*` entries revealed: **every "deleted" sub_data hash we cleaned up on May 21 was actually the correct upstream md5 all along.**

| id | upstream subData.fileMd5 | pre-fix value on our API | match? |
|----|--------------------------|--------------------------|--------|
| 4  | `6f41b9c15b5bc97a0365b65da2b7545f` | `6f41b9c15b…` | ✓ |
| 9  | `ae9d3f0c04341ac4fbb933f1ce4b6409` | `ae9d3f0c04…` | ✓ |
| 10 | `751b2ec403b86ddd7357206f7a85b301` | `751b2ec403…` | ✓ |
| 11 | `10e4cb165a42dd2a4416b7fbff687bc6` | `10e4cb165a…` | ✓ |

Our catalog entries had been identity-copied from upstream when first added (correct hashes), but the actual archive files were never uploaded to our `Components` GitHub release. The 404s in era C weren't drift — they were missing mirror uploads. The May 21 fix repointed the URLs at an *existing-but-wrong* file (the binary archive itself), which made `bannerhub-revanced` v6 install "succeed" while loading the wrong-shape wineprefix.

### The right fix: send v6 traffic to upstream directly

Upstream Xiaoji archives at `uxdl.mac520.com/ux-landscape/pc_zst/…` are byte-correct for GameHub 6.0.4 (`steamuser` user-dir, 62 reg refs, current Proton revisions) by definition — they're what the upstream client downloads. Pointing /v6/ traffic at them bypasses our mirror entirely for these four entries, while leaving the static catalog (and thus BHL 1.0.2 + BannerHub 3.7.5) on the existing self-hosted path.

### Worker patch (+82 lines, single file)

`bannerhub-worker.js`:

1. **New constant** `V6_CONTAINER_UPSTREAM_OVERRIDES` declared inside the per-request handler (~line 510), populated from the unified XML. Map shape: id → `{file_name, file_md5, file_size, download_url, sub_data:{sub_file_name, sub_file_md5, sub_download_url}}`. Only ids 4/9/10/11.
2. **New helper** `applyV6ContainerOverride(data)` mutates the inner `data` object in place if its id is in the map; no-op otherwise.
3. **`getContainerDetail` handler** (~line 647): on `is60 && V6_CONTAINER_UPSTREAM_OVERRIDES.has(id)`, parse JSON, apply override, re-serialize. Other ids: byte pass-through. 5.x: pass-through.
4. **`getContainerList` handler** (~line 985, `is60` branch): iterate `data.data`, call `applyV6ContainerOverride(c)` per row alongside the existing `isSteam` mirror loop.

### Behavior verified by simulation harness

Ran extracted override map + applier against the actual static payloads in `simulator/v2/getContainerDetail/{10,2}` and `simulator/v2/getContainerList`. Results:

- **id 10 5.x payload** (unchanged): `download_url = https://github.com/.../wine_proton_10.0_x64.tar.zst`, `sub_data.sub_file_md5 = ac15e5a378…` (post-May-21 bogus value retained).
- **id 10 /v6/ payload** (after override): `download_url = https://uxdl.mac520.com/ux-landscape/pc_zst/ac15/e5/a3/wine_proton_10.0_x64.tar.zst`, `sub_data.sub_download_url = https://uxdl.mac520.com/ux-landscape/pc_zst/751b/2e/c4/751b2ec403…tzst`, `sub_data.sub_file_md5 = 751b2ec403…` (restored to original upstream).
- **id 2** (not in override map): `applyV6ContainerOverride` is a no-op → unchanged.
- **getContainerList** post-override iteration:
  - ids 4/9/10/11 → UPSTREAM (uxdl.mac520.com)
  - ids 2/3/5/6/7/8 → OUR MIRROR (github.com/The412Banner/bannerhub-api/releases)

`node --check bannerhub-worker.js` → clean. `git diff --stat` → `1 file changed, 82 insertions(+)`. No catalog files, no `data/*.json`, no `simulator/*` touched.

### What 5.x sees: nothing different

`simulator/v2/getContainerList`, `getContainerDetail/{N}` static files unchanged. BHL 1.0.2 + BannerHub 3.7.5 continue reading the post-May-21 catalog, which has been device-verified for the `xuser`-tolerant BHL path on egggame.

### What v6 sees now

`bannerhub-revanced` v1.5.1-604 (GameHub 6.0.4 base) hits `/v6/simulator/v2/getContainerDetail?id={4,9,10,11}` → worker reads static, applies override, serves upstream Xiaoji URLs. Client downloads `wine_proton_<n>.tar.zst` from `uxdl.mac520.com` and the matching ~4 MB `<sub_md5>.tzst` wineprefix (steamuser-flavored) from the same CDN. Install completes with a v6-canonical bottle. Game should boot sound + gameplay.

### Quirks worth noting

- **id 4 lives in `ux-landscape-test`** (not the production `ux-landscape` bucket) per the upstream XML. Carried verbatim — flag for future check if Xiaoji ever retires test buckets.
- **Upstream `subFileSize` is `null`** for all four entries. We don't carry `sub_file_size` in our snake-case schema anyway; no client appears to need it.
- **id 2's upstream is `f855339e3d…` version 1.0.4 vc=5** vs our static `6dcb13706c…` version 1.0.0. Our id 2 is stale relative to upstream but still works for both 5.x and v6 on-device, so left untouched — would only matter if a future upstream bump introduces a hard incompatibility. Deferred.

### Pending before this can ship

1. **Diagnostic: which container is the broken game using?** Open question from earlier in this session. If 4/9/10/11 → push the worker patch and expect resolution. If id 2 or a Wine entry → don't push the worker change yet; root cause is elsewhere (imagefs/components/launcher delta).
2. **Push.** `git commit -m "..." && git push` on `main`. Cloudflare deploys the worker automatically.
3. **Device verify.** Same Proton 10 x64 (or whichever) game that was sound+black-screen. After a container reinstall or v6 cache clear → expect sound+gameplay.

### Architecture note for next session

This generalizes. If upstream rotates a Proton revision, refresh the map entries. If we want to extend the pattern to the wine entries (ids 3/5/6/7/8) or unify on upstream for everything on /v6/, the override map is the right scaffolding — just add more entries. The full-mirror or single-source-of-truth approaches (Options 2 and "unify" from the earlier strategy discussion) remain available as later steps if this iteration proves insufficient.

## 2026-05-22 late — Proton sub_data: MIRROR APPROACH (the right fix, shipped)

User correction: "you were supposed to download those components for us to host on the GitHub repo." The worker `/v6/` override from the previous section was the wrong choice — it would have made v6 traffic dependent on Xiaoji's CDN reliability. Correct approach is to mirror the upstream wineprefix archives to our `Components` GitHub release and serve everything from our own infrastructure, unifying 5.x and v6 on a single catalog.

### What was done

1. **Downloaded** the 4 upstream Xiaoji wineprefix archives from `uxdl.mac520.com`:
   - `6f41b9c15b5bc97a0365b65da2b7545f.tzst`  (id 4 sub_data, 3,909,211 B)
   - `ae9d3f0c04341ac4fbb933f1ce4b6409.tzst`  (id 9 sub_data, 3,983,209 B)
   - `751b2ec403b86ddd7357206f7a85b301.tzst`  (id 10 sub_data, 4,082,239 B)
   - `10e4cb165a42dd2a4416b7fbff687bc6.tzst`  (id 11 sub_data, 32,186,652 B — Proton 11 is a fresher / fuller prefix)
2. **md5-verified** each downloaded file against its filename hash (all 4 match — files are content-addressed correctly).
3. **Uploaded** via `gh release upload Components` to `The412Banner/bannerhub-api` (id 11's archive was already on the release; ids 4/9/10 are new uploads).
4. **Verified mirror availability** — HEAD against `https://github.com/The412Banner/bannerhub-api/releases/download/Components/<hash>.tzst` for all 4 returned HTTP 200 with matching `content-length`.
5. **Reverted the worker `/v6/` override patch** — no longer needed, the May 22 evening commit-in-working-tree was rolled back via `git checkout -- bannerhub-worker.js` before this change. Worker is byte-identical to `ab4a448`.
6. **Re-edited `data/containers.json`** to restore the original upstream `sub_file_md5` values (the same hashes that were "wrong" pre-May-21 are now correct — we host the files they point at), with `sub_file_name` + `sub_download_url` realigned to match. Original 2-space indentation preserved. 4 entries × 3 fields = 12 line edits.
7. **`npm run build`** regenerated the served catalog. `data/containers.json` diff = 20 lines (4 entries × 5 lines/entry with context). Other `simulator/v2/*` files: timestamp-only churn.

### Final containers.json shape (post-fix)

| id | sub_file_name | sub_file_md5 | sub_download_url tail | mirror status |
|----|---------------|--------------|-----------------------|---------------|
| 4  | `6f41b9c15b…tzst` | `6f41b9c15b…` (upstream) | `…/Components/6f41b9c15b….tzst` | 200 OK ✓ |
| 9  | `ae9d3f0c04…tzst` | `ae9d3f0c04…` (upstream) | `…/Components/ae9d3f0c04….tzst` | 200 OK ✓ |
| 10 | `751b2ec403…tzst` | `751b2ec403…` (upstream) | `…/Components/751b2ec403….tzst` | 200 OK ✓ |
| 11 | `10e4cb165a…tzst` | `10e4cb165a…` (upstream, unchanged) | `…/Components/10e4cb165a….tzst` | 200 OK ✓ |

For id 11 specifically, the `sub_file_md5` was already correct (`10e4cb165a…`) but `sub_file_name` and `sub_download_url` pointed at the 404'ing `19f1e3ed3f….tzst` (= the binary md5 with `.tzst` suffix, an obsolete naming convention). Repointed to match the actual upstream filename (`<sub_md5>.tzst`).

### What this fixes

- **v6 (`bannerhub-revanced` v1.5.1-604 / GameHub 6.0.4 base):** receives steamuser-flavored upstream wineprefixes from our mirror. Container install completes with correct shape → DXVK/d3d device init finds expected `users/steamuser/...` paths → renderer presents frames. Sound + black-screen regression resolved.
- **BHL 1.0.2 + BannerHub 3.7.5 (5.x family):** same JSON, same wineprefix archives. Per the prior memory note that `sub_file_md5` is leniently checked + the upstream archives are `steamuser`-flavored, BHL should remain compatible (gamehub-lite tolerates `steamuser` paths in practice — minimal smoke games like egggame definitely will, full games likely will too). **If BHL regresses post-deploy, revert this entry's specific sub_data block to the May 21 values** — but device test first; the unify hypothesis is that one shape works for both clients.
- **id 11 (`proton11.0-arm64x`):** no longer 404s on install. Same wineprefix as upstream ships.

### Diff scope

- `data/containers.json`: 20 lines (4 entries × 5 lines including context)
- `simulator/v2/getContainerDetail/{4,9,10,11}`: regenerated to match (8/8/8/4 lines respectively for the changed entries)
- `simulator/v2/getContainerDetail/{2,3,5,6,7,8}`: timestamp epoch only (1 line each — `npm run build` always touches `time` on every file)
- `simulator/v2/getContainerList`, `getAllComponentList`, `getComponentList`, `getDefaultComponent`, `getImagefsDetail`, `executeScript/{generic,qualcomm}`: timestamp churn only

`bannerhub-worker.js` UNCHANGED from HEAD.

### Build validator follow-up (still queued)

`checkMissingFiles` in `dist/index.js:51` should walk container `sub_data.sub_download_url` (currently only validates component XML entries). Would have caught the May 21 misalignment before it shipped. Same TODO as the May 21 entry. Plus: warn if `sub_file_md5 == file_md5` (= the May 21 anti-pattern from binary-md5 reuse).

### Next steps for resume

1. Commit + push. Cloudflare deploys the static catalog from `the412banner.github.io/bannerhub-api` (same Pages site the worker reads from), so once the commit lands on `main` the live API serves the new JSON.
2. Device test on bannerhub-revanced v1.5.1-604: pick a game that was sound+black-screen pre-fix on Proton 10 x64 (id 10) → reinstall the container or clear cache → relaunch. Expect sound + gameplay.
3. Smoke-test BHL 1.0.2 egggame and one other game to confirm the steamuser-flavored prefix doesn't regress 5.x. If it does, see "what this fixes" → revert the affected entry's sub_data block only.

## 2026-05-29 — Container bump: `proton10.0-arm64x-2` 1.0.3/vc4 → 1.0.4/vc5 (match upstream)

Diffed our container catalog against a fresh on-device upstream dump (`/storage/emulated/0/Download/sp_winemu_unified_resources.xml`, 10 `CONTAINER:*` keys). 9/10 byte-identical; only **id 2 (`proton10.0-arm64x-2`)** had drifted — upstream moved it to a new build.

### What changed upstream
- **Binary:** `wine_proton10.0-arm64x-2.tar.zst` (md5 `6dcb1370…`, 216,807,973 B) → `wine_proton10.0-arm64x-5.1.tar.zst` (md5 `f855339e3d05b3824538c462548c06c3`, 235,985,629 B, +19 MB).
- **Wineprefix (`sub_data`):** new content, md5 `9332aa643892080441c4e8ddbd94e4ce`. Upstream stores it path-named by sub-md5 (`…/9332/aa/64/9332aa64….tzst`) but client-facing `subFileName` is the main md5 (`f855339e….tzst`).
- **version 1.0.3 → 1.0.4, version_code 4 → 5.**

### Files mirrored to the `Components` release
Downloaded both from `uxdl.mac520.com/ux-landscape/pc_zst/…`, md5-verified, uploaded via `gh release upload --clobber`:
- `wine_proton10.0-arm64x-5.1.tar.zst` (md5 ✓, HEAD content-length 235985629 ✓)
- `f855339e3d05b3824538c462548c06c3.tzst` — the sub asset, **named after the main md5** per our `sub_file_name` convention (mirrors current id-2 pattern where the sub asset was `6dcb…tzst`), content md5 `9332aa64…`, HEAD content-length 3986829 ✓.

### Three served representations updated (commit `b889385`, pushed to `main` + `master`)
- `simulator/v2/getContainerList` — read by **v5** (GITHUB_ROUTES passthrough) **and v6** (is60 branch, mirrors `is_steam`→`isSteam`). Single source for both client list views.
- `simulator/v2/getContainerDetail/2` — **v6-only** per-id detail call (GameHub 6.0).
- `data/containers.json` — reference doc only (NOT read at runtime), kept in sync.

`bannerhub-worker.js` UNCHANGED. `data/containers.json` is **not** a runtime source — the worker proxies static files from the Pages site `the412banner.github.io/bannerhub-api` (Pages legacy build, branch `main`, path `/`). Edits to the two `simulator/v2/*` files are what actually change served data.

### Live verification (after Pages rebuild — built in ~25s on commit `b889385`)
- `…/simulator/v2/getContainerDetail/2` → version 1.0.4, vc 5, file `wine_proton10.0-arm64x-5.1.tar.zst`, md5 `f855339e…`, sub_md5 `9332aa64…` ✓
- `…/simulator/v2/getContainerList` id=2 → same ✓

The vc4→vc5 bump is what re-fires v6's strict `sub_file_md5` check and prompts already-installed clients to upgrade. Old 1.0.3 assets left on the release (rollback safety; harmless).

### Why this was needed
Only out-of-date container vs upstream. The other 9 (5 wine + 4 proton) remain byte-identical: matching md5s, sizes, and version_codes. No device retest scheduled by user this session — change is a straight upstream parity bump (same archive upstream already ships), not a custom rework.

## 2026-05-29 — proton11.0-arm64x bump 1.0.2/vc3 → 1.0.3/vc4 (upstream parity, mirrored)

Upstream (Xiaoji v6 catalog) moved `proton11.0-arm64x` to **1.0.3 / versionCode 4** with **both archives re-hashed** (this is a real binary change, not a metadata-only re-sync like today's proton10 bump):

| | old (1.0.2) | new (1.0.3) |
|---|---|---|
| main md5 | `19f1e3ed3fe6985953039820681faa0f` | `ef393d5ce13119bcd23a4aede9e23b67` |
| main size | 251,416,426 | 252,693,702 |
| sub md5 | `10e4cb165a42dd2a4416b7fbff687bc6` | `661567241b404c1aa900eca56a7df237` |
| sub size | — | 4,074,031 |

### Mirror (not direct-CDN)
Pulled both from `uxdl.mac520.com/ux-landscape/pc_zst/...`, md5-verified locally (exact match), then uploaded to our `Components` GitHub release as `ef393d5ce13119bcd23a4aede9e23b67.tar.zst` + `661567241b404c1aa900eca56a7df237.tzst`. `download_url`/`sub_download_url` point at our release — keeps the self-hosted/offline model and passes v6 strict `sub_file_md5`. Old 1.0.2 assets left on the release (rollback safety).

### Manifest edits (served from Pages `main` root)
- `simulator/v2/getContainerList` — proton11 entry (read by **both v5 and v6**; worker only adds camelCase `isSteam` for v6 → v5 gets the bump too, as requested).
- `simulator/v2/getContainerDetail/11` — v6 per-id detail.
- `data/containers.json` — source/record mirror.

All three JSON-validated; list + detail both report `1.0.3 / 4` with the new md5s. The `data/sp_winemu_strings_by_type.txt` reference dump (where the upstream string was read from) is not runtime-served and left as-is.

## 2026-06-02 — added 2 WinNative (MTR_WN) Turnip v1.02 drivers (ids 1353/1354)

Added the `WinNative-Emu/Drivers` release **`v1.02`** Turnip pair to the catalog (type 2). Both **Mesa 26.2.0-devel (git-154d3b5812)**, AdrenoTools format, minApi 29, changelog *MR 41562 / 41477 / 39491*. Downloads sha256-verified against the release digests before conversion.

| id | name / display_name | version | file (md5-named) | size |
|---|---|---|---|---|
| 1353 | `MTR_WN_Turnip_v1.02_Axxx_b` | `WN-1.02-b` | `62a6e21852f503d813e023713106c7f8.tzst` | 1,996,504 |
| 1354 | `MTR_WN_Turnip_v1.02_Axxx_p` | `WN-1.02-p` | `222087d5f1b664a0ad00fee74b8abb41.tzst` | 1,997,802 |

### Naming convention
Matched the prior WinNative pair (ids 1335/1336 `MTR_WN_Turnip_v1.01_Axxx_b/_p`): `name == display_name`, `version` = the meta.json `driverVersion` string (`WN-1.02-b`/`-p`, not a guessed Vulkan x.y.z), and **md5-named** `file_name`. `b` = "Balanced", `p` = "Performance" (from each zip's meta.json).

### Packaging
Per the verified Turnip recipe: strip the AdrenoTools `meta.json`, keep only `libvulkan_freedreno.so`, repack as a single root-owned `./libvulkan_freedreno.so` member via `tar --owner=0 --group=0 --sort=name | zstd -19`. Both pass `scripts/check_component_layout.sh`. Binaries uploaded to the `Components` release.

### Build + ship
`npm run build` regenerated 21 files (GPU Drivers count 279→281, total 562; the "missing files" warning is the usual pre-existing tech-debt + the two just-added until upload, non-fatal). Commit `149b7d0`, pushed **both** `main` and `master`.

**Gotcha:** the first `git add -A` swept in untracked local-only files — the unpushed Nightlies-mirror scaffold (`mirror-nightlies-emulation.yml` + `scripts/sync_nightlies.py` + `data/nightlies_sync.json`), an `.xml.bak`, and `gamehub_reports/5X_API_UPSTREAM_AUDIT.md`. Caught before push; `git reset --soft HEAD~1` + staged only `data/custom_components.json components/ simulator/`. Stage explicit paths in this repo — it carries local-only scaffolds.

### Live verification
Both names present at `https://bannerhub-api.the412banner.workers.dev/simulator/v2/getAllComponentList` (plain + `/v6/` paths) and on raw GitHub `main`.

## 2026-06-07 — imagefs Firmware 1.4.1 → 1.4.2 (re-applied after earlier revert)

Bumped the Firmware (imagefs) catalog entry to upstream **1.4.2 / versionCode 32**.

- **Asset:** `imagefs_142.zst` (already on the `Components` release; md5 `6bcdc2568d26d6dbe90468fcdb4490ce`, size 173024718) — verified against the local Downloads copy + the live release asset before editing. No upload needed.
- **Source upstream string:** `IMAGE_FS:Firmware` → version 1.4.2, vc32, `uxdl.mac520.com/.../imagefs.zst`, fileMd5 `6bcdc256…`, fileSize 173024718.
- **All 7 lockstep metadata sites moved together:** `data/imagefs.json` (source of truth) → `npm run build` regenerated `simulator/v2/getImagefsDetail` + `simulator/executeScript/{generic,qualcomm}`; the `{generic,qualcomm}_steam` variants (not covered by the generator) + the worker `is60` inline branch (and its comment block) were hand-edited.
- **Build churn reverted:** the build also rewrote ~14 other `simulator/v2/*` files with a regenerated `"time"` timestamp only — those were `git checkout`-reverted so the commit is scoped to the firmware bump.
- Commit `4d05618` on `master`, pushed `master` + `main` (both FF `af28837..4d05618`).

**Context — this re-applies a previously-reverted change.** `3c962fd` ("imagefs Firmware 1.4.1->1.4.2 ONLY, isolated test on 6.0.4 client" — to isolate whether the 6.0.7 imagefs broke the 6.0.4 client) was reverted by `99ede06`, and broader sync commits bundling 1.4.2 were also reverted. Maintainer confirmed 6.0.4 compatibility and chose to ship anyway.

### Live verification
- 5.x path live: `https://the412banner.github.io/bannerhub-api/simulator/v2/getImagefsDetail` → `version 1.4.2 / version_code 32 / imagefs_142` after Pages deploy `27111262116` (success). The worker proxies this static route, so 5.x clients get 1.4.2 immediately.
- **6.0 path NOT yet live:** `getImagefsDetail` for 6.0 is served by the inline `is60` branch in `bannerhub-worker.js`. There is **no wrangler/deploy workflow in the repo** — the worker must be redeployed manually (Cloudflare / `wrangler deploy`) before 6.0 clients see 1.4.2. Until then 6.0 keeps serving 1.4.1.

**Note:** `mirror-imagefs.yml` is unrelated here — it's `workflow_dispatch`-only and mirrors a generic `imagefs.zst` from `Producdevity/gamehub-lite-api`, not the version-named `imagefs_142.zst` asset or any metadata JSON.

### Reverted same day — split-brain broke 6.0
Device-tested on the 6.0 client (bannerhub-revanced v6, 6.0.8 base): **"Task 'Download Game Config' failed."** Root cause: the worker redeploy was skipped, so the worker's inline `getImagefsDetail` stayed 1.4.1 while the Pages-served `executeScript` config (which the worker proxies, and which carries the imagefs block) flipped to 1.4.2 — a split-brain. The 6.0 client got a game config referencing 1.4.2 while firmware-detail reported 1.4.1, and the config task failed. Reverted via `git revert 4d05618` → `6840ec8`, pushed `master` + `main`; Pages redeployed, all surfaces back to 1.4.1, live-verified. (`mirror-imagefs.yml` / worker both confirmed 1.4.1.)

## 2026-06-07 (later) — imagefs Firmware 1.4.1 → 1.4.2, DONE CORRECTLY (Pages + worker in lockstep)

Re-applied 1.4.2 **with the worker redeploy this time**, eliminating the split-brain that broke the first attempt.

- **base.tzst pre-check:** confirmed our hosted `base_v101.tzst` is byte-identical to upstream `COMPONENT:base` (real md5 `96df60f3cff612a9747e56cae9d4c6e8`, size 83424612, v1.0.1/vc2, type 5) — no base change needed alongside the firmware.
- **All 7 lockstep sites → 1.4.2** (same method as before: `data/imagefs.json` source → build → regen `getImagefsDetail` + `executeScript/{generic,qualcomm}`; `_steam` variants + worker `is60` branch hand-edited; ~14 time-only churn files reverted). Commit `033db6f`, pushed `master` + `main`.
- **Worker deployed via CF REST API** (the missing step). No `wrangler.toml`; deploy = `PUT /accounts/{acct}/workers/scripts/bannerhub-api` multipart (`metadata` part with `main_module: bannerhub-worker.js`, `compatibility_date 2025-01-01`, explicit KV binding `TOKEN_STORE` ns `e94aa6c2c5c8439a890940d3c00f890f`, `keep_bindings: ["secret_text"]` to retain `SUPABASE_URL`/`SUPABASE_SERVICE_KEY` without their values + the JS module). CF creds from `~/cf-creds.txt` (account `a849…`, scoped token). Pre-deploy: confirmed the live deployed script was byte-identical to the repo `bannerhub-worker.js` (downloaded via the multipart GET on `/workers/scripts/bannerhub-api` — note `/content` returns 10405 for token auth, the base endpoint works). Post-deploy: all 3 bindings intact, `startup_time_ms 0`.
- **Ordering to avoid split-brain:** worker deployed to 1.4.2 FIRST (firmware-detail ahead of config = harmless direction), THEN pushed Pages so `executeScript` caught up.

### Live verification — full lockstep, no split-brain
All surfaces serve `imagefs_142 / 1.4.2 / vc32`: worker inline `getImagefsDetail` (6.0), worker→Pages `executeScript` proxy (the Game Config route that failed before, both `/v6/` and 5.x), and the Pages statics (`getImagefsDetail`, `executeScript/{generic,qualcomm}_steam`). Pages deploy `27111348292`-era + worker modified `2026-06-08T01:56:55Z`.

**Deploy recipe (for next worker change) now documented here** — overrides the stale "see memory/…" pointer in `CLOUDFLARE_WORKER_REPORT.md`.

### ✅ DEVICE-CONFIRMED (2026-06-07)
Tested on the bannerhub-revanced v6 client (6.0.8 base): the previously-failing **"Download Game Config"** task now downloads cleanly with imagefs 1.4.2. 1.4.2 firmware is confirmed compatible with the 6.0.8 client — the original failure was purely the worker/Pages split-brain, not firmware incompatibility.

### ⛔ STANDING RULE — firmware/imagefs updates
Every firmware/imagefs version change MUST update the **7 lockstep sites AND redeploy the Cloudflare worker together — worker FIRST, then push Pages.** Never push the catalog alone (push-only = split-brain = "Download Game Config failed" on 6.0). Pre-check `base.tzst` vs upstream. Full step-by-step in the two entries above; CF deploy recipe in the "DONE CORRECTLY" entry.

## 2026-06-08 — Banner Turnip replace: 20260531 → v26.2.0-20260608-r5

Replaced the three Banner-branded Turnip drivers in place (ids **1344/1345/1346**) with the newer `v26.2.0-20260608-r5` release from `The412Banner/Banners-Turnip` (tag `v26.2.0-20260608-r5`). Mesa `main` git **127e5b5**, **Vulkan 1.4.353** (was 1.4.352 / git e22cdeb). `version_code` 1→2 on all three to force clients to re-download.

| id | name | file_md5 | size |
| :-- | :-- | :-- | :-- |
| 1344 | `Banners-Turnip-v26.2.0-20260608-r5` (A6xx/A7xx) | `05ac4dce84431411dc6f1e53a4755789` | 2002165 |
| 1345 | `…-A8xx` (Snapdragon 8 Elite A810/825/829/830) | `c3383f785744d37242326c79398d5695` | 2002659 |
| 1346 | `…-710-720-Test` (Adreno 710/720/722, experimental) | `585511b4d7a6603316a01ffda8a166f1` | 2002396 |

- **Packing** (matches existing Banner layout): each upstream zip → extract `libvulkan_freedreno.so` only (no meta.json) → `tar --format=ustar --owner=0 --group=0 ./libvulkan_freedreno.so | zstd -19`. Single member `./libvulkan_freedreno.so` root/root.
- Uploaded the three `.tzst` to the `Components` GitHub release (`gh release upload … --clobber`); `npm run build` regenerated payloads; `npm run validate` ✓.
- Reverted **15 time-only churn** files (`time` field bumps only): `executeScript/{generic,qualcomm}`, `getContainerDetail/2-11`, `getContainerList`, `getDefaultComponent`, `getImagefsDetail`. Kept `data/custom_components.json`, `components/{downloads,drivers_manifest}`, `simulator/v2/{getAllComponentList,getComponentList}`.
- This is a **component-only** change → **Pages-only push** (NOT a firmware/imagefs change, so no worker redeploy). Commit `98b3645`, pushed `master` + `main`. Pages deploy run `27143886807` ✅ success.
- **Live-verified** on `bannerhub-api.the412banner.workers.dev/simulator/v2/getAllComponentList` + raw `main`: all three new md5s present, old base md5 `09cd0726…` gone, new filenames serving.

## 2026-06-08 — Add FEXCore-2605-Nightly-e02953dc1 (id 1357)

New type-1 translation layer from a user-supplied `.wcp` (`FEX-2605-Nightly-e02953dc1.wcp`, FEX nightly `e02953dc1`, built 2026-06-04). Distinct from the existing `FEXCore-2605` (id 1314) — different build hash, so a new id rather than a replace.

- **id 1357**, `FEXCore-2605-Nightly-e02953dc1`, version `2605-Nightly-e02953dc1`, version_code 1, type 1.
- tzst md5 **`38986a5baa9eb2bb03795d4f01db61e4`**, size 1704963.
- Source `.wcp` was **XZ**-compressed (`profile.json` + `system32/{libarm64ecfex.dll,libwow64fex.dll}`). Converted with `scripts/wcp2tzst.sh --type fex` → flat `libarm64ecfex.dll` + `libwow64fex.dll` at root (drops profile.json + system32/ nesting), `check_component_layout.sh` → OK. md5-named tzst per FEXCore convention.
- Uploaded to `Components` release; `npm run build` (count 36→37, total 564→565) + `validate` ✓. Kept `data/custom_components.json`, `components/{box64_manifest,downloads,index}`, `simulator/v2/{getAllComponentList,getComponentList}`; reverted 15 time-only churn files.
- Component-only → **Pages-only push** (no worker redeploy). Commit `d17c127`, master + main pushed.

## 2026-06-09 — Add SMXZ Turnip v26.2.0 R6 (+OneUI) + Gen8 V32 (ids 1358-1360)

Three new type-2 Turnip GPU drivers from StevenMXZ/Adreno-Tools-Drivers releases `v26.2.0-R6` (2 assets) and `v32`. Natural successors to the existing R5 (1341/1342) and Gen8 V31 (1332).

- **id 1358** `SMXZ_Turnip_v26.2.0_R6`, version `Vulkan 1.4.353` — A6xx/A7xx (`Turnip_v26.2.0-R6.zip`, meta "A7xx main"). tzst md5 **`bb4e1159a2f9e3f248d4def2c4caa456`**, size 2003080.
- **id 1359** `SMXZ_Turnip_v26.2.0_R6_OneUI`, version `Vulkan 1.4.353` — A6xx/A7xx Samsung One UI (`Turnip_v26.2.0-R6_Oneui.zip`, meta "A7xx-oneui main"). tzst md5 **`f391aa2917898225c2e019ff15c1096c`**, size 2003084.
- **id 1360** `SMXZ_Turnip_Gen8_V32`, version `Vulkan 1.4.352` — A8xx a810/825/829/830/840 (`Turnip_Gen8_V32.zip`, whitebelyash mesa-unified turnip/gen8). tzst md5 **`bda10c08dfe5a92682360e37d87a6b63`**, size 1989571.
- Each adreno zip (`.so` + `meta.json`) repacked to flat `./libvulkan_freedreno.so` tar + zstd-19, md5-named, per Turnip convention; `check_component_layout.sh` → OK on all 3. All 3 `.so` verified arm64 aarch64 ELF (NDK r29, minApi 28).
- Uploaded to `Components` release; `npm run build` (index count 283→286, total 565→568) ✓. Kept `data/custom_components.json`, `components/{drivers_manifest,downloads,index}`, `simulator/v2/{getAllComponentList,getComponentList}`; reverted 15 time-only churn files (executeScript generic/qualcomm, getContainerList, getDefaultComponent, getImagefsDetail, getContainerDetail/2-11).
- Component-only → **Pages-only push** (no worker redeploy). Commit `21ab4a5`, master + main pushed lockstep. Pages deploy run `27215514263` ✓, live-verified all 3 ids on `the412banner.github.io/bannerhub-api/simulator/v2/getAllComponentList`.

## 2026-06-10 — INCIDENT: stale worker deploy split-brained imagefs (1.4.1 vs 1.4.2), fixed by redeploy

While adding the Steam-chat R2 image routes, I deployed `bannerhub-worker.js` from a LOCAL checkout that was 12 commits behind origin/master — it still carried imagefs **1.4.1** in the `is60` inline branch. The git push was rejected (remote ahead) only AFTER the deploy, so Cloudflare ran 1.4.1 while Pages `executeScript` served 1.4.2 → classic split-brain → 6.0 clients prompted to "download firmware/imagefs" on game launch (the "Download Game Config failed" family). Device-reported by user.

FIX: rebased onto origin/master (worker file → 1.4.2 + R2 routes), then **redeployed the worker from HEAD** via CF REST (same bindings: KV TOKEN_STORE + R2 CHAT_IMAGES + keep secrets). Verified ALL surfaces now 1.4.2 vc32: worker `/v6/getImagefsDetail` ✅, worker `/getImagefsDetail` (5.x) ✅, Pages `executeScript` (imagefs_142.zst) ✅, and R2 `/chat/upload-image` still returns a URL ✅. No code change needed — repo was always correct; only the deployed artifact was stale.

LESSON: ALWAYS `git fetch` + confirm local == origin/master BEFORE deploying the worker, and ALWAYS redeploy from the final pushed HEAD (re-deploy after any rebase). The existing "verify deployed==repo first" step exists precisely for this — don't skip it.

## 2026-06-12 — FIX: 4 game-config components mis-typed 6→5 ("download failed" on install)

User reported "id Software" (DOOM 2016 save/config overlay) always failing with "download failed" in-app. Diagnosis: asset, md5 (565796c1…), size (212967) and archive all healthy on the Components release + live API — the bug was the **component `type`**. Upstream GameHub serves it as **type 5** (Game Patches / per-game `drive_c` settings overlays, verified from user's upstream sp_winemu string: id 390, type 5); we had it as **type 6** (System Libraries = vcredist/dsound bucket), so the app routed it through the library installer, which fails on a drive_c-overlay layout.

- Cross-checked entire catalog vs `data/sp_winemu_all_components12_by_type.txt` groups → **4 mis-typed entries**, all fixed 6→5: **1100 ACM, 1102 DeadSpace(2023), 1105 WRC10, 1106 id Software**. (SteamAgent2 1295 / GOOD 1316 were already correct type 5.)
- `npm run build`: 4 entries moved libraries_manifest→games_manifest (index counts: Game Patches 65→69, System Libraries 117→113). Kept `data/custom_components.json`, `components/{downloads,games_manifest,index,libraries_manifest}`, `simulator/v2/{getAllComponentList,getComponentList}`; reverted 16 time-only churn files (executeScript ×2, getContainerList, getDefaultComponent, getImagefsDetail, getContainerDetail/2-11).
- Catalog-only → **Pages-only push** (no worker redeploy). Commit **`11156a9`** (rebased over `7bed7a4`), master + main lockstep. Pages run `27446784704` ✓, live-verified all 4 ids type 5 on worker `/simulator/v2/getAllComponentList`.
- NOTE: upstream also uses human `fileName` ("id Software.tzst") + empty displayName; left ours md5-named (other md5-named components install fine — type was the breakage). Awaiting device confirm on the install.

---

## In-game voice: hosted WebRTC room (`7165547`, deployed 2026-06-13)

The WebView-based voice in bannerhub-revanced chat v2 failed device testing twice: `getUserMedia` hung forever because the page was loaded via `loadDataWithBaseURL` → opaque origin → Chromium refuses the mic. Fix = serve the call page from this real origin + move signalling off Steam chat into a hosted room.

**New routes (all additive — 147 insertions, 0 deletions; imagefs/component/`is60`/reshape handlers untouched, verified by diff):**
- `GET /voice/room?room=&self=&peer=` — the WebRTC page (reads params from its own query; deterministic offerer = lexicographically-smaller `self`; buffers ICE until remote description set). Works standalone in two browsers.
- `POST /voice/signal {room,to,from,payload}` — drop one SDP/ICE blob in `to`'s mailbox.
- `GET /voice/poll?room=&self=` — read+delete `self`'s mailbox.
- `GET /voice/turn` — ICE servers (STUN + free public openrelay TURN for cross-NAT until Cloudflare Realtime TURN is enabled).

**Signalling backend = R2** (`CHAT_IMAGES` bucket, `voice/<room>/<recipient>/<ts>-<rand>.json`), chosen over KV because R2 is strongly consistent (KV's 60s negative-cache would stall the handshake) and over Supabase because it needs no new table / dashboard action.

**Deploy:** CF REST multipart PUT, metadata bindings = KV `TOKEN_STORE` + **R2 `CHAT_IMAGES`** + `keep_bindings:["secret_text"]` (the recipe's KV-only metadata would have DROPPED R2 — must declare both). Pre-deploy: confirmed live==repo-pre-voice (only multipart envelope differed); rebased onto origin/main first (was 2 commits behind = component type-fix commits, worker untouched). Post-deploy verified: success, 4/4 bindings, `/voice/*` all 200 + signal round-trip + drain, and **regression OK — imagefs 1.4.2/vc32 still served on 5.x and /v6, chat/rooms 200.**

NEXT: rewrite bannerhub-revanced `BhVoiceController` to just load `https://bannerhub-api.the412banner.workers.dev/voice/room?room=&self=&peer=` in the attached WebView (drop SIG_PREFIX/sendSignalTo/handleVoiceSignal) + overlay ring-poll, cut pre7, 2-device retest. Later: swap openrelay TURN → Cloudflare Realtime once dashboard-enabled.

## 2026-06-15 — Add WHITE Turnip A8XX V29 (base + sync) (ids 1361-1362)

Two new type-2 Turnip GPU drivers from **whitebelyash/AdrenoToolsDrivers** release `tu_v29` ("Turnip A8XX v29"), both assets. Whitebelyash's own builds (the same upstream gen8 branch that StevenMXZ repackaged as the existing Gen8 V32 at id 1360; this adds the author's direct release per user request).

- **id 1361** `WHITE_Turnip_A8XX_V29`, version `Vulkan 1.4.335` — A8xx 810/825/829/830/840 (+ A7xx/A6xx, reduced perf). Asset `a8xx-turnip-gen8-V29.zip` (no-sync). tzst md5 **`b82929f13b611364658318c8ee9e4fe8`**, size 2011269.
- **id 1362** `WHITE_Turnip_A8XX_V29_sync`, version `Vulkan 1.4.335` — same family, synchronization-enabled build. Asset `a8xx-turnip-gen8-sync-V29.zip`. tzst md5 **`4b349f9b1fd5b34b421edd09a6377ea6`**, size 2013995.
- Both `meta.json` identical (Mesa, driverVersion "Vulkan 1.4.335", minApi 28); only the `.so` differs (sync variant). Recommended mode sysmem (`TU_DEBUG=sysmem`); `TU_DEBUG=deck_emu` spoofs Steam Deck.
- Each adreno zip repacked to flat root-owned `./libvulkan_freedreno.so` tar + zstd-19, md5-named, per Turnip convention; `check_component_layout.sh` → OK on both. Hosted tzst md5 re-verified against filename after upload.
- Uploaded to `Components` release; `npm run build` (GPU Drivers count 286→288, total 568→570) ✓. Kept `data/custom_components.json`, `components/{drivers_manifest,downloads,index}`, `simulator/v2/{getAllComponentList,getComponentList}`; reverted 15 time-only churn files (executeScript generic/qualcomm, getContainerList, getDefaultComponent, getImagefsDetail, getContainerDetail/2-11).
- Component-only → **Pages-only push** (no worker redeploy). master + main lockstep.

## 2026-06-15 — Flip GPU driver picker to newest-at-TOP (type 2)

User asked to reverse the GPU driver list so the newest driver shows at the top of the in-app picker instead of the bottom.

- Root: ordering is config-driven in `src/registry/registry.ts`. `PICKER_NEWEST_LAST_TYPES` (was `{1,2,4}` = Box64/FEX, GPU drivers, VKD3D) makes those types sort by **id ascending** (newest last) in both the per-type manifests and the simulator list endpoints.
- Change: **removed type 2** from `PICKER_NEWEST_LAST_TYPES` (now `{1,4}`) and added **`PICKER_NEWEST_FIRST_TYPES = {2}`**. `sortByTypeAndIdDescending` now returns `b.id - a.id` (descending) for type 2; the per-type manifest already defaults to `sortByIdDescending` once 2 leaves the newest-last set. Net: GPU drivers sort **id descending (newest first)** in `components/drivers_manifest`, `simulator/v2/getAllComponentList`, and `simulator/v2/getComponentList`.
- Verified post-build: type-2 now `1362,1361,1360,…` at top → `…45,44,42` at bottom in all three surfaces. **Box64/FEX (1) and VKD3D (4) unchanged (still newest-last).** Only type 2 affected.
- `npm run build`; kept `src/registry/registry.ts`, `components/drivers_manifest`, `simulator/v2/{getAllComponentList,getComponentList}`; reverted 15 time-only churn files.
- Catalog/ordering-only → **Pages-only push** (no worker redeploy; worker proxies the list statics, reshapeFor60/remapSteamFor60 don't reorder type 2). master + main lockstep.

## 2026-06-16 — In-game voice: mesh group calls (roster + per-peer signalling)

Extended the WebRTC voice feature (BannerHub v6 in-game overlay) from 1:1 to **peer-to-peer mesh group calls**. Worker-only change, `main` `6d99a94`, deployed via CF REST.

- **`/voice/room` rewritten 1:1 → mesh**: a `Map<peerId→RTCPeerConnection>`. Discovers room members via the new `/voice/roster`, opens one pc per other member (offerer per pair = lexicographically-smaller id, so no glare), one `<audio>` element per peer. Fast-path `ensurePc(PEER)` keeps the initial 1:1 instant; ends when the last peer leaves. Reports the live roster to the app via `BhVoice.roster(csv)`.
- **New `/voice/roster`**: `POST {room,self}` heartbeats presence (re-stamps an R2 object's upload time); `GET ?room=` lists members seen in the last 15s. Each page heartbeats ~5s; stale entries age out.
- **`/voice/signal`+`/voice/poll` now carry `from`** (stored as `{from,payload}`) so the mesh page routes each signal to the right connection. Backward-compatible: the native lobby-ring poll still reads `.payload`.
- Reuses existing R2 signalling + openrelay TURN. Practical cap ~4–5 (mesh = each client uploads mic once per peer); SFU (Cloudflare Realtime) is the future path for larger rooms.
- **Safety**: voice-only diff (nothing outside `/voice/*`); deployed with KV `TOKEN_STORE` + R2 `CHAT_IMAGES` + `keep_bindings:["secret_text"]` (all 4 bindings verified post-deploy). No Pages/catalog change → no split-brain. Post-deploy live-verified UNAFFECTED: firmware/imagefs **1.4.2/vc32** (6.0 inline + 5.x proxy), `executeScript` 200 (v6+5x), `getAllComponentList` 568 entries incl. id 1361, `getComponentList` 200.
- Client side = bannerhub-revanced `feature/steam-chat-v2` pre12 (Add button + live participant roster).

## 2026-06-16 — Voice mesh: hello-bootstrap (fix group join) + /voice/log diagnostics

Field report: a 4th member ("Glitch") got the incoming box, answered, but stuck on "Connecting…" joining a 3-person party — yet Glitch↔Stevolit **1:1 worked**, ruling out NAT/TURN and pointing at group roster-discovery. Worker-only change, `main` `833f71e`, deployed via CF REST.

- **`hello` bootstrap (fixes one-sided discovery):** the mesh offerer per pair is the lower SteamID. If member M (M < joiner) hadn't yet discovered the joiner via its roster poll (R2 list lag with 3+ members), nobody offered → joiner wedged. Now `ensurePc` sends a tiny `{t:"hello"}`; since `handleFrom` already `ensurePc`s on any inbound message, a single discovery by *either* side (roster OR fast-path) creates both peer connections and the lower id offers. `ensurePc` dedups so hello terminates after one round-trip (no loop).
- **`/voice/log` (multi-party diagnostics):** `POST {room,self,msg}` appends a tiny timestamped line to R2 `vlog/`; `GET ?room=` returns the merged recent timeline (last ~250) across **all** participants, so a failed join is debuggable server-side without each device's logcat. The page `dlog()`s: init, `roster [...]` on change, `ensurePc <id> offerer=`, `->offer/<-offer/->answer/<-answer` (+signalingState), per-peer `ice[id]`/`pc[id]` state, `drop`. Roster poll cadence 3s→2.5s.
- **Safety:** voice-only diff; deployed with KV `TOKEN_STORE` + R2 `CHAT_IMAGES` + `keep_bindings:["secret_text"]` (4/4 verified). No Pages change → no split-brain. Post-deploy live-verified UNAFFECTED: firmware 1.4.2/vc32 (6.0 inline + 5.x), `getAllComponentList` (incl. id 1361), `executeScript` 200 (v6+5x).
- To read a failed session: `curl 'https://bannerhub-api.the412banner.workers.dev/voice/log?room=<roomId>'`. Client side = bannerhub-revanced pre14 (back-to-pill + pill 🎧 call indicator).

## 2026-06-16 — Voice: Cloudflare Realtime TURN replaces dead openrelay (`5c2d61e`)

`/voice/log` proved the You↔Glitch failure: signalling perfect (offer/answer exchanged, both `ice checking`) but ICE never reached `connected` → `disconnected`/`failed` after ~15s = NAT traversal with no working relay. The free **openrelay** TURN we served used static creds metered has deprecated (and was unreachable), so any strict-NAT pair failed (Glitch↔Stevolit worked only because that pair went direct/STUN).

Fix: `/voice/turn` rewritten to mint **short-lived Cloudflare Realtime TURN credentials per request** (`POST rtc.live.cloudflare.com/v1/turn/keys/{TURN_KEY_ID}/credentials/generate`, ttl 86400) using new worker secrets **`TURN_KEY_ID` + `TURN_API_TOKEN`** (set via CF REST `/secrets`; preserved by `keep_bindings:["secret_text"]`). Returns STUN + Cloudflare TURN UDP/TCP/TLS; STUN-only fallback if unconfigured. Worker-only (no APK) — pages fetch `/voice/turn` at init so existing clients pick it up next call.

Verified live: `/voice/turn` returns `turnv2.realtime.cloudflare.com` + `turn.cloudflare.com` with username/credential; bindings now KV+R2+4 secrets (incl TURN_*); firmware 1.4.2/vc32 + components (id 1361) + executeScript 200 UNAFFECTED. ⚠️ Cloudflare Realtime/Calls was enabled in the dashboard + a TURN key created by the user; the API token lives only in the worker secret (not in git). NEXT: user+Glitch retry → re-pull `/voice/log` to confirm ICE reaches `connected` (expect `relay` candidates).

## 2026-06-16 — Proton 11 container v1.0.4 → v1.0.5 (build 6.16)

Upstream `sp_winemu_unified_resources.xml` bumped container id=11 `proton11.0-arm64x` to **v1.0.5/vc6** (build `-6.16`). Mirrored both payloads from `uxdl.mac520.com` to our `Components` release (md5+size verified end-to-end):
- main `wine_proton11.0-arm64x-6.16.tar.zst` md5 `5ea665ac850fc38153adf1349c0c2b67` (252,255,525 B)
- sub `d2e7dd0f3bd35199e88f0650bbb85865.tzst` md5 `d2e7dd0f3bd35199e88f0650bbb85865` (32,368,353 B)

`data/containers.json` id=11 → v1.0.5/vc6, new md5/size/url; sub_data named by sub's own md5 (our convention). Rebuilt; reverted 14 time-only-churn files (kept containers.json + getContainerDetail/11 + getContainerList). Old `wine_proton11.0-arm64x.tar.zst` asset deleted. Commit on master + cherry-picked to main; Pages deploy verified live (`…/simulator/v2/getContainerDetail/11` = 1.0.5/vc6).

**GOTCHA (recurring):** plain `git fetch origin` does NOT update `origin/main` on this repo (custom fetch refspec) — it reported stale `4619626` while server `main` was at `671bf23`. Use `git fetch origin 'refs/heads/main:refs/remotes/origin/main' --force` (or `git ls-remote origin refs/heads/main`) to get the true tip, then cherry-pick onto it and push. `main` also gets raced by hourly badge auto-commits.

## 2026-06-16 — Full component sync to upstream unified XML (parity) + rollback point

Audited entire served catalog against `sp_winemu_unified_resources.xml` (upstream 357 components / 10 containers / 1 imagefs; we serve 568+). Found and fixed all gaps → **FULL PARITY (0 missing / 0 newer / 0 md5-drift)** verified against live catalog.

**Rollback point FIRST (user hard-asked):** git tag `rollback-pre-upstream-sync-20260616` (catalog source) + same-named **prerelease** holding the 17 fixed-name `.yml` assets that get clobbered (md5-verified backups) + `CATALOG_SNAPSHOT.json` (manifest of all 570 comp + 10 cont). Restore = re-upload `.yml` w/ `--clobber` + `git checkout <tag> -- data/` + rebuild/push.

**Synced (user: match upstream "even the false positives"; ID decision = KEEP OUR IDS):**
- **6 missing → ADDED** at our ids **1363–1368**: `turnip_v26.2.0_b2/b3/b4/b5` (type2), `GSE` (type5), `xaudio2.7` (type6, fixed-name `xaudio2.7.yml`) — `data/custom_components.json`.
- **17 stale deps → REFRESHED** version/md5 in `data/sp_winemu_all_components12.xml` (NOT custom_components): vcredist2005/2008/2010/2012/2015(→v1.0.3/vc946)/2022, mono, mono-10.1.0/10.3.0/10.4.1, physx, gecko, oalinst, cjkfonts, K-Lite(→v1.0.6/vc1143), XLiveRedist, VulkanRT. These are fixed-name `.yml` manifests → re-uploaded upstream bytes w/ `--clobber` (destructive; that's why rollback backs them up). Upstream serves them content-addressed `<md5>.yml`; we keep fixed names.
- **vkd3d-proton-3.0.1 (id 1298) → RE-POINTED** md5 `83de62e6`→`26b2cbf4` (upstream rebuilt same version in place); md5-named .tzst, additive.
- **6 "false-positive" turnips → label bump only** (R8_b2/b3/b4/b5, 26.1.0_b5/b8): our served bytes already == upstream latest md5; just bumped version/version_code to upstream's. No upload.

24 files downloaded from upstream, all md5+size verified pre-upload; all live assets re-verified post-upload. `npm run build`; kept custom_components.json + sp_winemu_all_components12.xml + components/* manifests + getAllComponentList/getComponentList; reverted time-only churn. Component-only → Pages-only push (no worker). main `6fc4485` (ff), master `00b2cdf` (cherry-pick); Pages deploy verified, final live audit = FULL PARITY.

**Still NOT 1:1 by design:** (1) our ids differ (new entries 1363–1368 not upstream 438–443; ~40 mirrored comps in our 1100s/1400s vs upstream 391–437); (2) we serve a superset (568 vs 357 — extra custom drivers + extra wine containers at ids 6/7 which upstream uses for dxvk-1.10.3/vkd3d-2.12 components, harmless: endpoint-scoped namespaces); (3) fixed-name vs md5-named download URLs (bytes identical). `upstream_overrides.json` only carries blurbs, not version/md5.

## 2026-06-16 — Worker fix: paginate + KV-cache Steam library augmentation (huge-library crash)

**Symptom (user report, Odin 3, 14k-game Steam library on v6 6.08):** library no longer finishes caching before force-closing; pre-6.08 it worked. Diagnosed as OUR worker's Steam Library Augmentation, not the device/app alone.

**Root cause:** `augmentSteamLibrary` injected the user's ENTIRE owned-games list into page 1's library-sync response and overrode `total` to the full count (~14000). The app then tried to cache the whole library + ~4 cover URLs/card (~56k images) in one shot → OOM/force-close mid-cache. Plus the multi-MB steamcommunity XML was re-fetched + regex-parsed on every page/refresh with no cache → risk of tripping the Worker CPU limit (an uncatchable kill = hard sync failure).

**Fix (`bannerhub-worker.js`, commit main `343c46b` / master `f6015d9`):**
- `augmentSteamLibrary(body, env, page, pageSize)` now builds the canonical full list once (GameHub known cards + missing Steam cards, stable appid order), caches it in KV `steam_fulllib_<steamId>` (15min TTL), and returns ONLY the requested page's slice. `total` = full length so the app paginates incrementally.
- `fetchSteamOwnedGames(steamId, env)` caches the parsed owned list in KV `steam_owned_<steamId>` (1h) — one fetch+parse/hour instead of per-page/per-refresh.
- Trigger augmentation on EVERY page of the sweep (`page_size===1000`), not just page 1.
- Unit-tested (`/tmp/test_aug.mjs`): 14k mock lib → 1000 cards/page, total=14000, **1** steam fetch across 14 pages; 200-game lib unchanged (all on page 1, total=265). No regression for small libraries.

**Deployed to Cloudflare** (manual REST PUT, from pushed main HEAD). ⚠️ Worker now has **6 bindings** (KV TOKEN_STORE + R2 CHAT_IMAGES + 4 secrets SUPABASE_URL/SUPABASE_SERVICE_KEY/TURN_API_TOKEN/TURN_KEY_ID) — declared KV+R2 explicitly + `keep_bindings:["secret_text"]` for all secrets; verified all 6 present post-deploy and `/voice/*` still 200. **Live instantly for existing 6.08 clients (no app update needed)** on next library refresh, provided Steam login succeeds.

**NOT addressed here (separate issues in the same report):** "steam login failed" on refresh (Steam client session/token expiry — augmentation no-ops without a valid `steam_user_steamid`) and "6.08 overseas check error" (update/region version-check endpoint). Missing games like Dead As Disco / Fatal Fury show in GameNative (broad steamdb catalog) but not ours because augmentation only injects OWNED games from the public community profile.

## 2026-07-03 — Add FEXCore 2607 stables (non-PPA + PPA) as components 1374/1375

Added the two FEX-2607 stable builds (cut from the exact `FEX-2607` tag, commit `1cc4b93e`)
as new type-1 components in `data/custom_components.json`:

- **id 1374 `FEXCore-2607`** — non-PPA. `3249eae590696faba9e6be0ec367def3.tzst` (1,705,560 B).
- **id 1375 `FEXCore-2607-PPA`** — PPA-flavor (mirrors official FEX-Emu Launchpad packaging).
  `85eb267db66ba7dc246c78e44e692090.tzst` (2,353,762 B).

Both converted from Winlator `.wcp` via `scripts/wcp2tzst.sh --type fex` (strips profile.json +
system32/ nesting → bare `libarm64ecfex.dll` + `libwow64fex.dll`); `check_component_layout.sh`
= OK on both. `.tzst` uploaded to the `Components` release; `npm run build` regenerated
endpoints; reverted time-only churn (kept custom_components.json + box64_manifest + downloads +
index + getAllComponentList + getComponentList). Component-only → Pages-only (no Worker deploy).

## 2026-07-29 — Host the GameHub 6.1.0 PC-engine plugin (v6-signed + genuine) for BannerHub v6

GameHub 6.1.0+ extracted the whole PC emulation runtime out of the APK into a downloadable,
hash-verified plugin (`com.xiaoji.egggame.plugin.pcengine`, loaded via DexClassLoader into a
`:pcengine` process). To keep BannerHub v6 pulling everything from us and cut the last tie to
XiaoJi servers, the plugin is now hosted here.

### New release `pcengine-plugin-610` (prerelease, assets uploaded, state=uploaded)

| Asset | Purpose | size | sha256 | signing cert |
|---|---|---|---|---|
| `pcengine-100-1-bannerhub-v6.apk` | **SERVE THIS.** Genuine plugin re-signed with the BannerHub v6 keystore (`keystore/bannerhub.keystore`, cert `10895a31…894ce0ba`) so its cert equals the re-signed v6 host → loads natively (the 3 pcengine sig-bypass patches stay as a redundant seatbelt). | 22765391 | `ad27bbc22cc8ac241b712a68e30dee11fa87e5911e2b34b34b731364570049c6` | `10895a31…894ce0ba` |
| `pcengine-100-1-genuine.apk` | Provenance / re-sign source — unmodified XiaoJi original. | 22761293 | `2457a32b7eed3cd36d28ce29294848eef7f1e27d767200f81e050d2b9f5670bc` | `f6dc8925…c9775` |

Re-signed APK is byte-identical to genuine except the signing block (same 2 dex + same native
libs libwinemu/libxserver/libvfs/libgpuinfo). Signed locally with
`java -jar android-sdk/build-tools/35.0.0/lib/apksigner.jar sign --ks keystore/bannerhub.keystore
--ks-pass pass:bannerhub --ks-key-alias bannerhub --v1/-v2/-v3 true --v4 false` (alignment
preserved, no zipalign). Plugin declares versionName `100-1`, versionCode `100`, ABI `arm64-v8a`,
SCHEMA_VERSION 1.

Download URL (the manifest `downloadUrl` to use when wiring):
`https://github.com/The412Banner/bannerhub-api/releases/download/pcengine-plugin-610/pcengine-100-1-bannerhub-v6.apk`

### Model: sign once → serve forever

We own the plugin manifest, so upstream can never push an update to our users. Re-sign only if we
ever choose to adopt a new upstream plugin (rare, on our schedule).

### STILL TODO (not wired — this session only staged the artifact)

Nothing points the app here yet. Needs a **v6-gated `PcEnginePluginVersion` manifest** served by the
Worker (JSON: versionName/versionCode/abi/channel/downloadUrl/forceUpdate/min-maxHostVersionCode/
md5/sha256/schemaVersion/sizeBytes/rolloutPercent), reached via the `/v6/` prefix or a
`customVersionUrl` override patch in the v6 build. Pin `100-1`, `forceUpdate=false`, wide host-version
window, `sha256=ad27bbc2…`. No Worker/Pages change in this entry — release asset only.

## 2026-07-29 — Rehost 7 upstream game-patch `.yml` components off XiaoJi's CDN (ids 1390-1396)

Found by a full upstream-vs-ours catalog audit against a fresh device
`sp_winemu_all_components12.xml` dump (377 upstream components vs our 307 XML + 290 custom):
17 missing, 11 out of date, 1 payload swapped in place, 21 metadata drifts.

First slice shipped here: the 7 per-game patch `.yml` install scripts upstream added that we served
nowhere. Each yml is a 3-line `install_exe` recipe that pulls a small silent-installer `.exe` from
`uxdl.mac520.com/ux-landscape/simulator_other/`.

**Both halves are now on our `Components` release — yml AND the exe it fetches.** Leaving the exe on
XiaoJi's CDN would have kept a live dependency on their infra (breaks the moment they rotate the
path) and beaconed a user IP per install.

| id | name | ver/vc | yml md5 (ours) | yml size | exe | patches |
|---|---|---|---|---|---|---|
| 1390 | witcher32   | 1.0.3/4 | `60dcda1b5c13bb635c4c435f4d67bc68` | 387 | 102,912 | The Witcher 3 DX11 fallback |
| 1391 | dmc52       | 1.0.2/3 | `e6e26d8b9fd2afc8225ea14565cb3a65` | 364 | 102,912 | Devil May Cry 5 DX11 |
| 1392 | bannerlord2 | 1.0.2/3 | `15f00ab7bbb362a5522f9fed788f0818` | 398 | 102,912 | Mount & Blade II Watchdog |
| 1393 | sf62        | 1.0.2/3 | `73529fc5bca9da4ec968a998d02ae961` | 361 | 107,520 | Street Fighter 6 config.ini |
| 1394 | tloul       | 1.0.4/5 | `392e52e4db8a762feb7d84d72cdad715` | 363 | 24,064 | The Last of Us Part I |
| 1395 | tloull1     | 1.0.5/6 | `aa3f32b1fd43443e698e1b96ba563492` | 387 | 100,352 | The Last of Us Part II (multi-version) |
| 1396 | wuchang     | 1.0.2/3 | `b7f157787aa5ae345edb36ddd72ad8e6` | 376 | 110,592 | WUCHANG resolution save |

Exe bytes are byte-identical to upstream's (md5-verified against each yml's own `file_checksum`), so
only the `url:` line inside each yml changed — the client's post-download integrity check on the exe
still passes untouched.

🔑 **Rewriting the url changed each yml's own md5**, so the catalog entries carry OUR md5 + size, not
upstream's (e.g. witcher32 `60dcda1b…`/387, not `0fd1fbb6…`/366). Serving upstream's md5 against our
rewritten yml would fail the client integrity check on the yml itself.

`type: 6` (System Libraries) and `version`/`version_code` copied from upstream for fidelity — upstream
marks all 7 `type=6, isDep=true, status=0, fileType=0`. Same shape as the existing `xaudio2.7`
yml-based type-6 entry (id 1368).

Catalog-only change ⇒ **Pages-only, NO Worker deploy** (no yml override map, no `UPSTREAM_STATUS1`
entry, and the `/v6/` merge lets our entry win on name collision). Generated files kept to
`components/{downloads,index,libraries_manifest}` + `simulator/v2/{getAllComponentList,getComponentList}`;
the ~14 time-only churn files were reverted. Served catalog: 597 → 604 entries.

### Not done yet (rest of the audit backlog)

10 genuinely missing binaries (7 Turnips, `dxvk-v3.0-1-async`, `vkd3d-3.0.1-arm64ec`,
`vkd3d-3.0.1-Gamesir`) — several are upstream repacks of drivers we already serve under our own
names, so each needs a call, not a bulk import. 11 outdated (7 are metadata-only versionCode bumps
with identical md5; real payload updates are `xact_x64`, `K-Lite`, `dxvk-3.0`). `id Software` swapped
payload in place upstream (41 MB → 213 KB) — inspect before adopting. 21 metadata drifts, mostly
`status`/`fileType` flips and `depInfo` changes on dependency components.

## 2026-07-29 — Audit follow-up: the 11 "out of date" rows (8 bumped, 3 rejected with cause)

Second slice of the upstream audit. Versions cross-checked against BOTH upstream dumps — the legacy
`sp_winemu_all_components12.xml` and the current v6 `sp_winemu_unified_resources.xml` (454,434 b,
783 `uxdl.mac520.com` URLs / 0 github = genuinely upstream). Both agree on every version/versionCode
below, and all 11 components exist in the v6 catalog, so every row here is v6-relevant.

### Bumped — 7 DXVK entries, metadata only (md5 IDENTICAL, no asset work)

| id | name | was | now |
|---|---|---|---|
| 224 | dxvk-v2.5.2-1-async | 1.1.0/vc1952 | 1.1.1/vc1953 |
| 225 | dxvk-v2.6-1-async | 1.1.0/vc1976 | 1.1.1/vc1977 |
| 259 | dxvk-v2.4.1-async | 1.1.0/vc1073 | 1.1.1/vc1074 |
| 280 | dxvk-v2.6.2-1-async | 1.1.0/vc1904 | 1.1.1/vc1905 |
| 328 | dxvk-v1.11.0-async | 1.0.0/vc1 | 1.0.1/vc2 |
| 329 | dxvk-v1.11.1-mali-fix | 1.0.0/vc1 | 1.0.1/vc2 |
| 333 | dxvk-v2.7.1-1-async | 1.0.0/vc1 | 1.0.1/vc2 |

🔑 **Worth doing precisely because we were serving a LOWER version_code than upstream.** A user who
ran vanilla GameHub before switching has upstream's vc on disk; our lower number reads as a
*downgrade*, which is the same gate that caused the proton10 `null wine` install failure (see the
container-serving notes). Cost: clients holding one of these will see an update and re-download a
byte-identical payload once (~7-10 MB each).

Edited surgically in `data/sp_winemu_all_components12.xml` — each entry's `entry.version`,
`entry.version_code` and the wrapper `version`, anchored per block with a count assertion. 8 lines
changed, 8 lines added; no reformat. All 7 `download_url`s HEAD-checked 200 with exact
`Content-Length` == catalog `file_size` (the build's "missing files" warnings for
`dxvk-v1.11.0-async` / `-mali-fix` / `-v2.7.1-1-async` are the known `file_name`-vs-md5-named-asset
false positive — the URLs the client actually uses are fine).

### Bumped — K-Lite 1.0.6/vc1143 → 1.0.8/vc1145 (real payload update, id 253)

Upstream moved the codec pack from build 1960 to 1982. **Installer rehosted**:
`K-Lite_1982.exe` (40,782,662 b, md5 `DD0E786C…`, matches the yml's own `file_checksum`) now on our
`Components` release, yml `url:` repointed at us → our own yml md5
`0d1145c0aa9a45de3e7688dc57fb01a7` (408 b), uploaded md5-named (no clobber of the old
`K-Lite.yml`, which stays immutable and unreferenced).

⚠️ **This one needed a Worker deploy, not just Pages.** `UPSTREAM_YML_OVERRIDES` in
`bannerhub-worker.js` hardcodes K-Lite at 1.0.6/vc1143 and **wins on `/v6/`** — a catalog-only bump
would have left every 6.0 client pinned at 1.0.6 while 5.x moved to 1.0.8. Map row updated in
lockstep with the XML entry.

### Rejected — 3 rows that are NOT updates

- **`xact_x64` (id 174) — upstream 1.0.1/vc132 NOT adopted.** Diffed both ymls: the *only* change is
  the payload URL, repointed from Microsoft's official CDN (`download.microsoft.com/.../
  directx_Jun2010_redist.exe`, which is what OURS already serves) to `uxdl.mac520.com`. Adopting it
  would *add* a XiaoJi dependency we don't currently have — backwards. And bumping the vc with no
  content change would force every user with it installed to re-run a ~95 MB DirectX redist
  download for nothing. **Deliberate permanent drift** — expect the audit to keep flagging it.
- **`dxvk-3.0` (id 448 upstream) — not ours to update.** Upstream's `dxvk-3.0` v1.0.0 md5
  `575998bd…` (17,616,227 b) is their own packaging of DXVK 3.0; our `DXVK-3.0` (custom id 1370,
  md5 `92ca7cd6…`, 17,564,124 b) is our own build of the same upstream release. The audit paired
  them by lowercased name. Different artifacts, ours stays.
- **`wuchang` (id 460) — false positive, already resolved.** The audit matched upstream's
  `wuchang.yml` (type 6) to our `WUCHANG.tzst` (type 5) by lowercased name. Both legitimately
  exist: upstream's `WUCHANG` type-5 entry is byte-identical to ours (1.0.0/vc1, md5 `f355b90b…`),
  and the type-6 yml shipped earlier today as custom id 1396.

### ⚠️ Discovered while deploying the K-Lite half: production was running `master`'s worker, not `main`'s

Pre-deploy parity check (GET the live script, diff against git) caught it: the deployed worker was
**byte-identical to `origin/master:bannerhub-worker.js` (89,069 b)** and 5 KB LARGER than
`main`'s (84,128 b). The extra code is commit **`a39675c` "feat(voice): nickname registry + roster
nicknames for 3.7.5 in-game voice"** — the `/voice/nick/{check,claim,release}` endpoints plus
nickname-labelled roster entries, which exist **only on `master`** and nowhere in `main`'s history.

**Deploying `main`'s worker as-is would have silently deleted live in-game-voice nickname
endpoints.** Exactly the trap the "verify deployed==repo FIRST" step exists for.

Resolved by adopting the deployed bytes as `main`'s worker baseline and re-applying the K-Lite map
edit on top, so **git `main` now matches production exactly**. Verified the divergence was ONLY that
feature (`a39675c` touched no other file, and the rest of the two workers are identical), so nothing
from `main` is lost. Note this is worker *code*, not catalog data — it does not reintroduce master's
conflicting component ids, and the "bannerhub-api = `main` only" rule for catalog work stands.

## 2026-07-29 — Audit follow-up: the 21 "metadata drifts" are COSMETIC — none of those fields are served

Third slice of the upstream audit, and the useful result is a negative one. The 21 rows split into
`status` (8), `fileType` (3) and `depInfo` (13) differences — and **our build pipeline emits none of
those three fields.**

**Proof, not inference.** A generated 5.x catalog entry carries exactly 12 fields:
`display_name, download_url, file_md5, file_name, file_size, id, is_ui, logo, name, type, version,
version_code` — uniformly across all 604 entries. No `status`, no `fileType`, no `depInfo`. And after
applying all 11 status/fileType edits below, `simulator/v2/{getAllComponentList,getComponentList}`
differed **only in the regenerated `time` field** — byte-identical output otherwise, so those two
files were reverted and are not in this commit.

On `/v6/` the same fields are synthesized by the Worker regardless of the catalog:
`bannerhub-worker.js:1127` does `e.status = UPSTREAM_STATUS1.has(e.name) ? 1 : 0` (overwrites status
for EVERY component) and `reshapeFor60` forces `fileType = 4` unconditionally.

### Applied anyway — 11 source-XML alignments (inert on the wire, kills recurring audit noise)

`data/sp_winemu_all_components12.xml` only, matched to upstream's 5.x dump:
`status 1→0` on **Box64-0.37-b1, Fex_20250910, turnip_v25.0.0_R1, Rock_Settings, Cyberpunk2077,
sifu_Settings, VulkanRT**; `status 0→1` on **Fex-20260103, gecko, mono-10.4.1**; `fileType 4→0` on
Box64-0.37-b1 + Fex_20250910 and `0→4` on turnip_v26.0.0_R1. 11 lines changed, 11 added.

### Rejected — all 13 `depInfo` rows (adopting them would be a regression, twice over)

`depInfo` is a component's embedded install recipe (obfuscated keys a–g = name/description/provider/
license/license_url/dependencies/steps). What "drifted":
- **`gecko`**: recipes are identical *apart from the payload host* — ours points at
  `dl.winehq.org` (the original vendor), upstream's at `uxdl.mac520.com`. Same shape as the
  `xact_x64` rejection: adopting would swap WineHQ for XiaoJi.
- **`mono`, `mono-10.3.0`, `mono-10.4.1`, `physx`, `vcredist2010/2012/2019/2022`, `dotnet48`,
  `dotnet452`, `d3dcompiler_47`, `VulkanRT`**: upstream's `depInfo` is **`null`** where ours is a
  fully populated recipe pointing at our own rehosted MSIs. Adopting = deleting our recipes.
- On the v6 dump `depInfo` is `null` for all 13 — v6 doesn't carry recipes in that cache at all.
- And it is not served either way. **Permanent intentional divergence; the audit should stop
  flagging depInfo host-only/null-upstream differences.**

### ⏭️ The field that DOES matter is in the Worker, and it is stale

`UPSTREAM_STATUS1` (11 names: base, steam_client_0403, vkd3d-2.12, dxvk-2.3.1-async, vcredist2019,
SteamAgent2, Fex_20260509, Turnip_v26.2.0_R3, turnip_v26.1.0_R4, mono, mono-10.4.1) is what actually
decides which component 6.0 marks "active/recommended" — the flag the install task uses to seed
defaults for new containers. Upstream's current v6 set is 7 names: base, dxvk-2.3.1-async,
Fex_20260509, turnip_v26.1.0_R4, **Turnip_v26.3.0-R1**, **vkd3d-3.0.1-Gamesir**,
**vkd3d-proton-3.0.1** — i.e. upstream has since dropped `vkd3d-2.12` and `Turnip_v26.2.0_R3` and
added three we don't currently mark. ⚠️ **Two of upstream's picks (`Turnip_v26.3.0-R1`,
`vkd3d-3.0.1-Gamesir`) are names we do not serve at all** (both are in the audit's missing list), so
this cannot be copied verbatim — it needs a decision about substituting our nearest equivalents
(e.g. our `SMXZ Turnip v26.3.0-R1`). NOT changed here: it alters the default component every new
container gets.

## 2026-07-29 — Mirror upstream's 2 missing recommended components (ids 1397/1398) + refresh the v6 "recommended" set

Follow-on from the metadata-drift finding: the field that actually decides what a new container
defaults to on 6.0 is the Worker's `UPSTREAM_STATUS1`, and ours was months behind upstream's rotation.
Upstream's current picks included two components we did not serve at all, so those were mirrored in
first (user's call: rehost rather than substitute our nearest equivalents).

### Mirrored from upstream, byte-for-byte

| id | name | type | ver/vc | md5 | size | layout check |
|---|---|---|---|---|---|---|
| 1397 | `Turnip_v26.3.0-R1` | 2 (GPU driver) | 1.0.0/vc1 | `9f09fd304ad7c514af5e81818ff1d69a` | 2,499,929 | OK — bare `libvulkan_freedreno.so` |
| 1398 | `vkd3d-3.0.1-Gamesir` | 4 (VKD3D) | 1.0.1/vc2 | `d3d3b4b51d56dbfe61864221865de168` | 4,274,656 | OK — `system32/` + `syswow64/` d3d12 |

md5 AND size verified against upstream's catalog entry before upload; `check_component_layout.sh`
printed OK for both. Kept upstream's exact names so the status set can reference them and the audit
stops flagging them as missing. Assets uploaded md5-named. Served catalog 604 → 606.

Note `Turnip_v26.3.0-R1-Oneui` (md5 `9f0fac7b…`, 2,500,073 b) is the sibling of 1397 and is still in
the missing list — not mirrored here because upstream does not mark it recommended. Also note we
already serve our own `SMXZ Turnip v26.3.0-R1` (ids 1380-1383), built from SMXZ's release rather than
upstream's packaging — both now coexist, deliberately.

### `UPSTREAM_STATUS1` refreshed (worker deploy)

Upstream's current set is exactly: `base, dxvk-2.3.1-async, Fex_20260509, turnip_v26.1.0_R4,
Turnip_v26.3.0-R1, vkd3d-3.0.1-Gamesir, vkd3d-proton-3.0.1`. Adopted in full — which **drops
`vkd3d-2.12` and `Turnip_v26.2.0_R3`** (upstream rotated them off) and **adds the three newer
builds**.

⚠️ **Deliberate deviation from a verbatim mirror:** kept `steam_client_0403`, `vcredist2019`,
`SteamAgent2` (added by the 2026-05-12 device-proven "task install components failed" / Brawlhalla
fix) and `mono`, `mono-10.4.1` (Round 7 field audit). Upstream no longer marks these because its own
rotation moved on, but dropping them risks regressing those fixes. So the set is **upstream's picks
UNION BannerHub's own** — 12 names.

Dropping `vkd3d-2.12` is safe despite `getDefaultComponent` still naming it the default VKD3D: that
bundle's default DXVK (`dxvk-1.10.3-async`) has always been status=0 and installs fine, so the
recommended flag and the default bundle are independent.

⏸️ **NOT DEVICE-TESTED.** `Turnip_v26.3.0-R1` is now the recommended GPU driver for new 6.0
containers and has never run on this hardware. Revert is a one-line worker change (drop it from the
set + redeploy). Test a new container before trusting it.

## 2026-07-29 — Final audit slice: the 8 remaining missing binaries mirrored (ids 1399-1406)

Closes the audit's "missing" bucket. All 8 pulled from upstream's CDN, **md5 AND size verified against
upstream's catalog entry before upload**, `check_component_layout.sh` OK on every one, uploaded
md5-named, kept under upstream's exact names so the audit stops flagging them. Served catalog
606 → 614.

| id | name | type | upstream asset name (what it actually is) | md5 | size |
|---|---|---|---|---|---|
| 1399 | `Turnip-v2.6` | 2 | `Turnip-v2.6.tzst` — Vauzi v2.6 lineage | `d7719614…` | 3,229,054 |
| 1400 | `turnip_v26.2.0_b6` | 2 | `WN-Turnip-1.02-p.tzst` — WinNative 1.02 p | `7909d78d…` | 2,481,717 |
| 1401 | `turnip_v26.2.0_b7` | 2 | `WN-Turnip-1.04-p_Axxx.tzst` — WinNative 1.04 p Axxx | `864b2ed4…` | 2,501,333 |
| 1402 | `turnip_v26.2.0_b8` | 2 | `Turnip_Gen8_V33.tzst` — SMXZ Gen8 V33 | `66d9124a…` | 2,483,130 |
| 1403 | `turnip_v26.2.0_b9` | 2 | `Turnip-26.2.0-gamesir.tzst` — GameSir variant | `948c4851…` | 2,060,336 |
| 1404 | `Turnip_v26.3.0-R1-Oneui` | 2 | One UI variant, sibling of id 1397 | `9f0fac7b…` | 2,500,073 |
| 1405 | `dxvk-v3.0-1-async` | 3 | DXVK 3.0-1 async, D3D8/9/10/11 | `806363a7…` | 17,700,942 |
| 1406 | `vkd3d-3.0.1-arm64ec` | 4 | VKD3D-Proton 3.0.1 ARM64EC | `96bc2806…` | 3,993,549 |

🔑 **Upstream's `fileName` field is what identifies these** — the `turnip_v26.2.0_bN` names are opaque,
but the asset names reveal each is upstream's own packaging of a driver family we already serve under a
more descriptive name (`MTR_WN_Turnip_v1.02_Axxx_p` id 1354, `SMXZ_Turnip_Gen8_V32` id 1360,
`Vauzi-Turnip-710-720-722-v2.6` id 1355, `DXVK-3.0-1-gplasync` id 1372,
`vkd3d-proton-arm64ec-3.0.1-110e8bd4` id 1352). **All md5s differ from ours** — different packaging of
the same driver family, not byte-identical duplicates. And we already mirror `turnip_v26.2.0_b2`–`b5`
at ids 1363-1366, so b6-b9 continue an existing series.

### ⚠️ Picker-order side effect (user-visible, not a bug)

`PICKER_NEWEST_FIRST_TYPES = {2}` (`src/registry/registry.ts`) sorts GPU drivers by **id descending**,
so the 6 new type-2 entries take the top 6 slots of the driver picker:
`Turnip_v26.3.0-R1-Oneui, turnip_v26.2.0_b9, b8, b7, b6, Turnip-v2.6` — pushing `Turnip_v26.3.0-R1`
to #7 and our SMXZ/WN builds below it. Four of those six are 26.2.0-era or older repackagings, so the
top of the list no longer reads newest-first by actual driver version.

Ids were sequenced deliberately so the block is internally correct (26.3.0 One UI highest, Vauzi 2.6
lowest), but the block as a whole still sits above older ids. Chronological placement was not possible:
**ids 1340-1398 are fully allocated, zero gaps.** If the ordering matters, the fix is the
config (`PICKER_NEWEST_FIRST_TYPES` / the sort in `src/generators/manifest-generator.ts`), not
per-entry id hacks.

Catalog-only: Pages-only, **no Worker deploy** — none of the 8 appear in `UPSTREAM_YML_OVERRIDES` or
`UPSTREAM_STATUS1` (the recommended set names `Turnip_v26.3.0-R1`, not the One UI sibling).

### Audit "missing" bucket now closed

17 rows → 7 game-patch ymls (ids 1390-1396), `Turnip_v26.3.0-R1` + `vkd3d-3.0.1-Gamesir` (1397/1398),
these 8 (1399-1406), and 1 permanent skip: **`arm64ec-3.0.1-3dfc6f07`** — a type-13 row present only
in upstream's legacy dump with empty md5/size/fileName and no download URL. Nothing to mirror; it is
upstream junk data.

### Re-audit after all four slices — buckets closed

Re-ran the diff against both upstream dumps. `scripts/xmldiff.py` is now checked into the repo (it
only existed in a scratch dir) with a header documenting every expected/permanent row so future runs
are interpretable.

| bucket | before | vs legacy dump | vs v6 dump |
|---|---|---|---|
| missing | 17 | **1** | **0** |
| out of date | 11 | **3** | 3 |
| same version, different payload | 1 | 8 | 8 |
| metadata drift | 21 | 14 | 303 |
| ours only | 0 | 0 | 1 |

Everything remaining is expected and accounted for:
- **1 missing** = `arm64ec-3.0.1-3dfc6f07`, upstream's type-13 junk row (no payload).
- **3 out of date** = the three documented rejections: `xact_x64` (upstream only repointed Microsoft →
  their mirror), `dxvk-3.0` (their packaging vs our own build), `wuchang` (name collision, both exist).
- **8 payload-changed** = 7 **by design** — the rehosted `.yml` components (witcher32, dmc52,
  bannerlord2, sf62, tloul, tloull1, K-Lite) whose md5 necessarily differs because we rewrote the
  `url:` line — plus **`id Software`**, the one genuinely open item: upstream replaced its payload
  in place under the same version, 41,192,642 b → 212,967 b (md5 `565796c1…`). Never examined; a
  200× shrink under an unchanged version number deserves a look before adopting.
- **14 metadata drift** (legacy) = the 13 rejected `depInfo` rows + `dxvk-v2.4.1-async`'s status flag —
  all fields this build never emits.
- **303 metadata drift** (v6) = that dump carries `fileType=4` universally vs `0` in our source XML;
  the worker forces 4 on `/v6/` regardless. Pure noise.
- **1 ours only** (v6) = `steam_9866233`, the 5.x Steam client; `/v6/` uses `steam_client_0403`.

## 2026-07-29 — `id Software`: FALSE ALARM (audit id-collision bug), and the audit tool now guards against it

The one row flagged as needing investigation — upstream apparently replacing `id Software`'s payload in
place, 41,192,642 b → 212,967 b under the same version — **was not real.**

- **We already serve upstream's exact current payload.** Our `id Software` is custom **id 1106**, md5
  `565796c13769026a2d1b12a777293f9e`, 212,967 b, type 5 — byte-identical to upstream's entry (their id
  390). Verified live on 5.x and `/v6/`, and the asset re-downloaded from its catalog URL with matching
  md5 and size.
- **The payload is correct and complete**, not a stub: it extracts to
  `drive_c/users/steamuser/Saved Games/id Software/DOOM/base/` containing `DOOMConfig.cfg` (12,610 b),
  `DOOMConfig.local`, and `savegame.user/76561197960267366/PROFILE/profile.bin` (210,008 b). A DOOM 2016
  config + profile overlay — 213 KB is exactly the right size, and the `drive_c/...` layout is exactly
  what type 5 expects.
- **Where the 41 MB came from:** the audit falls back to matching by id when the name lookup misses.
  Upstream's id 390 is `id Software` (type 5); **OUR xml id 390 is `steam_9866232`** (type 7, a
  41,192,642 b Steam client). Ids drifted between the upstream snapshot our XML was localised from and
  upstream's current catalog, so the tool compared a Steam client against a DOOM save overlay.

**Tool fixed:** `scripts/xmldiff.py` id-based lookups now require the names to match too; rejected
pairings are reported in a new section **"4b. ID COLLISIONS — same id, different component (ignored,
NOT drift)"** instead of being silently mis-bucketed.

### Audit fully clean — every row now explained

`SUMMARY: 1 missing | 3 outdated | 7 payload-changed | 14 metadata drift | 0 ours-only` + 1 id collision.

- 1 missing = `arm64ec-3.0.1-3dfc6f07` upstream junk row (no payload)
- 3 outdated = the documented deliberate rejections (`xact_x64`, `dxvk-3.0`, `wuchang`)
- **7 payload-changed = 100% by design** — the rehosted `.yml` components whose md5 must differ because
  we rewrote their `url:` line (witcher32, dmc52, bannerlord2, sf62, tloul, tloull1, K-Lite)
- 14 metadata drift = the 13 rejected `depInfo` rows + one status flag, none of which this build emits
- 1 id collision = the 390 case above

Nothing actionable is left in the audit.

## 2026-07-29 — `Turnip_v26.3.0-R1` as the new v6 default: no device test owed

The one caveat left on the `UPSTREAM_STATUS1` refresh is withdrawn. **The user confirmed they have
already been running Turnip v26.3.0-R1 on device across other sessions**, so the driver now recommended
for new 6.0 containers is proven in practice rather than unverified.

Only the *packaging* is new to the catalog: id 1397 is upstream's own tzst, while our build of the same
Mesa Turnip 26.3.0 R1 driver ships as `SMXZ_Turnip_v26.3.0_R1` / `_OneUI` (ids 1380/1381).

**⇒ The upstream-audit sweep of 2026-07-29 is closed with no open items:** 7 game-patch ymls + their
exes rehosted (1390-1396), 8 outdated entries synced incl. K-Lite 1.0.8, 3 rejected with cause, the 21
metadata drifts shown to be unserved fields, all 10 remaining missing binaries mirrored (1397-1406), the
`id Software` row proven a false alarm, and `scripts/xmldiff.py` checked in and hardened against the
id-collision bug that produced it.

## 2026-08-31 — Add-batch: DXVK 3.1, Box64 0.4.4, FEXCore 2608, +16 GPU drivers; VIVSI→Vauzi-17 rename

Bulk catalog add from a user drop at `/storage/emulated/0/Download/bh` (subfolders `box64/ dxvk/ fexcore/
vkd3d/ "GPU drivers"/`). **26 new components, ids 1407–1432**, plus one in-place rename. Base `04c2b4a`,
single commit **`8feef6d`** on `main` (branch `addjob-20260831`). Component-only ⇒ Pages-only, no Worker
deploy.

### Catalog adds

- **DXVK 3.1 (type 3), ids 1407–1412** — full 6-variant set: `DXVK-3.1`, `-arm64ec`, `-gplasync`,
  `-gplasync-arm64ec`, `-binsem-gplasync`, `-binsem-gplasync-arm64ec`. Source files were `DXVK-v3.1*.wcp`;
  the `v` was dropped from catalog names to match the existing 3.0.2 set. Converted `--type dxvk`
  (system32/ + syswow64/).
- **Box64 0.4.4 (type 1), ids 1413–1414** — `Box64-0.4.4-Bionic`, `Box64-0.4.4-Hybrid-Bionic`.
  `--type box64` (flat `./box64`).
- **FEXCore 2608 (type 1), ids 1415–1416** — `FEXCore-2608` (from `-stable.wcp`), `FEXCore-2608-PPA`.
  `--type fex` (bare `libarm64ecfex.dll` + `libwow64fex.dll`).
- **GPU drivers (type 2), ids 1417–1432 (16):**
  - MTR_WN: `MTR_WN_Turnip_v1.11_Axxx_{b,p}`, `MTR_WN_Turnip_v1.12_Axxx_{b,p}`
  - MrPurple: `MrPurple_Turnip_T29-toasted`, `MrPurple_Turnip_T30-toasted` (prefix kept as `MrPurple_`
    per user, grouping with existing T28 id 1340 — NOT the drop folder's `PURPLE_`)
  - SMXZ: `SMXZ_Turnip_Gen8_V33/V34/V35`, `SMXZ_Turnip_v26.3.0_R4`, `SMXZ_Turnip_v26.3.0_R4_OneUI`
  - Vauzi: `Vauzi-17_Turnip_710-720-722_v3.6` (new source prefix)
  - WHITE: `WHITE_Turnip_Mainline_V30/V31` + `_sync` variants (named `Mainline` per user to reflect the
    upstream mainline branch, distinct from the older `WHITE_Turnip_A8XX_*`)
- **VKD3D (type 4):** the drop's `vkd3d/` folder was empty — nothing added; ceiling stays vkd3d-proton 3.0.1.

### Rename

- **id 1330** `VIVSI_Turnip_710-720-722_v2.5.6` → `Vauzi-17_Turnip_710-720-722_v2.5.6` (name + display_name
  + blurb only; binary/id/version_code untouched). Establishes `Vauzi-17_` as the source prefix for all
  future vauzi imports.

### Process notes

- **Driver `.zip` handling:** adrenotools zips aren't tar-readable by `wcp2tzst.sh` → `unzip` to a dir
  first, then `wcp2tzst.sh --type generic <dir>`. Driver `.tzst` = flat `meta.json` + the `.so`
  (`libvulkan_freedreno.so`; MrPurple ships `vulkan.purple.so` per its meta). `version` field taken from
  each `meta.json` `driverVersion`.
- **Encoding trap:** `data/custom_components.json` mixes ASCII-escaped (`→`) and literal UTF-8 (`→`)
  blurbs (the 3.0.2 rows 1384–1389 are literal). A full `json.dump` flips one set or the other. Used a
  **surgical text insert** (indented entry objects before the last `\n  ]`) + exact-string rename instead
  → diff held to **341 insertions / 3 deletions** (only the rename lines changed in existing content).
- **Build churn reverted** (verified 0 non-time changed lines each): `simulator/v2/getContainerDetail/*`,
  `getContainerList`, `getDefaultComponent`, `getImagefsDetail`, `executeScript/{generic,qualcomm}`.
  Kept: `data/custom_components.json`, `components/{index,dxvk_manifest,box64_manifest,drivers_manifest,downloads}`,
  `simulator/v2/{getAllComponentList,getComponentList}`.

### Live verification (worker `getAllComponentList`, signed POST)

- All **26/26** new md5s present with matching id/name/type/version/file_size; **640** total live entries.
- Rename confirmed: `Vauzi-17_Turnip_710-720-722_v2.5.6` present, old `VIVSI_…` name absent.
- Representative release assets across all types (DXVK/Box64/FEX/driver) return HTTP 200 with
  content-length matching the catalog `file_size`.
- Pages `pages-build-deployment` for `8feef6d` went live within ~20 s of push.

## 2026-09-27 — plugin -p5 (110-7): injected components now visible in the pickers
- **Why:** pre14 + plugin -p4 proved injection end-to-end (entries reach `sp_winemu_unified_resources`), but the user's two injected components (`Qualcomm_840_adpkg` GPU zip, `dxvk-gplasync-2.4.1-1-pre-reg` wcp) never showed in the GPU/DXVK pickers. Cause: every picker builds its list from the catalog cache only (`nq6.b` → `getAllComponentList`) and never joins the registry.
- **Fix:** classes2 helper `xjp/bhpick` (reflection-invoked from 8 picker sites in `xe1`/`ue1`/`vv6`/`m8`) appends registry entries of the picked type that are Extracted/INSTALLED and not already in the catalog. Selection resolves by name/version/fileName (`qr2.c`), so launch lands in `usr/home/components/<name>/` like a catalog row.
- **Artifacts:** `pcengine-110-7-bannerhub-v6-p5.apk` — 27,757,319 B, md5 `5067ea40a48a1132006cf3b182f7b43f`, sha256 `66d194e4…29fe97`, signer = our v6 key; on release `pcengine-plugin-631` and in `/sdcard/Download/`. Workspace `~/pcengine-work/631/repack_p5.py`, `p5/`.
- **Worker:** `PCENGINE_PLUGIN_BY_SCHEMA['7']` → 110 (commit `d3acb5b`, deployed via CF REST, live check `schema_version=7&plugin_version=109` → 110 ✅). Schema 5 / firmware 1.4.2 / all older builds untouched. Rollback = tag `rollback-631-plugin-p3` or re-point the entry to 109-7 (-p4, md5 `b1baa33785165f590d09d57f019dcb5a`).
- **Next (device):** close + reopen BannerHub v6 (pre14) → plugin auto-updates to 110-7 → PC Engine settings → GPU driver + DXVK pickers should list the two injected rows → launch a game with them. Still unproven: FEX xz .wcp manual inject, online-repos download→inject, remove flow.

## 2026-09-27 — plugin -p6 (111-7): registry merge moved into the catalog fetcher
- **Symptom:** with -p5 live and loaded (plugins.xml 110-7, sha256 `66d194e4…`), an injected FEX Nightly (`FEX-2609_131-Nightly-59f85d6b7`, wcp, type 1, state Extracted, present in `sp_winemu_unified_resources`) still did not appear. Logcat showed the user in the **per-game settings** picker (`game_setting_select_download_*`, built by `lr3`/`l14`/`b14` from `jd6`/`id6` rows made in `nr3`/`x28`), which is fed by `wt6`/`fy6` calling `nq6.a(type…)` directly — none of the 8 -p5 sites (`xe1`/`ue1`/`vv6`/`m8` = container-editor coroutines).
- **Fix:** hook the fetcher itself, `nq6.b(type,page,size,cont)`, at its single success exit (`:cond_4`, before wrapping in `am2`). The type arg is lost on coroutine resume (`iq6.invokeSuspend` re-enters with 0), so a new field `iq6.d:I` stashes it on the fresh-continuation path. Hook uses dead regs v1–v3 (raising `.locals` pushed p-regs past v15 and broke 4-bit instructions — reverted). `bhpick` now accepts `Integer` or `ci1` as arg[1] and bails on type ≤ 0. -p5 sites left in place (idempotent: names already listed are skipped).
- **Artifacts:** `pcengine-111-7-bannerhub-v6-p6.apk` — 27,757,319 B, md5 `3eabe6b7f5a97744af76ec8687164012`, sha256 `2d374353…14ff7`, our v6 key; release `pcengine-plugin-631` + `/sdcard/Download/`. Workspace `~/pcengine-work/631/{repack_p6.py,p6/}`; dex: method_ids 65535, field_ids 62703.
- **Worker:** schema 7 → 111 (commit `4b09d90`, deployed, live-verified). Schema 5 / firmware untouched. Rollback = re-point to 110-7 (md5 `5067ea40…`) or 109-7 (md5 `b1baa337…`).
- **Next (device):** relaunch app → plugin auto-updates to 111-7 → per-game settings translator picker should list the FEX Nightly; also GPU/DXVK pickers.

## 2026-09-27 — -p6 DEVICE-PROVEN + ghost-row fix building as pre15
- **Proof (3 screenshots 12:43):** per-game CPU translator picker lists the injected FEX Nightly; selection sticks ("FEX-2609 131-Nightly" shown on the Compatibility row). Component Manager lists 1 injected.
- **New bug:** picker also showed a stale twin (`FEX-2609_131-Nightly-59f85d6b7`, removed earlier) — plugin registry (`sp_winemu_unified_resources`) still held 3 injected rows the user had removed (Qualcomm_840_adpkg, dxvk-gplasync-2.4.1-1-pre-reg, FEX-…-59f85d6b7): `BhInjectedRegistry.remove` only cleaned our two prefs. Device hand-cleaned (backup `/data/local/tmp/unified_backup_*.xml`, :pcengine restarted).
- **Fix (bannerhub-revanced `feat/gog-rust-engine-631` `f796874`):** `remove()` → `purgeUnifiedRow()` (in-place XML edit of the plugin registry file — never via this process's SharedPreferences cache, which would clobber the plugin's rows — followed by :pcengine restart); `purgeStaleUnifiedRows()` sweeps negative-id rows missing from `sp_bh_injected_components`, run in ComponentManagerActivity.onResume. CI run `36334569437` = **pre15** (`1.0.0-631-pre15`). (First dispatch `36334519474` failed: missing `version` input — always pass `-f version=…`.)
- **User Q answered:** injection is device-local only (files + prefs in app storage; Worker/catalog untouched; nobody else sees it).
- pre15 GREEN (`36334569437`, 9/9) → staged `/sdcard/Download/BannerHub-631-pre15/` sha256 `a982459a…16a8`.
- **✅ INJECTED FEX LAUNCH-PROVEN 2026-09-27 ~12:58:** DOOM + DOOM II (GOG, `doom_gog.exe`) launched with the injected `FEX-2609_131-Nightly`; launch log `fex转译器路径 = …/components/FEX-2609_131-Nightly`; `/proc/<pid>/maps` of the game maps `FEX-2609_131-Nightly/libarm64ecfex.dll` (27 mappings across the Wine tree, none of the catalog `Fex-20251025`); game process 44 threads, foreground, burning CPU. Nightly's extra `profile.json` in the folder was harmless. Component injector (wcp → translator) = end-to-end DEVICE-PROVEN.
- **✅ FULL INJECTOR LOOP PROVEN 2026-09-27 13:05:** user pulled `Turnip-v26.3.0-20260927-r2.zip` (GPU) + `DXVK-v3.1.1-binsem-gplasync-52fe923c.wcp` from the **online-repos Download screen**, injected both, selected both in Graphics. DOOM launch log: `GPU驱动 = …/components/Turnip-v26.3.0-20260927-r2/libvulkan_freedreno.so`, `Dxvk路径 = …/components/DXVK-v3.1.1-binsem-gplasync`, `fex转译器路径 = …/FEX-2609_131-Nightly`. `/proc/maps`: 8 mappings of the injected Turnip .so, the game maps `d3d11.dll`/`dxgi.dll` straight from the injected DXVK folder (plugin maps DLLs from the component dir; prefix system32 copy is unrelated), 48 threads, state R. Layouts identical to catalog (driver = .so + meta.json; DXVK = system32/syswow64 + profile.json). Component Manager v2 = 3 injected, all three types (zip driver, wcp DXVK, wcp FEX) device-proven at launch.
- **✅ Remove ×3 PROVEN on pre15 13:05:** all three registries empty (plugin registry 0 negative-id rows, rewritten in-app), folders gone, :pcengine restarted → no ghosts possible. Injector = 3.8.1 parity complete on 6.3.1.

## 2026-09-27 — 🚀 STABLE CUT DISPATCHED: BannerHub v6 1.0.0-631 (user: "merge it to gamehub-631-build and cut a new 1.0.0-631")
- `feat/gog-rust-engine-631` fast-forwarded into `gamehub-631-build` (`f796874`), then `be8f1c8` = release notes: README `## What's new in v1.0.0-631` (6 `###` sections → feeds `gen_whatsnew.py` → in-app Explore What's New), release.yml stable body rewritten for 6.3.1 (links → `gamehub-631-build`, plugin/GOG/Component Manager/Steam relay/login sections, honest callouts, patch table incl. paused ones), `explore/bh_explore.json` tail refreshed. js-yaml parse OK.
- Dispatch: `gh workflow run Release --ref gamehub-631-build -f version=1.0.0-631 -f stable=true` → run `36336130289`, headSha `be8f1c8` verified. Expect tag `v1.0.0-631`, release "BannerHub v6 1.0.0-631" (stable, Latest), 9 APKs + rvp/rve + bh_explore.json (build stamp 631010000).
- Plugin served for schema 7 stays 111-7 (Worker `4b09d90`); firmware 1.4.2; older builds untouched.
- **🏁 STABLE PUBLISHED: BannerHub v6 `v1.0.0-631`** (run `36336130289` GREEN; release not draft/pre, `releases/latest` → v1.0.0-631, target `gamehub-631-build`, 13 assets = 9 APKs + bh_explore.json + 3 rvp; body carries the 631 What's new). Live Explore asset stamped `1.0.0-631` / build `631010000` with the six 631 headlines. Staged Normal: `/sdcard/Download/BannerHub-631-stable/BannerHub-V6-1.0.0-631-Patched-Normal.apk` sha256 `aac40318…e915c` (vc141, baked bh_version 1.0.0-631).
- Repo housekeeping: default branch already `gamehub-631-build`; README badges + `update-badges.yml` BADGE_BRANCH moved 610→631 (`509bdda`), badge refresh run GREEN.
- **bannerhub-site updated + pushed `e5945fd`** (v6.html new 631 timeline entry + hero/features/base/build/docs links → 631; compare matrix: GOG full store, Component Manager injector, offline picker + recording audio "paused on 6.3.1", Steam overlay caveat; index/faq/why/README; v6-privacy: 631 branch, heartbeat-now-via-Worker note, honest "not yet re-captured on 6.3.1"; data/releases.json + curated.json → v1.0.0-631). Historical 6.0.9/609 mentions intentionally kept (timeline entry, 6.0.9 capture, source links).

## 2026-09-27 — 🐛 post-stable: DOOM "no longer launches" after removing injected components → dangling prefix symlinks (fix building as 1.0.1-631-pre1)
- Evidence: launches 13:20 + 13:23 both `Wine process exited with code 53` ~5 s in; Wine stderr `err:module:load_arm64ec_module could not load "C:\windows\system32\libarm64ec_import.dll", status c0000135`. Resolved components were all catalog (SMXZ_Turnip R4, DXVK-3.1-gplasync, vkd3d-2.12, FEXCore-2608) and intact.
- Cause: the plugin wires the selected translator/DXVK into each prefix as **absolute symlinks** (`virtual_containers/<gameId>/drive_c/windows/system32/libarm64ec_import.dll → components/<fex>/libarm64ecfex.dll`, `libwow64_import.dll`, and every DXVK file incl. `profile.json`/`.bh_injected` into `drive_c/windows{,/system32,/syswow64}`) and **does not re-link existing entries** (`r60.smali` ~761). After Remove deleted the injected folders, 14 links in `virtual_containers/1222448496` dangled → c0000135 → exit 53. ("Failed to inject process" in ProcessHelper appears on successful launches too; not the signal.)
- Device fix: deleted the 14 dangling links (containers/N/dosdevices `c:` relative links are fine). Plugin re-links on next launch.
- Durable fix `c7aa4c8` (gamehub-631-build): `BhInjectedRegistry.sweepDanglingComponentLinks()` — bounded walk of `usr/home/{containers,virtual_containers}/*/drive_c/windows/{,system32,syswow64}`, deletes symlinks whose target is under `usr/home/components/` and missing; called from `remove()` and the manager's onResume (toast reports count). CI run `36337075250` = `1.0.1-631-pre1` (artifact only). Next stable on this line = 1.0.1-631 with this fix.
- Explore page check (screenshot 13:25): the in-app "Features & What's New" already shows the 631 content (six headlines + refreshed list); cache fetched 13:25, prefs latest_ver 1.0.0-631.
- 1.0.1-631-pre1 GREEN → staged `/sdcard/Download/BannerHub-631-1.0.1-pre1/` (sha256 `10957e76…`). Awaiting DOOM relaunch proof.
- ✅ 13:34 DOOM relaunched on pre1 after the link clean-up: FEXCore-2608 + DXVK-3.1-gplasync + SMXZ Turnip R4 all mapped, game alive. In-app sweep still to be exercised end-to-end (inject → remove → relaunch).
- 🐛 13:36 "Already there: Turnip-v26.3.0-20260927-r2 — a catalog component is already called…" when re-downloading a component that was removed: `nameConflict()` read `sp_winemu_unified_resources` through the HOST's SharedPreferences (loaded once → stale after our file-level purge). Device state proved the row/folder were gone. Fix `e9e45f7`: `unifiedRow()` fresh file read, catalog vs injected by id sign → CI `36337651194` = 1.0.1-631-pre2. Workaround on pre1: force-stop + reopen the app (or accept the `-inj` suffix).
- `f470ece` orphan-row self-heal in nameConflict → pre3 run `36337840754` (supersedes pre2).
- pre3 GREEN → staged `/sdcard/Download/BannerHub-631-1.0.1-pre3/` sha256 `cd54a9e5…5588`.
- ✅ 13:49 pre3: remove → re-inject (no prompt) → DOOM runs on the re-injected Turnip; prefix has 0 dangling links. 1.0.1-631 fixes device-proven; stable cut awaits user go.

## 2026-09-27 — 🚀 1.0.1-631 STABLE DISPATCHED (user: "merge it and release 1.0.1 now" + "update the repo read me website and explore tab")
- Fixes were committed straight to `gamehub-631-build` (`c7aa4c8` dangling-link sweep, `e9e45f7` fresh registry read, `f470ece` orphan self-heal) — nothing to merge. Notes commit `19de6fc`: README `## What's new in v1.0.1-631` (new first section "🩹 1.0.1: Component Manager removal fixes", TOC renamed), release.yml body (fix section on top of the 631 What's-new), Explore hero regenerated (7 headlines, 1.0.1 first). Dispatch `version=1.0.1-631 stable=true` → run `36338523208` on `19de6fc`.
- Site prepared locally (v6.html 1.0.1 timeline entry, 1.0.0-631 de-latested, badges → v1.0.1-631, releases.json/curated.json/README) — pushed once the release exists.
- **🏁 1.0.1-631 PUBLISHED** (run `36338523208` GREEN; tag `v1.0.1-631`, stable, Latest, target `gamehub-631-build`, 13 assets; body has the 1.0.1 fix section; Explore asset `1.0.1-631` / build `631010001`, hero leads with "1.0.1: Component Manager removal fixes"). Staged `/sdcard/Download/BannerHub-631-1.0.1-stable/BannerHub-V6-1.0.1-631-Patched-Normal.apk` sha256 `84daf65d…d901`. Site `fdb16ca` pushed + Pages built (v6 timeline entry, badges, data → v1.0.1-631).

## 2026-09-27 — 🔍 Privacy audit on 6.3.1 (user asked "did our privacy patches all apply and work?")
- **CI (1.0.1-631, Normal):** 48 succeeded; privacy set all applied — Disable Firebase Analytics / Crashlytics / auto-init, Disable GMS Measurement, Disable Mob Push tracking, Strip Ad-ID permissions, Stub analytics events, Disable Aliyun NumberAuth, Debug logging. Not applied: Disable OTA updates (6.0.4-pinned legacy), Disable heartbeat (gated; heartbeat → Worker), **Strip cloud gaming (Haima) "disabled manually — broken since 6.1.0 (anchors gone)"** ← release notes/site still claim the Haima strip; needs correcting or re-deriving. Override certificate pinning = generic opt-in, off by design.
- **Device, main process (log_main):** 250 analytics POSTs → `127.0.0.1` (loopback stub ✔); Firebase relay events `purged_exhausted` (✔ Firebase dead). BUT new 6.3.x channels reach XiaoJi with 200s: `/ad/mobile/v1/public/decisions` (ad-placement config, "platform=Google", placements SearchResults/CommunityFeed/GameDetailCommunity — 24 today), `/game/v1/user/websocket/connect?device_id=cd8a44514538c3cc` (community websocket, **1,685 × HTTP 101 today**, carries device_id), `/community/mobile/v1/public/emojis`, plus 401s for feed/profile/partition-pins (fake user). Anchors (host 6.3.1 tree): `smali/rg.smali:305` (ad decisions), `smali_classes3/i3m.smali:537` + `zgc.smali:466` (websocket connect).
- **Device, PLUGIN process (log_pcengine):** `DevicePerfSessionSummaryUploader` POSTs `https://statistic-gamehub-api.vgabc.com/events/device-performance-session-summary` (hard-coded 3 env variants in plugin `f3.smali:5854/5862/5871`), payload = user_id, game ids, session id/duration, component ids, launch config. **75 attempts today, 0 succeeded — only because that host times out from this network (shell curl 000/8 s too)**; on another network it would upload. Host "Stub analytics events" does NOT reach the plugin process. Also plugin Firebase events relay to main → purged (✔). Plugin config fetch `game/v1/public/config/?key=Simulator.CompatDiagnosis.BlackScreen` 200 (functional).
- **Proposed fixes (not built):** plugin **-p7**: rewrite the 3 device-perf URL strings to `http://127.0.0.1:1/...` (string-only edit, no method refs). Host **1.0.2-631**: stub `ad/mobile/v1/public/decisions` (loopback or empty), stub `/game/v1/user/websocket/connect` (device_id beacon; community is useless with the fake account), optionally community feed/emoji calls; fix the Haima claim in notes/site or re-derive `Strip cloud gaming`; then a fresh DNS/SNI capture for the privacy page.

## 2026-09-27 — 🔍 "package conflicts with an existing package" when installing 631 over 609 — ROOT-CAUSED
- NOT signing (609 + 631 Normal: same cert `10895a31…`, both v3; apksigner's "v1/v2 false" = verification skipped for minSdk 29, not missing), NOT sharedUserId (none), NOT the file-manager provider (authority `banner.hub.app.revanced…MTDataFilesProvider` identical in both; every new 631 provider is `banner.hub.`-prefixed).
- CAUSE: the 6.3.1 base adds `<permission android:name="com.xiaoji.egggame.push.permission.MESSAGE">` (6.0.9 base did not). `RewriteCustomPermissionsPatch` only rewrites the `com.xiaoji.egggame.permission.` prefix, so every 631 variant still DECLARES the un-rewritten `com.xiaoji.egggame.push.permission.MESSAGE` (dumpsys: sourcePackage=banner.hub). Android refuses to install a package that redeclares a permission already owned by a package with a DIFFERENT signing cert → INSTALL_FAILED_DUPLICATE_PERMISSION → installer UI says "package conflicts with an existing package".
- WHO CONFLICTS (all declare that permission, different key from v6's `10895a31…`): stock GameHub ≥ 6.1 (`f6dc8925…`), and the user's own 3.x-key GameHub 6.x builds (`GameHub-6.3.1-Patched-*.apk`, `Gamehub-v6.1.0 Global Pubg.apk`, cert `a40da80a…` = BannerHub 3.8.1's key). NOT affected: BannerHub 3.8.1 (5.3.5 base, no such permission), Lite, Bannerlator/DroidDeck (`d7f1f224…`). Our own v6 variants share a cert → fine together.
- FIX (1.0.2-631): rewrite ANY `<permission>`/`<uses-permission>` (and any `android:permission=` guard) whose name starts with `com.xiaoji.egggame.` to `<variantPackage>` + suffix; same fix needed in the 3.x-key GameHub 6.x pipeline if it stays in use. Workaround for users now: uninstall stock GameHub (or the other 6.x mod) before installing 631, or install a different v6 variant.
- **Trigger (Discord #gamehub 15:49):** a user upgrading Normal 1.0.0-609 → 1.0.1-631 got "the apk conflicts with a package of the same name". Fix `5f13aa0` (rewrite every `com.xiaoji.egggame.*` permission + `android:permission`/read/write guards) → **1.0.2-631-pre1** run `36346777081` (artifact only; ⚠️ RULE: everything after a stable is a pre-release until the user says otherwise). Test kit for the user: `/sdcard/Download/BannerHub-609-vs-631-GHL-test/` = 609 Normal-GHL (`gamehub.lite`, vc121, sha `fadb66c4…`) + the pre1 Normal-GHL once green. NOTE: on THIS device the conflict won't reproduce unless a differently-signed owner of `com.xiaoji.egggame.push.permission.MESSAGE` (e.g. stock GameHub 6.3.1 from `/storage/7B7F-E3AA/APK Backups/Gamehub/v6/GameHub_6.3.1.apk`) is installed alongside.
- 1.0.2-631-pre1 GREEN; GHL manifest verified (7 custom perms all `gamehub.lite.*`, 0 XiaoJi-named left, guards rewritten). Test kit complete: 609 GHL `fadb66c4…` + pre1 GHL `460002df…`.
- ✅ 16:10 pre1 GHL installed over 609 GHL (vc141, 7 renamed perms registered). Collision not reproduced on this device (no stock GameHub; `banner.hub` 1.0.1 owns the XiaoJi name).
- **DNSWatch capture 14:03–16:13 (scope uid 10254 = banner.hub), export `/sdcard/Download/dnswatch-20260927-161316.txt`:** only 9 app-attributed rows, all 16:11–16:12 (app idle otherwise): SNI to `api.steampowered.com`, `cmp1-atl3.steamserver.net` (Steam login), `bannerhub-api…workers.dev` (ours), `api-international-gamehub.xiaoji.com` ×3 (community websocket/config — the device_id beacon flagged earlier). **Zero** app-attributed connections to any killed channel (no vgabc/statistic, no Firebase, no GMS measurement). Global (unattributed) DNS: `statistic-gamehub-api.vgabc.com` resolved once at 14:04 (plugin device-perf uploader retry, TCP then times out per plugin log; no CONN row); `qbrere.launches.appsflyersdk.com` ×3 and `firebaselogging.googleapis.com` ×1 with no BannerHub SNI at those times → other apps until proven otherwise. Next: focused capture around a game launch + quit to exercise the plugin uploader.

## 2026-09-27 — 🚀 1.0.2-631 STABLE DISPATCHED (user: "let's worry about privacy patch at a later time, push a 1.0.2 release")
- Content = permission-rewrite fix `5f13aa0` only (privacy items deferred). Notes `f1bcd6d` (README What's new v1.0.2-631, release.yml section, Explore hero 8 headlines). Run `36347429779` stable=true. Site update committed locally, push after publish. Privacy backlog stays open: plugin -p7 loopback for device-perf telemetry; host stubs for ad-decisions + community websocket; Haima claim; fresh 6.3.1 capture.
- **🏁 1.0.2-631 PUBLISHED** (run `36347429779` GREEN; tag `v1.0.2-631`, stable, Latest, 13 assets; body has the install-conflict section; Explore asset `1.0.2-631` / build `631010002`). Staged `/sdcard/Download/BannerHub-631-1.0.2-stable/BannerHub-V6-1.0.2-631-Patched-Normal.apk` sha256 `9c647b11…8a1a` (0 XiaoJi-named permissions). Site `f079c43` pushed + Pages built.
- 🔬 GameHub Brasil V3 teardown (recon only, user request): third-party build on our 609 patch set; findings + port ranking → memory `reference_gamehub_brasil_v3_teardown`.

## 2026-09-27 — END-OF-DAY SUMMARY (BannerHub v6 on 6.3.1)
- Stables: 1.0.0-631 (port) → 1.0.1-631 (Component Manager removal fixes) → **1.0.2-631 = Latest** (permission rename fix). Plugin 111-7 (-p6) live; firmware 1.4.2; Worker `4b09d90`; site `f079c43`; Explore asset 1.0.2-631/631010002.
- Device-proven: full injector loop (GPU zip + DXVK wcp + FEX wcp mapped at launch), remove/re-inject with no prompt, 609 GHL → 1.0.2 GHL in place.
- Deferred/open: privacy backlog (plugin -p7, ad/websocket stubs, Haima claim, 6.3.1 capture); Steam chat/voice; 609→631 DB migration; Brasil V3 port candidates (recon only).
- Side thread: Bannerlator 3.1.3-pre3 add-exe CME crash root-caused (255032b9 / 2.9.6) + fixed `79c972b` on feat/linux-gamescope-runtime; test pubg staged.

## 2026-12-13 — v7: Gin gateway proxy /v7g, PC Engine plugin 202-50, Game Library 101 (feat/v7-plugin-200, DEPLOYED, device-proven RM12)

- **/v7g** (`handleGin70`): BannerHub v7 host (`cv0.b`) + plugin 202 (`ce.a`) send their api-international/cn-gamehub.xiaoji.com calls here. The Worker signs them like 7.0 does (path `/x/mobile/vN` → `/x/smobile/vN`, header `api: smobile`, `sign = <sec>.md5(sorted k=v params + clientparams + __device_id + __path + __timestamp + "&" + key)`, key = public 7.0 app constant held as secret **GIN_SIGN_KEY**) with one generic identity (fixed device id + generic clientparams), so XiaoJi never sees the user's IP or device. Blocked here: presence websocket, task-center (playtime/points), feature-release snapshot, Steam accelerator rules. Account endpoints answer 401 upstream (no 7.0 login) → masked to code 500. Signing verified live against XiaoJi (vcontroller icon packs 200).
- **Plugin 202-50** = 201 + E9 (`ce.a` → `/v7g`), c79 bootstrap 202; `build.sh` takes `PLUGIN_VERSION` (default 202). Asset on prerelease `pcengine-plugin-700` (md5 a18db56adfc1f77c7b30908fea893e4f, 24,872,696 B). Device: auto-update 201 → 202, games run.
- **Game Library 101** (XiaoJi's unmodified build) for `plugin_name=gamelibrary` (schema 1): before, the schema-keyed table answered it with the 6.x `pcengine-100-1` APK. XiaoJi's catalog returns `data:null` to anonymous callers, so the Worker serves it from the same prerelease (`gamelibrary-101-1-xiaoji.apk`, md5 14febc889614c032f606ace49c6bac71, 179,978,413 B, streamed, 5.5 s live). Other non-pcengine names → `data: null`. Device: Steam OS → Steam sign-in screen.
- 7.0 loading-tips / layout calls skip the 6.x re-sign block (gave 400) → 7.0 passthrough.
- Harness `tools/pcengine-plugin-700/worker_local_test.mjs`: ALL PASS (expectations now 202). Rollback version before these deploys: ecbf3987 (= 8a85cc12 + secret).

## 2026-12-13 — v7: GameHub 7.0 catalog overlay (feat/v7-plugin-200 43667cf, DEPLOYED, device-proven RM12)

- Source: GameHub 7.0 English `sp_winemu_unified_resources.xml` from the Odin (2026-12-12, 294 entries). `tools/v7-catalog/gen_overlay.py` builds `V70_OVERLAY` (in the Worker between BEGIN/END markers): 45 components missing from our catalog (11 FEX, 3 GameHub Cross86, 13 GPU drivers incl. 3 Mali rutabaga, 2 DXVK, 3 VKD3D, steam_client_1030, 12 game fixes/configs; ids 20000 + GameHub id) + 19 newer files for existing names (our id kept) + Firmware 1.6.7 (vc55) + proton11.0-arm64x 1.2.8.
- Applied ONLY when `is70` (/v7, /v7p): getAllComponentList, getComponentList, getComponentDetail, getImagefsList/Detail, getContainerList/Detail. /v6, /v6p and 5.x answers byte-identical (harness "unchanged" list + live md5 of 7 routes before/after deploy).
- Files: 64 uploaded to the `Components` release as `<md5>.<last extension>` (2 already there); all 66 links HEAD 200 with the right size. GameHub CDN links in the XML expire 2026-12-19.
- Device (RM12, BannerHub v7 pre13): launch auto-installed Firmware 1.6.7, game ran with GameHub Cross86-20261211 downloaded from our release. Not yet tried: the new FEX builds, the new drivers, proton11 1.2.8, steam_client_1030.
- Refresh later: copy a newer XML, run the generator against the live /v7p getAllComponentList, upload missing `<md5>.<ext>` files, replace the marker block, harness, deploy.
