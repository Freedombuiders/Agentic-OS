# Video "Yup phan tich doi thu" - canh 3D. Moi ham s<NN>() tra ve (up(t), [moc xem thu]).
YEL = mat((1, .75, .05), em=1.1)
PAPER = mat((.92, .92, .9), 0, .45)
INK = mat((.15, .15, .18), 0, .5)


def card(m, w=1.0, h=1.3, par=None):
    """the prompt / bai dang: the trang vien sang, vai dong chu xam"""
    e = emp()
    if par: e.parent = par
    box(w, .06, h, PAPER, bev=.06, par=e)
    box(w * 1.06, .03, h * 1.05, m, (0, .03, 0), .07, e)
    box(w * .8, .02, h * .18, m, (0, -.04, h * .32), .03, e)
    for k in range(3): box(w * (.7 - k * .12), .02, .06, GREY, (-k * .04, -.04, h * (.08 - k * .14)), .01, e)
    return e


def bubble(m, par=None):
    """bong bong binh luan"""
    e = emp()
    if par: e.parent = par
    box(2.4, .3, 1.3, m, bev=.3, par=e)
    cone(.32, 0, .6, m, (-.6, 0, -.8), (0, -.5, 0), e)
    for x in (-.6, 0, .6): sph(.15, WHITE, (x, -.18, 0), (1, .4, 1), e)
    return e


def heart(m, par=None):
    e = emp()
    if par: e.parent = par
    for x in (-.17, .17): sph(.22, m, (x, 0, .07), (1, .6, 1), e)
    cone(.3, 0, .45, m, (0, 0, -.18), (pi, 0, 0), e).scale = (1, .55, 1)
    return e


def tag(m, par=None):
    """the gia"""
    e = emp()
    if par: e.parent = par
    box(1.1, .1, .7, m, bev=.08, par=e)
    box(.5, .1, .5, m, (-.55, 0, 0), .05, e).rotation_euler = (0, pi / 4, 0)
    cyl(.07, .14, DARK, (-.6, 0, 0), (pi / 2, 0, 0), par=e, bev=0)
    for k in range(2): box(.55 - k * .15, .03, .08, WHITE, (.12, -.06, .12 - k * .22), .02, e)
    return e


def gift(par=None):
    e = emp()
    if par: e.parent = par
    box(.8, .8, .65, mat((.85, .1, .35), 0, .3), bev=.04, par=e)
    box(.9, .9, .18, mat((.95, .2, .45), 0, .3), (0, 0, .38), .04, e)
    box(.14, .92, .85, YEL, (0, 0, .05), .02, e); box(.92, .14, .85, YEL, (0, 0, .05), .02, e)
    for s in (-1, 1): tor(.16, .05, YEL, (s * .15, 0, .58), (0, s * .6, 0), e)
    return e


def star(m, r=.45, par=None):
    e = emp()
    if par: e.parent = par
    sph(r * .45, m, sc=(1, .5, 1), par=e)
    for k in range(5):
        a = k * 2 * pi / 5
        cone(r * .32, 0, r * .8, m, (sin(a) * r * .45, 0, cos(a) * r * .45), (0, a, 0), e).scale = (1, .45, 1)
    return e


def check(m, par=None):
    e = emp()
    if par: e.parent = par
    box(.13, .08, .32, m, (-.12, 0, -.06), .03, e).rotation_euler = (0, -.7, 0)
    box(.13, .08, .6, m, (.1, 0, .06), .03, e).rotation_euler = (0, .6, 0)
    return e


def snail(par=None):
    e = emp()
    if par: e.parent = par
    sk = mat((.55, .75, .35), 0, .5)
    sph(.4, sk, (0, 0, .2), (2.3, .9, .45), e)
    sph(.22, sk, (-.85, 0, .5), (.9, .9, 1.1), e)
    for x in (-.95, -.75):
        cyl(.025, .35, sk, (x, 0, .8), (0, (x + .85) * 2, 0), 12, e, 0); sph(.06, DARK, (x + (x + .85) * .35, 0, .97), par=e)
    sh = mat((.75, .4, .15), 0, .35)
    tor(.42, .2, sh, (.2, 0, .75), (pi / 2, 0, 0), e); tor(.2, .14, sh, (.2, -.05, .75), (pi / 2, 0, 0), e); sph(.12, sh, (.2, -.1, .75), par=e)
    pk = box(.55, .5, .45, mat((.7, .5, .3), 0, .7), (.25, 0, 1.4), .03, e)
    box(.57, .1, .47, mat((.85, .8, .6), 0, .6), (.25, 0, 1.4), .01, e)
    return e


# ---------------------------------------------------------------- 02: 3 prompt bay xuong o binh luan
def s02():
    rig()
    C = [card(m) for m in (ECYAN, EORG, EGRN)]
    bub = bubble(mat((.05, .35, .95), .1, .25, .35))
    T0 = at("3"); TD = at("dưới"); TL = at("lấy")
    home = [V(-1.15, 0, .9), V(0, -.3, 1.25), V(1.15, 0, .9)]

    def up(t):
        look((sin(t * .5) * .8, -10.5 + t * .2, .3), (0, 0, 0))
        put(bub, (0, 0, -1.7), (0, 0, sin(t * 2) * .05), back(TD - .3, TD + .2, t) * (1 + .15 * max(0, 1 - abs(t - TL) * 4)) if t > TD - .3 else 0)
        for k, c in enumerate(C):
            T = T0 + k * .25; q = sm(TD + k * .15, TD + .6 + k * .15, t)
            p = home[k] + V(0, 0, .1 * sin(t * 3 + k))
            p = p.lerp(V(-.6 + k * .6, -.3, -1.6), q)
            put(c, p, (0, (k - 1) * .2 * (1 - q), sin(t * 2 + k) * .25 * (1 - q)), back(T, T + .4, t) * (1 - .7 * q) if t > T else 0)
    return up, [T0 + .8, TD + .3, TD + .9, TL + .3]


# ---------------------------------------------------------------- 03: nam cham hut bai dang, gia, uu dai
def s03():
    rig()
    mg = emp((0, 0, 1.5))
    for s in (-1, 1): box(.42, .42, 1.1, RED, (s * .6, 0, -.35), .06, mg); box(.44, .44, .3, STEEL, (s * .6, 0, -1.0), .04, mg)
    tor(.6, .21, RED, (0, 0, .2), (pi / 2, 0, 0), mg)
    TP = at("5"); TG = at("giá"); TU = at("ưu")
    posts = [card(mat((.95, .3, .5), em=1), .7, .9) for _ in range(5)]
    for p in posts:
        h = heart(mat((1, .1, .3), em=1), p); h.location = (0, -.1, -.15); h.scale = (.4,) * 3
    tg = tag(GOLD); gf = gift()
    it = [(p, V(-1.6 + .8 * k, -.4, -1.2 - .5 * (k % 2)), TP + k * .12, V(-.9 + .45 * k, -.3, .35 + .12 * (k % 2))) for k, p in enumerate(posts)]
    it += [(tg, V(-1.3, -.4, -2.4), TG, V(-.6, -.6, -.5)), (gf, V(1.3, -.4, -2.4), TU, V(.6, -.6, -.55))]
    sp = [box(.04, .04, .4, ECYAN, bev=0) for _ in range(14)]

    def up(t):
        look((sin(t * .4) * .9, -10.5 + t * .2, .2), (0, 0, 0))
        put(mg, (0, 0, 1.6 + .05 * sin(t * 30) * sm(TP - .2, TP, t)), (0, 0, 0), back(0, .45, t))
        for o, a, T, b in it:
            q = sm(T, T + .55, t)
            put(o, a.lerp(b, q) + V(0, 0, .06 * sin(t * 3 + T)), (0, (1 - q) * sin(t * 4 + T) * .4, (1 - q) * 1.5), (.85 if o in (tg, gf) else .9) * back(T - .5, T - .1, t) if t > T - .5 else 0)
        for k, s in enumerate(sp):
            u = (t * 1.6 + k / 14) % 1; a = k * 2.4
            put(s, (cos(a) * 1.6 * (1 - u), -.2, .9 - 2.2 * (1 - u)), (0, -a, 0), sm(TP - .4, TP, t) * (1 - u))
    return up, [.8, TP + .5, TG + .5, TU + .7]


# ---------------------------------------------------------------- 04: kinh lup soi khen/che, bia ngam tep khach
def s04():
    rig()
    lp = emp()
    tor(.85, .12, GOLD, (0, 0, 0), (pi / 2, 0, 0), lp)
    cyl(.82, .04, mat((.6, .85, 1), 0, .05, .25), rot=(pi / 2, 0, 0), par=lp, bev=0)
    cyl(.13, 1.3, DARK, (.9, 0, -.9), (0, pi / 4, 0), par=lp)
    TK = at("khen"); TC = at("chê"); TN = at("nhắm")
    up_ = emp(); cone(.45, 0, .7, EGRN, (0, 0, .25), par=up_); box(.35, .2, .55, EGRN, (0, 0, -.3), .05, up_)
    dn = emp(); cone(.45, 0, .7, EMAG, (0, 0, -.25), (pi, 0, 0), dn); box(.35, .2, .55, EMAG, (0, 0, .3), .05, dn)
    tg = emp()
    for k, m in enumerate((EORG, WHITE, EORG, WHITE)): cyl(1.0 - k * .23, .1 + k * .03, m, (0, -k * .02, 0), (pi / 2, 0, 0), par=tg, bev=0)
    ar = emp(); cyl(.05, 1.6, STEEL, (0, 0, 0), (pi / 2, 0, 0), par=ar); cone(.12, 0, .3, STEEL, (0, .9, 0), (-pi / 2, 0, 0), ar)
    for k in range(3): box(.03, .35, .2, ECYAN, (cos(k * 2.1) * .12, -.75, sin(k * 2.1) * .12), 0, ar).rotation_euler = (0, -k * 2.1, 0)

    def up(t):
        look((sin(t * .4) * .7, -10.5 + t * .15, .3), (0, 0, .1))
        x = -.7 if t < (TK + TC) / 2 + .2 else .7
        lx = lerp(-1.5, x, sm(0, .6, t)) if t < TC else lerp(-.7, .7, sm(TC - .3, TC + .2, t))
        lz = -.6
        put(lp, (lx, -1.2, lz), (0, .2 * sin(t * 2), 0), back(0, .4, t) * (1 - sm(TN - .3, TN, t)))
        put(up_, (-.7, -.4, 1.4 + .08 * sin(t * 5)), (0, 0, sin(t * 3) * .3), back(TK - .1, TK + .3, t) * (1 - sm(TN - .3, TN, t)) if t > TK - .1 else 0)
        put(dn, (.7, -.4, 1.4 + .08 * sin(t * 5 + 1)), (0, 0, sin(t * 3 + 1) * .3), back(TC - .1, TC + .3, t) * (1 - sm(TN - .3, TN, t)) if t > TC - .1 else 0)
        put(tg, (0, 0, -.4), (0, 0, 0), back(TN - .5, TN, t) * 1.2 if t > TN - .5 else 0)
        f = sm(TN, TN + .35, t); put(ar, V(1.4, -6, 1.2).lerp(V(.12, -.85, -.35), f), (-.15, 0, .1), 1 if t > TN else 0)
    return up, [TK + .4, TC + .4, TN + .2, TN + 1.2]


# ---------------------------------------------------------------- 05: to bao cao 1 trang + 3 ngoi sao
def s05():
    rig()
    pg = emp(); box(1.9, .06, 2.6, PAPER, bev=.04, par=pg)
    box(1.5, .03, .22, EORG, (0, -.05, 1.0), .03, pg)
    rows = []
    for k in range(5):
        r = emp(); r.parent = pg
        for j, w_ in enumerate((.5, .45, .45)): box(w_, .03, .2, (ECYAN, GREY, GREY)[j], (-.5 + j * .52, 0, 0), .02, r)
        rows.append(r)
    TB = at("bảng"); T1 = at("1"); TS = at("điểm")
    st = [star(YEL) for _ in range(3)]

    def up(t):
        look((sin(t * .5) * .8, -10.5 + t * .2, .4), (0, 0, .2))
        put(pg, (0, 0, -.35 + .05 * sin(t * 2)), (0, 0, sin(t * .9) * .15 + (1 - sm(TB - .3, TB + .4, t)) * 3), back(TB - .3, TB + .2, t) if t > TB - .3 else 0)
        for k, r in enumerate(rows):
            T = TB + .3 + k * .22; q = sm(T, T + .3, t)
            put(r, V(2.5, -.6, .6 - k * .38).lerp(V(0, -.06, .6 - k * .38), q), s=1 if t > T else 0)
        for k, s in enumerate(st):
            T = TS + k * .25
            put(s, (-1.0 + k, -.6, 1.65 + .08 * sin(t * 4 + k)), (0, sin(t * 2 + k) * .3, 0), back(T, T + .35, t) * 1.1 if t > T else 0)
    return up, [TB + .4, T1 + .3, TS + .4, TS + 1.2]


# ---------------------------------------------------------------- 07: bang tick tung dong
def s07():
    rig()
    pg = emp(); box(2.6, .06, 3.0, PAPER, bev=.05, par=pg)
    words_ = [("đăng", ECYAN), ("bao", GOLD), ("khen", EGRN)]
    lines, ticks, icons = [], [], []
    for k, (w_, m) in enumerate(words_):
        z = .8 - k * .85
        icons.append(box(.45, .03, .45, m, (-.85, -.05, z), .08, pg))
        lines.append(box(1.05, .03, .14, GREY, (.0, -.05, z), .03, pg))
        ticks.append(check(EGRN))
    TT = [at(w) for w, _ in words_]
    hd = box(2.2, .03, .25, EORG, (0, -.05, 1.25), .03, pg)

    def up(t):
        look((sin(t * .5) * .7, -10.5 + t * .15, .2), (0, 0, 0))
        put(pg, (0, 0, -.2), (0, 0, sin(t * .8) * .12), back(0, .45, t))
        for k in range(3):
            T = TT[k]; lines[k].scale = (max(.001, sm(T - .2, T + .2, t)), 1, 1)
            put(ticks[k], (.85, -.4, .6 - k * .85), (0, 0, 0), back(T + .1, T + .45, t) * 1.4 if t > T + .1 else 0)
    return up, [.5, TT[0] + .5, TT[1] + .5, TT[2] + .7]


# ---------------------------------------------------------------- 08: gia tot sang loang loang, dich vu cham nhu oc sen
def s08():
    rig()
    tg = tag(GOLD); TG = at("giá"); TY = at("yếu"); TC = at("chậm")
    sn = snail()
    ring = tor(1.0, .04, EGRN, rot=(pi / 2, 0, 0))

    def up(t):
        look((sin(t * .4) * .6, -10.5 + t * .15, .4), (0, 0, .2))
        a = sm(TY - .2, TY + .4, t)
        put(tg, V(0, -.3, .5).lerp(V(-.6, -.3, 1.4), a), (0, 0, (1 - sm(TG, TG + .8, t)) * 6.28 + .15 * sin(t * 2)), back(TG - .4, TG, t) * lerp(1.6, 1.0, a) if t > TG - .4 else 0)
        put(ring, tg.location + V(0, .1, 0), (pi / 2, 0, 0), (1 + 2 * sm(TG, TG + .5, t)) * (1 - sm(TG + .3, TG + .5, t)) if t > TG else 0)
        put(sn, (lerp(1.0, .4, sm(TY, TC + 2, t)), -.3, -1.4 + .02 * sin(t * 3)), (0, 0, 0), back(TY, TY + .4, t) * 1.0 if t > TY else 0)
    return up, [TG + .3, TG + .9, TY + .6, TC + .4]


# ---------------------------------------------------------------- 09: ten lua cham khach vut qua oc sen
def s09():
    rig()
    sn = snail(); TN = at("nhanh"); TK = at("chăm")
    rk = emp()
    body = mat((.9, .9, .95), .3, .25)
    cyl(.35, 1.4, body, par=rk); cone(.35, 0, .6, EORG, (0, 0, 1.0), par=rk)
    sph(.13, ECYAN, (0, -.33, .25), (1, .4, 1), rk)
    for k in range(3): box(.06, .45, .5, EORG, (cos(k * 2.1) * .35, sin(k * 2.1) * .35, -.6), .02, rk).rotation_euler = (0, 0, k * 2.1)
    fl = cone(.25, 0, 1.0, YEL, (0, 0, -1.15), (pi, 0, 0), rk)
    hearts = [heart(mat((1, .2, .45), em=1.1)) for _ in range(6)]

    def up(t):
        look((sin(t * .5) * .6, -10.5, .3), (0, 0, .1))
        put(sn, (lerp(.7, .5, sm(0, 3, t)), -.3, -1.6), s=1.0)
        f = sm(TN - .4, TN + .6, t)
        put(rk, V(-.9, -.5, -2.6).lerp(V(-.2, -.5, 1.4), f) + V(.04 * sin(t * 40), 0, 0), (0, -.2, 0), back(TK - .2, TK + .2, t) * .95 if t > TK - .2 else 0)
        fl.scale = (1, 1, .6 + .6 * f + .2 * sin(t * 45))
        for k, h in enumerate(hearts):
            T = TN + .2 + k * .12; u = max(0, t - T)
            put(h, rk.location + V((k - 2.5) * .35 * min(1, u * 3), -.4, -.6 - u * 1.5), (0, 0, sin(t * 3 + k) * .3), .5 * back(T, T + .3, t) * (1 - sm(1.2, 1.8, u)) if t > T else 0)
    return up, [TK + .3, TN, TN + .5, TN + 1.2]


# ---------------------------------------------------------------- 10: dong ho cat 3 ngay -> dong ho bam gio 30 phut
def s10():
    rig()
    hg = emp(); gl = mat((.6, .85, 1), 0, .05, .2)
    cone(.75, .06, 1.1, gl, (0, 0, .6), (pi, 0, 0), hg); cone(.75, .06, 1.1, gl, (0, 0, -.6), par=hg)
    for z in (1.2, -1.2): cyl(.9, .15, mat((.45, .25, .1), 0, .5), (0, 0, z), par=hg)
    for x in (-.8, .8): cyl(.05, 2.4, mat((.45, .25, .1), 0, .5), (x, 0, 0), par=hg)
    sand = cone(.6, .05, .8, GOLD, (0, 0, .55), (pi, 0, 0), hg)
    sw = emp()
    cyl(1.0, .3, STEEL, rot=(pi / 2, 0, 0), par=sw); cyl(.9, .32, WHITE, rot=(pi / 2, 0, 0), par=sw, bev=0)
    cyl(.12, .3, STEEL, (0, 0, 1.15), par=sw); cyl(.25, .15, EORG, (0, 0, 1.35), par=sw)
    hand = emp((0, -.2, 0)); hand.parent = sw; box(.06, .05, .75, RED, (0, 0, .35), .02, hand)
    arc = tor(.7, .06, EGRN, (0, -.18, 0), (pi / 2, 0, 0), sw)
    TC = at("còn"); T3 = at("30")

    def up(t):
        look((sin(t * .5) * .6, -10.5 + t * .2, .3), (0, 0, .1))
        sw_ = sm(TC - .3, TC + .2, t)
        put(hg, (0, 0, .2 + .05 * sin(t * 2)), (0, sw_ * 1.5, sin(t * 1.2) * .2), back(0, .45, t) * (1 - sw_) * 1.1)
        sand.scale = (1, 1, max(.05, 1 - t * .25))
        put(sw, (0, 0, .2), (0, 0, sin(t * 1.5) * .15), back(TC, TC + .45, t) * 1.3 if t > TC else 0)
        hand.rotation_euler = (0, sm(T3, T3 + .6, t) * pi, 0)
        arc.scale = (max(.001, sm(T3, T3 + .6, t)),) * 3
    return up, [.6, TC - .2, TC + .4, T3 + .8]
