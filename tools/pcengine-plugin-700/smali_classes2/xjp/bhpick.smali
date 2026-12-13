.class public final Lxjp/bhpick;
.super Ljava/lang/Object;
.source "bhpick-v7"

# BannerHub v7 (plugin 201-50): make Component Manager injections visible in
# every per-type component picker. Port of the 6.3.1 -p6 fetcher hook.
# Called from the single success exit of the catalog fetcher
# r48.c(type, page, pageSize) (simulator/v3/getComponentList), which all 10
# picker call sites reach through r48.b(). Appends registry rows of the
# requested type that are Extracted/INSTALLED and not already listed (by
# registry name or entry name). Translators (type 1) must pass the same
# es2.B() check r48.c applies to catalog rows. Never throws; on any problem
# the list is returned unchanged.


# direct methods
.method public static merge(Ljava/util/ArrayList;I)Ljava/util/ArrayList;
    .locals 10

    if-eqz p0, :cond_end

    if-lez p1, :cond_end

    :try_start_0
    invoke-static {}, Lxjp/b67;->d()Lxjp/vic;

    move-result-object v0

    if-eqz v0, :cond_end

    sget-object v1, Lxjp/ra9;->COMPONENT:Lxjp/ra9;

    invoke-virtual {v0, v1}, Lxjp/vic;->l(Lxjp/ra9;)Ljava/util/ArrayList;

    move-result-object v0

    if-eqz v0, :cond_end

    new-instance v1, Ljava/util/HashSet;

    invoke-direct {v1}, Ljava/util/HashSet;-><init>()V

    invoke-virtual {p0}, Ljava/util/ArrayList;->iterator()Ljava/util/Iterator;

    move-result-object v2

    :goto_names
    invoke-interface {v2}, Ljava/util/Iterator;->hasNext()Z

    move-result v3

    if-eqz v3, :cond_names_done

    invoke-interface {v2}, Ljava/util/Iterator;->next()Ljava/lang/Object;

    move-result-object v3

    instance-of v4, v3, Lxjp/es2;

    if-eqz v4, :goto_names

    check-cast v3, Lxjp/es2;

    invoke-virtual {v3}, Lxjp/es2;->p()Ljava/lang/String;

    move-result-object v3

    if-eqz v3, :goto_names

    invoke-virtual {v1, v3}, Ljava/util/HashSet;->add(Ljava/lang/Object;)Z

    goto :goto_names

    :cond_names_done
    invoke-virtual {v0}, Ljava/util/ArrayList;->iterator()Ljava/util/Iterator;

    move-result-object v2

    :goto_reg
    invoke-interface {v2}, Ljava/util/Iterator;->hasNext()Z

    move-result v3

    if-eqz v3, :cond_end

    invoke-interface {v2}, Ljava/util/Iterator;->next()Ljava/lang/Object;

    move-result-object v3

    instance-of v4, v3, Lxjp/jhc;

    if-eqz v4, :goto_reg

    check-cast v3, Lxjp/jhc;

    invoke-virtual {v3}, Lxjp/jhc;->i()Lxjp/y4a;

    move-result-object v4

    sget-object v5, Lxjp/y4a;->Extracted:Lxjp/y4a;

    if-eq v4, v5, :cond_state_ok

    sget-object v5, Lxjp/y4a;->INSTALLED:Lxjp/y4a;

    if-ne v4, v5, :goto_reg

    :cond_state_ok
    invoke-virtual {v3}, Lxjp/jhc;->f()Lxjp/es2;

    move-result-object v5

    if-eqz v5, :goto_reg

    invoke-virtual {v5}, Lxjp/es2;->u()Ljava/lang/Integer;

    move-result-object v6

    if-eqz v6, :goto_reg

    invoke-virtual {v6}, Ljava/lang/Integer;->intValue()I

    move-result v6

    if-ne v6, p1, :goto_reg

    const/4 v7, 0x1

    if-ne v6, v7, :cond_not_translator

    invoke-virtual {v5}, Lxjp/es2;->B()Z

    move-result v7

    if-eqz v7, :goto_reg

    :cond_not_translator
    invoke-virtual {v3}, Lxjp/jhc;->g()Ljava/lang/String;

    move-result-object v8

    if-eqz v8, :goto_reg

    invoke-virtual {v1, v8}, Ljava/util/HashSet;->contains(Ljava/lang/Object;)Z

    move-result v9

    if-nez v9, :goto_reg

    invoke-virtual {v5}, Lxjp/es2;->p()Ljava/lang/String;

    move-result-object v9

    if-eqz v9, :cond_add

    invoke-virtual {v1, v9}, Ljava/util/HashSet;->contains(Ljava/lang/Object;)Z

    move-result v9

    if-nez v9, :goto_reg

    :cond_add
    invoke-virtual {v5, v4}, Lxjp/es2;->F(Lxjp/y4a;)V

    invoke-virtual {v1, v8}, Ljava/util/HashSet;->add(Ljava/lang/Object;)Z

    invoke-virtual {p0, v5}, Ljava/util/ArrayList;->add(Ljava/lang/Object;)Z

    goto :goto_reg
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    :catchall_0
    move-exception v0

    invoke-virtual {v0}, Ljava/lang/Throwable;->printStackTrace()V

    :cond_end
    return-object p0
.end method
