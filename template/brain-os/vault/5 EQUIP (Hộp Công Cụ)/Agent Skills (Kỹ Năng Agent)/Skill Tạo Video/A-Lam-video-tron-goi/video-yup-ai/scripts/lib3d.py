"""blender -b --factory-startup -P lib3d.py -- <du-an> <canh> <shots|render>   (canh nam trong <du-an>/b3d/scenes.py)"""
import bpy, sys, os, math, random, json
from mathutils import Vector

A = sys.argv[sys.argv.index("--") + 1:]
PRJ, SC, MODE = A[0], A[1], A[2]
D = PRJ.replace("\\", "/").rstrip("/") + "/b3d"
DUR = json.load(open(PRJ + "/timeline.json"))[SC]
FPS, N = 24, round(DUR * 24)
random.seed(7)
pi, sin, cos = math.pi, math.sin, math.cos

bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene
S.render.engine = "BLENDER_EEVEE"
if hasattr(S.eevee, "taa_render_samples"):
    S.eevee.taa_render_samples = 16
S.render.resolution_x, S.render.resolution_y = 720, 1280
S.render.image_settings.file_format = "PNG"
S.view_settings.view_transform = "Standard"
S.view_settings.exposure = -.25
w = bpy.data.worlds.new("w")
S.world = w
w.use_nodes = True
bg = w.node_tree.nodes.get("Background") or w.node_tree.nodes.new("ShaderNodeBackground")
bg.inputs[0].default_value = (.006, .006, .009, 1)


def cl(x): return max(0., min(1., x))
def sm(a, b, x):
    x = cl((x - a) / (b - a)); return x * x * (3 - 2 * x)
def back(a, b, x):
    x = cl((x - a) / (b - a)); return 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2
def lerp(a, b, t): return a + (b - a) * t
def V(*a): return Vector(a)


def mat(c, metal=0., rough=.35, em=0.):
    m = bpy.data.materials.new("m")
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    if em:
        b.inputs["Emission Color"].default_value = (*c, 1)
        b.inputs["Emission Strength"].default_value = em
    return m


GOLD, RED, BLUE = mat((1, .55, .08), 1, .28, .22), mat((.85, .03, .03), 0, .3), mat((.03, .22, .9), 0, .25)
WHITE, DARK, STEEL = mat((.85, .85, .85), 0, .4), mat((.02, .02, .025), .4, .3), mat((.45, .47, .5), 1, .3)
GREY, GREEN = mat((.35, .35, .37), 0, .5), mat((.05, .6, .12), 0, .3)
ECYAN, EORG, EGRN, EMAG = mat((.03, .6, 1), em=1.2), mat((1, .22, .02), em=1.2), mat((.05, .9, .15), em=1.2), mat((1, .03, .4), em=1.2)


def fin(o, m, par=None, smooth=True):
    if m: o.data.materials.append(m)
    if smooth:
        for p in o.data.polygons: p.use_smooth = True
    if par: o.parent = par
    return o


def ob(): return bpy.context.object


def box(sx, sy, sz, m, loc=(0, 0, 0), bev=.05, par=None, seg=4):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = ob()
    o.data.transform(__import__("mathutils").Matrix.Diagonal((sx, sy, sz, 1)))
    if bev:
        b = o.modifiers.new("b", "BEVEL"); b.width = bev; b.segments = seg
    return fin(o, m, par, False)


def sph(r, m, loc=(0, 0, 0), sc=(1, 1, 1), par=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=r, location=loc)
    ob().scale = sc
    return fin(ob(), m, par)


def cyl(r, h, m, loc=(0, 0, 0), rot=(0, 0, 0), v=48, par=None, bev=.03):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, location=loc, rotation=rot, vertices=v)
    o = ob()
    if bev:
        b = o.modifiers.new("b", "BEVEL"); b.width = bev; b.segments = 3; b.limit_method = "ANGLE"
    return fin(o, m, par, False)


def cone(r, r2, h, m, loc=(0, 0, 0), rot=(0, 0, 0), par=None, v=40):
    bpy.ops.mesh.primitive_cone_add(radius1=r, radius2=r2, depth=h, location=loc, rotation=rot, vertices=v)
    return fin(ob(), m, par)


def tor(R, r, m, loc=(0, 0, 0), rot=(0, 0, 0), par=None):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, location=loc, rotation=rot, major_segments=64, minor_segments=16)
    return fin(ob(), m, par)


def emp(loc=(0, 0, 0)):
    o = bpy.data.objects.new("e", None)
    S.collection.objects.link(o)
    o.location = loc
    return o


def light(loc, e, c=(1, 1, 1), size=3, tgt=(0, 0, 0)):
    l = bpy.data.lights.new("l", "AREA")
    l.energy, l.color, l.size = e, c, size
    o = bpy.data.objects.new("l", l)
    S.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (V(*tgt) - V(*loc)).to_track_quat("-Z", "Y").to_euler()
    return o


cam = bpy.data.objects.new("c", bpy.data.cameras.new("c"))
S.collection.objects.link(cam)
S.camera = cam
cam.data.lens = 50


def look(loc, tgt=(0, 0, 0)):
    cam.location = loc
    cam.rotation_euler = (V(*tgt) - V(*loc)).to_track_quat("-Z", "Y").to_euler()


def rig():
    light((-3, -6, 4), 450, size=4)
    light((4.5, 1.5, 1), 500, (.1, .6, 1), 3)
    light((-4.5, 1.5, 0), 500, (1, .2, .08), 3)
    light((0, 3, 5), 300, size=3)


def phone(par=None):
    p = emp()
    box(1.7, .18, 3.4, STEEL, bev=.16, par=p)
    s = box(1.56, .04, 3.26, mat((.01, .03, .09), 0, .12, 0), (0, -.085, 0), .1, p)
    for x in (-.15, .15): pass
    box(.42, .03, .1, DARK, (0, -.115, 1.46), .045, p)
    return p, s


def wrench(m, par=None):
    e = emp()
    if par: e.parent = par
    box(.22, .12, 1.5, m, bev=.05, par=e)
    for s in (1, -1):
        for x in (-.2, .2): box(.17, .14, .42, m, (x, 0, s * .98), .05, e).rotation_euler = (0, -x * s * 1.1, 0)
        box(.5, .14, .24, m, (0, 0, s * .76), .06, e)
    return e


def gear(m, r=.4, par=None):
    e = emp()
    if par: e.parent = par
    tor(r * .75, r * .24, m, rot=(pi / 2, 0, 0), par=e)
    for k in range(8):
        a = k * pi / 4
        box(r * .3, r * .4, r * .34, m, (cos(a) * r, 0, sin(a) * r), .02, e, 2).rotation_euler = (0, -a + pi / 2, 0)
    return e


def db(m, par=None):
    e = emp()
    if par: e.parent = par
    for k in range(3): cyl(.42, .24, m, (0, 0, (k - 1) * .3), par=e, bev=.06)
    for k in (0, 1): cyl(.39, .04, WHITE, (0, 0, (k - .5) * .3), par=e, bev=0)
    return e


def put(o, l, r=None, s=None):
    o.location = l
    if r is not None: o.rotation_euler = r
    if s is not None: o.scale = (max(s, .0001),) * 3


AL = json.load(open(PRJ + "/align0.json", encoding="utf-8"))[SC]["w"]


def at(word, n=1):
    """giay (tu dau canh) luc doc toi tu do, lan thu n; khong phan biet hoa thuong, dau cau"""
    z = lambda w: "".join(c for c in w.lower() if c.isalnum())
    h = [t for w, t in AL if z(w) == z(word)]
    assert len(h) >= n, f"canh {SC} khong co tu '{word}' lan {n}: {[w for w, _ in AL]}"
    return .04 + h[n - 1]


exec(compile(open(D + "/scenes.py", encoding="utf-8").read(), "scenes.py", "exec"))
up, shots = globals()["s" + SC]()
if MODE == "shots":
    S.render.resolution_percentage = 50
    for i, t in enumerate(shots):
        up(t); bpy.context.view_layer.update()
        S.render.filepath = f"{D}/shot_{SC}_{i}.png"; bpy.ops.render.render(write_still=True)
else:
    os.makedirs(f"{D}/r{SC}", exist_ok=True)
    for f in range(N):
        S.render.filepath = f"{D}/r{SC}/{f:04d}.png"
        if os.path.exists(S.render.filepath): continue
        up(f / FPS); bpy.context.view_layer.update(); bpy.ops.render.render(write_still=True)
print("SCENE-OK", SC, N)
