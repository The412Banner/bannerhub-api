.class public final Lxjp/bhinj;
.super Ljava/lang/Object;
.source "bhinj-v7"

# BannerHub v7 (plugin 201-50): Component Manager injected-components loader.
# Port of the 6.3.1 -p4 hook. Called once from the registry manager
# constructor (vic.<init>, after the unified store is loaded). Reads the host's
# sp_bh_injected_components prefs through the plugin's own generic loader
# vic.v(prefs, Class, Function1). Each value must be the same JSON as a
# sp_winemu_unified_resources value in 7.0 (a serialized jhc:
# name/version/state/entry/category/isDep/isBase/depInfo). An entry is skipped
# when the registry already has that name+category Extracted or INSTALLED.

.implements Lkotlin/jvm/functions/Function1;


# instance fields
.field private final a:Lxjp/vic;


# direct methods
.method private constructor <init>(Lxjp/vic;)V
    .locals 0

    invoke-direct {p0}, Ljava/lang/Object;-><init>()V

    iput-object p1, p0, Lxjp/bhinj;->a:Lxjp/vic;

    return-void
.end method

.method public static load(Lxjp/vic;)V
    .locals 3

    :try_start_0
    new-instance v0, Lxjp/bhinj;

    invoke-direct {v0, p0}, Lxjp/bhinj;-><init>(Lxjp/vic;)V

    const-string v1, "sp_bh_injected_components"

    const-class v2, Lxjp/jhc;

    invoke-virtual {p0, v1, v2, v0}, Lxjp/vic;->v(Ljava/lang/String;Ljava/lang/Class;Lkotlin/jvm/functions/Function1;)V
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    goto :goto_0

    :catchall_0
    move-exception v0

    invoke-virtual {v0}, Ljava/lang/Throwable;->printStackTrace()V

    :goto_0
    return-void
.end method


# virtual methods
.method public invoke(Ljava/lang/Object;)Ljava/lang/Object;
    .locals 5

    const/4 v0, 0x0

    :try_start_0
    instance-of v1, p1, Lxjp/jhc;

    if-eqz v1, :cond_0

    check-cast p1, Lxjp/jhc;

    invoke-virtual {p1}, Lxjp/jhc;->g()Ljava/lang/String;

    move-result-object v1

    if-eqz v1, :cond_0

    invoke-virtual {p1}, Lxjp/jhc;->b()Lxjp/ra9;

    move-result-object v2

    if-eqz v2, :cond_0

    invoke-virtual {p1}, Lxjp/jhc;->f()Lxjp/es2;

    move-result-object v3

    if-eqz v3, :cond_0

    invoke-virtual {p1}, Lxjp/jhc;->i()Lxjp/y4a;

    move-result-object v3

    if-eqz v3, :cond_0

    invoke-virtual {p1}, Lxjp/jhc;->j()Ljava/lang/String;

    move-result-object v3

    if-eqz v3, :cond_0

    iget-object v3, p0, Lxjp/bhinj;->a:Lxjp/vic;

    invoke-virtual {v3, v1, v2}, Lxjp/vic;->i(Ljava/lang/String;Lxjp/ra9;)Lxjp/jhc;

    move-result-object v3

    if-eqz v3, :cond_1

    invoke-virtual {v3}, Lxjp/jhc;->i()Lxjp/y4a;

    move-result-object v3

    sget-object v4, Lxjp/y4a;->Extracted:Lxjp/y4a;

    if-eq v3, v4, :cond_0

    sget-object v4, Lxjp/y4a;->INSTALLED:Lxjp/y4a;

    if-eq v3, v4, :cond_0

    :cond_1
    return-object p1
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    move-exception v1

    invoke-virtual {v1}, Ljava/lang/Throwable;->printStackTrace()V

    :cond_0
    return-object v0
.end method
