#!/usr/bin/env python3
"""Apply the BannerHub v7 edits to the decoded GameHub 7.0 PC Engine plugin
(200-50) smali tree.  Usage: patch_smali.py <src-root> <helper-root>

Edits are line-anchored inside a named method and every anchor must match the
expected number of times, so a different plugin build fails loudly instead of
being patched in the wrong place.
"""
import os
import shutil
import sys

ROOT = sys.argv[1]
HELPERS = sys.argv[2]
WORKER_HOST = "bannerhub-api.the412banner.workers.dev/v7p"
LOOPBACK = "https://127.0.0.1:1/bannerhub-blocked/"
GIN_HOST = "bannerhub-api.the412banner.workers.dev/v7g"
PLUGIN_VERSION = int(os.environ.get("PLUGIN_VERSION", "202"))

done = []


class Method:
    def __init__(self, rel, sig):
        self.rel, self.sig = rel, sig
        self.path = os.path.join(ROOT, rel)
        self.text = open(self.path, encoding="utf-8").read()
        lines = self.text.split("\n")
        starts = [i for i, l in enumerate(lines) if l.startswith(".method ") and l.endswith(sig)]
        if len(starts) != 1:
            sys.exit(f"METHOD {rel} {sig}: found {len(starts)}")
        s = starts[0]
        e = next(i for i in range(s, len(lines)) if lines[i] == ".end method")
        self.lines, self.s, self.e = lines, s, e

    def _find(self, anchor, expect):
        hits = [i for i in range(self.s, self.e) if self.lines[i].strip() == anchor]
        if len(hits) != expect:
            sys.exit(f"ANCHOR {self.rel} {self.sig}: '{anchor}' expected {expect}, found {len(hits)}")
        return hits

    def replace(self, anchor, new, expect=1):
        for i in self._find(anchor, expect):
            self.lines[i] = new
        return self

    def insert_after(self, anchor, text, expect=1, nth=0):
        i = self._find(anchor, expect)[nth]
        self.lines[i + 1:i + 1] = ["", *text.split("\n")]
        self.e += text.count("\n") + 2
        return self

    def insert_before(self, anchor, text, expect=1, nth=0):
        i = self._find(anchor, expect)[nth]
        self.lines[i:i] = [*text.split("\n"), ""]
        self.e += text.count("\n") + 2
        return self

    def prepend(self, text):
        i = next(i for i in range(self.s, self.e) if self.lines[i].strip().startswith(".locals"))
        self.lines[i + 1:i + 1] = ["", *text.split("\n")]
        self.e += text.count("\n") + 2
        return self

    def save(self):
        open(self.path, "w", encoding="utf-8").write("\n".join(self.lines))
        done.append(f"{self.rel} {self.sig}")


def field_add(rel, after, new):
    p = os.path.join(ROOT, rel)
    s = open(p, encoding="utf-8").read()
    if s.count(after) != 1:
        sys.exit(f"FIELD ANCHOR {rel}: {after!r}")
    open(p, "w", encoding="utf-8").write(s.replace(after, after + "\n" + new + "\n"))
    done.append(f"{rel} (field)")


# E1 -- Online catalog/API host (Gin v3 gateway, cn + oversea) -> Worker /v7p
(Method("smali/xjp/dt9.smali", "<clinit>()V")
 .replace('const-string v4, "landscape-api-cn.vgabc.com"', f'    const-string v4, "{WORKER_HOST}"')
 .replace('const-string v5, "landscape-api-oversea.vgabc.com"', f'    const-string v5, "{WORKER_HOST}"')
 .save())

# PC-P6 -- Beta/Test hosts too (env is forced Online, so these are only a safety net)
(Method("smali/xjp/dt9.smali", "<clinit>()V")
 .replace('const-string v5, "landscape-api-cn-beta.vgabc.com"', f'    const-string v5, "{WORKER_HOST}"')
 .replace('const-string v6, "landscape-api-oversea-beta.vgabc.com"', f'    const-string v6, "{WORKER_HOST}"')
 .replace('const-string v6, "dev2-gamehub-api-cn.vgabc.com"', f'    const-string v6, "{WORKER_HOST}"')
 .replace('const-string v7, "dev2-gamehub-api-oversea.vgabc.com"', f'    const-string v7, "{WORKER_HOST}"')
 .save())

# E2 -- always pick the Online environment (a debuggable host selects Test)
(Method("smali/xjp/ae.smali", "<clinit>()V")
 .insert_after(":goto_1", "    sget-object v2, Lxjp/dt9;->g:Lxjp/dt9;")
 .save())

# E3 -- HTTP/1.1 on every OkHttpClient: OkHttpClient(Builder) takes
# singletonList(Protocol.HTTP_1_1) instead of Builder.s (protocols)
(Method("smali/xjp/ac7.smali", "<init>(Lxjp/zb7;)V")
 .replace("iget-object v1, p1, Lxjp/zb7;->s:Ljava/util/List;",
          "    sget-object v1, Lxjp/s29;->d:Lxjp/s29;\n\n"
          "    invoke-static {v1}, Ljava/util/Collections;->singletonList(Ljava/lang/Object;)Ljava/util/List;\n\n"
          "    move-result-object v1")
 .save())

# E4 -- ImageFs install task (un5.e): wait for the package, then re-check
(Method("smali/xjp/un5.smali",
        "e(Lxjp/dc9;Lkotlin/jvm/functions/Function4;Lkotlin/coroutines/jvm/internal/ContinuationImpl;)Ljava/lang/Object;")
 .insert_after("if-eqz v3, :cond_6",
               "    const/4 v3, 0x0\n\n    sput v3, Lxjp/bhfs;->retries:I")
 .replace("sget-object v2, Lxjp/b7d;->c:Lxjp/b7d;", "    sget-object v9, Lxjp/b7d;->c:Lxjp/b7d;")
 .replace("invoke-static {v2, v5, v3}, Lxjp/k08;->d(Lxjp/re6;Ljava/lang/Throwable;Lkotlin/jvm/functions/Function0;)V",
          "    invoke-static {v9, v5, v3}, Lxjp/k08;->d(Lxjp/re6;Ljava/lang/Throwable;Lkotlin/jvm/functions/Function0;)V")
 .replace("iget-object v0, v0, Lxjp/dc9;->b:Ljava/lang/String;",
          "    iget-object v6, v0, Lxjp/dc9;->b:Ljava/lang/String;")
 .replace("invoke-virtual {v4, v0}, Lxjp/vic;->Q(Ljava/lang/String;)V",
          "    invoke-virtual {v4, v6}, Lxjp/vic;->Q(Ljava/lang/String;)V\n\n"
          "    invoke-static {p0, v0}, Lxjp/bhfs;->waitPackages(Lxjp/un5;Lxjp/dc9;)Z\n\n"
          "    move-result v3\n\n"
          "    if-eqz v3, :cond_bh_fail\n\n"
          # re-run vic.B(dc9, true) from the LOCAL dc9/Function4 (v0/v8): on a
          # resumed call p1/p2 are null (sn5.invokeSuspend passes null, null)
          "    invoke-static {}, Lxjp/b67;->d()Lxjp/vic;\n\n"
          "    move-result-object v1\n\n"
          "    iput-object v0, v2, Lxjp/sn5;->a:Ljava/lang/Object;\n\n"
          "    iput-object v8, v2, Lxjp/sn5;->b:Ljava/lang/Object;\n\n"
          "    iput-object v1, v2, Lxjp/sn5;->c:Ljava/lang/Object;\n\n"
          "    const/4 v4, 0x1\n\n"
          "    iput v4, v2, Lxjp/sn5;->x:I\n\n"
          "    invoke-virtual {v1, v0, v4, v2}, Lxjp/vic;->B(Lxjp/dc9;ZLkotlin/coroutines/jvm/internal/ContinuationImpl;)Ljava/lang/Object;\n\n"
          "    move-result-object v4\n\n"
          "    if-ne v4, v10, :cond_bh_now\n\n"
          "    return-object v10\n\n"
          "    :cond_bh_now\n"
          "    move-object v3, v4\n\n"
          "    move-object v4, v1\n\n"
          "    move-object v1, v3\n\n"
          "    goto :goto_1\n\n"
          "    :cond_bh_fail")
 .save())

# E5a -- Component Manager: register sp_bh_injected_components on every start
(Method("smali/xjp/vic.smali",
        "<init>(Landroid/app/Application;Lxjp/t39;Lxjp/s7d;Lxjp/pc1;Lxjp/c8d;Lxjp/c8d;Lxjp/p8d;Lxjp/yr4;)V")
 .insert_before("iget-object p1, p0, Lxjp/vic;->x:Ljava/util/concurrent/atomic/AtomicBoolean;",
                "    invoke-static {p0}, Lxjp/bhinj;->load(Lxjp/vic;)V")
 .save())

# E5b -- picker merge at the getComponentList fetcher's success exit (r48.c);
# the type is stashed on the continuation because resume re-enters with 0
field_add("smali/xjp/m48.smali", ".field public d:I", "\n.field public e:I")
(Method("smali/xjp/r48.smali", "c(IIILkotlin/coroutines/jvm/internal/ContinuationImpl;)Ljava/lang/Object;")
 .insert_before("iput-object v12, v6, Lxjp/m48;->a:Lxjp/g2a;",
                "    move/from16 v2, p1\n\n    iput v2, v6, Lxjp/m48;->e:I")
 .insert_after(":goto_2", "    iget v14, v6, Lxjp/m48;->e:I")
 .insert_after(":cond_9",
               "    invoke-static {v2, v14}, Lxjp/bhpick;->merge(Ljava/util/ArrayList;I)Ljava/util/ArrayList;\n\n"
               "    move-result-object v2")
 .save())

# E6 -- telemetry: device-performance session summaries -> loopback (dropped)
m = Method("smali/xjp/e2.smali", "invokeSuspend(Ljava/lang/Object;)Ljava/lang/Object;")
for host in ("landscape-api-beta.vgabc.com", "statistic-gamehub-api.vgabc.com",
             "dev2-gamehub-api.vgabc.com"):
    m.replace(f'const-string v1, "https://{host}/events/v3/device-performance-session-summary"',
              f'    const-string v1, "{LOOPBACK}device-performance-session-summary"')
m.save()

# E6 -- telemetry: game-extension events + task-center events (Nanjing gateway)
for rel, reg, path in (("smali/xjp/r36.smali", "v11", "game/mobile/v1/game-extension/events"),
                       ("smali/xjp/uf5.smali", "p2", "activity/mobile/v1/user/task-center/events")):
    p = os.path.join(ROOT, rel)
    lines = open(p, encoding="utf-8").read().split("\n")
    hits = [i for i, l in enumerate(lines) if l.strip().endswith(f'"{path}"') and l.strip().startswith("const-string")]
    if len(hits) != 1:
        sys.exit(f"EVENT ANCHOR {rel}: {len(hits)}")
    j = hits[0]
    k = next(i for i in range(j, j + 12) if lines[i].strip() == f"move-result-object {reg}")
    if "Lxjp/ce;->b(Ljava/lang/String;)Ljava/lang/String;" not in "\n".join(lines[j:k]):
        sys.exit(f"EVENT ANCHOR {rel}: ce.b not between")
    lines[k + 1:k + 1] = ["", f'    const-string {reg}, "{LOOPBACK}{path.split("/")[-2]}-events"']
    open(p, "w", encoding="utf-8").write("\n".join(lines))
    done.append(f"{rel} ({path})")

# PC-P1b -- device-performance reporter: no sampling / no start-up upload
(Method("smali/xjp/q22.smali", "a()V").prepend("    return-void").save())

# PC-P2 -- play-time heartbeat start/update/end -> loopback (failures are caught)
for rel, sig, reg, ep in (
        ("smali/xjp/fw.smali", "v(Ljava/lang/Object;)Ljava/lang/Object;", "v7", "start"),
        ("smali/xjp/g61.smali", "B(Ljava/lang/Object;)Ljava/lang/Object;", "v7", "update"),
        ("smali/xjp/aj2.smali", "invokeSuspend(Ljava/lang/Object;)Ljava/lang/Object;", "v4", "end")):
    (Method(rel, sig)
     .replace(f'const-string {reg}, "heartbeat/game/{ep}"',
              f'    const-string {reg}, "{LOOPBACK}heartbeat-{ep}"')
     .save())

# PC-P3 -- launch gate (heartbeat/game/start veto) always passes: return zo2(Unit)
(Method("smali/xjp/u6a.smali", "a(Ljava/lang/String;Lkotlin/coroutines/jvm/internal/ContinuationImpl;)Ljava/lang/Object;")
 .prepend("    sget-object v0, Lkotlin/Unit;->INSTANCE:Lkotlin/Unit;\n\n"
          "    new-instance v1, Lxjp/zo2;\n\n"
          "    invoke-direct {v1, v0}, Lxjp/zo2;-><init>(Ljava/lang/Object;)V\n\n"
          "    return-object v1")
 .save())

# PC-P4 -- BI event queue (game_launch_started, game_usage, game_session, ...)
(Method("smali/xjp/gg9.smali", "a(Lxjp/k13;)V").prepend("    return-void").save())

# PC-P5 -- Firebase events relayed to the host (both entry points)
(Method("smali/xjp/e20.smali", "b(Ljava/lang/String;[Lkotlin/Pair;)V").prepend("    return-void").save())
(Method("smali/xjp/e20.smali", "c(Ljava/lang/String;Ljava/util/List;)V").prepend("    return-void").save())

# E7 -- bootstrap identity: c79.i hard-codes artifactVersion == 200 (the host
# fills it from the installed versionCode); accept our versionCode (PLUGIN_VERSION)
(Method("smali/xjp/c79.smali", "i(Landroid/app/Application;)Lxjp/m69;")
 .replace("const-wide/16 v5, 0xc8", "    const-wide/16 v5, 0x%x" % PLUGIN_VERSION)
 .save())

# E8 -- never delete the (BannerHub fake) auth_token on an invalid-token reply:
# hy.b is the TokenRefreshPlugin's onTokenInvalid (DELETE FROM auth_token ...)
(Method("smali/xjp/hy.smali", "b(Lxjp/hna;)Ljava/lang/Object;")
 .prepend("    sget-object v0, Lkotlin/Unit;->INSTANCE:Lkotlin/Unit;\n\n    return-object v0")
 .save())

# E9 -- Nanjing/Gin gateway host (ce.a: api-international/cn-gamehub.xiaoji.com,
# dev mx520) -> Worker /v7g, which signs + forwards with a generic identity
# (vcontroller icons, game-compatibility snapshots, game-extension catalog,
# public config; task-center events are already looped back by E6).
_ce = Method("smali/xjp/ce.smali", "a()Ljava/lang/String;")
for _i in range(_ce.s, _ce.e):
    if _ce.lines[_i].strip() == ".locals 0":
        _ce.lines[_i] = "    .locals 1"
_ce.prepend(f'    const-string v0, "{GIN_HOST}"\n\n    return-object v0').save()

# helper classes -> classes2
for dp, dn, fn in os.walk(os.path.join(HELPERS, "smali_classes2")):
    for f in fn:
        if not f.endswith(".smali"):
            continue
        src = os.path.join(dp, f)
        rel = os.path.relpath(src, HELPERS)
        dst = os.path.join(ROOT, rel)
        if os.path.exists(dst):
            sys.exit(f"helper would overwrite an existing class: {rel}")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy(src, dst)
        done.append("+" + rel)

print("\n".join(done))
