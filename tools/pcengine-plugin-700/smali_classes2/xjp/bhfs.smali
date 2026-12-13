.class public final Lxjp/bhfs;
.super Ljava/lang/Object;
.source "bhfs-v7"

# BannerHub v7 (plugin 201-50): ImageFs install task wait/retry.
# Port of the 6.3.1 -p1 ru4.waitPackages fix. The "Install ImageFs" task
# (un5.e) checks the firmware package once and throws "ImageFs package
# invalid, please retry" if it is not ready yet, instead of waiting for the
# download that runs beside it. un5.e now calls waitPackages() after its
# reset; it polls the registry until ImageFs (and the task's container, when
# set) reach Downloaded/Extracted/INSTALLED (60 x 500 ms), then un5.e re-runs
# its check. At most 3 waits in a row; un5.e resets the counter on success.


# static fields
.field public static retries:I


# direct methods
.method public static isReady(Lxjp/vic;Lxjp/dc9;)Z
    .locals 3

    const/4 v0, 0x0

    if-eqz p0, :cond_no

    if-eqz p1, :cond_no

    invoke-virtual {p0, p1}, Lxjp/vic;->g(Lxjp/dc9;)Lxjp/jhc;

    move-result-object v1

    if-eqz v1, :cond_no

    invoke-virtual {v1}, Lxjp/jhc;->i()Lxjp/y4a;

    move-result-object v1

    sget-object v2, Lxjp/y4a;->Downloaded:Lxjp/y4a;

    if-eq v1, v2, :cond_yes

    sget-object v2, Lxjp/y4a;->Extracted:Lxjp/y4a;

    if-eq v1, v2, :cond_yes

    sget-object v2, Lxjp/y4a;->INSTALLED:Lxjp/y4a;

    if-eq v1, v2, :cond_yes

    :cond_no
    return v0

    :cond_yes
    const/4 v0, 0x1

    return v0
.end method

.method public static waitPackages(Lxjp/un5;Lxjp/dc9;)Z
    .locals 8

    const/4 v7, 0x0

    :try_start_0
    sget v0, Lxjp/bhfs;->retries:I

    const/4 v1, 0x3

    if-ge v0, v1, :cond_fail

    add-int/lit8 v0, v0, 0x1

    sput v0, Lxjp/bhfs;->retries:I

    invoke-static {}, Lxjp/b67;->d()Lxjp/vic;

    move-result-object v2

    const/4 v3, 0x0

    iget-object v4, p0, Lxjp/un5;->d:Lxjp/pc1;

    if-eqz v4, :cond_noctx

    iget-object v4, v4, Lxjp/pc1;->d:Ljava/lang/Object;

    instance-of v5, v4, Lxjp/aw9;

    if-eqz v5, :cond_noctx

    check-cast v4, Lxjp/aw9;

    iget-object v3, v4, Lxjp/aw9;->e:Lxjp/dc9;

    :cond_noctx
    const/4 v6, 0x0

    :goto_loop
    invoke-static {v2, p1}, Lxjp/bhfs;->isReady(Lxjp/vic;Lxjp/dc9;)Z

    move-result v0

    if-eqz v0, :cond_sleep

    if-eqz v3, :cond_ok

    invoke-static {v2, v3}, Lxjp/bhfs;->isReady(Lxjp/vic;Lxjp/dc9;)Z

    move-result v0

    if-nez v0, :cond_ok

    :cond_sleep
    const-wide/16 v4, 0x1f4

    invoke-static {v4, v5}, Ljava/lang/Thread;->sleep(J)V

    add-int/lit8 v6, v6, 0x1

    const/16 v0, 0x3c

    if-lt v6, v0, :goto_loop

    goto :cond_fail

    :cond_ok
    const/4 v7, 0x1
    :try_end_0
    .catchall {:try_start_0 .. :try_end_0} :catchall_0

    goto :cond_fail

    :catchall_0
    move-exception v0

    invoke-virtual {v0}, Ljava/lang/Throwable;->printStackTrace()V

    const/4 v7, 0x0

    :cond_fail
    return v7
.end method
