"""Membangun gedung Permata dan mengekspornya sebagai GLB terkompresi Draco.

Jalankan dari akar proyek:
  "C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" --background --factory-startup \
      --python assets-src/build_permata.py

Semua koordinat di berkas ini memakai sumbu three.js (Y ke atas, sudut 0 = +Z) dan
diubah ke sumbu Blender saat mesh dibuat. Ukuran harus sama dengan
src/components/permata/geometry.ts.
"""
import bpy, math, os, random
from mathutils import Vector as V

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
random.seed(16)

# --- ukuran utama -----------------------------------------------------------
GIRDLE_R, CROWN_R, BASE_R = 1.0, 0.62, 0.60
CROWN_Y, BASE_Y = 0.48, -0.66
MID_Y = -0.31           # permukaan lantai dua
FLOOR_T = 0.022
CORE = 0.23             # setengah lebar inti
STEP = math.pi / 4

PEACH = (0.86, 0.56, 0.38)
PEACH_LIGHT = (0.93, 0.68, 0.50)
WOOD = (0.72, 0.42, 0.25)
DARK = (0.035, 0.034, 0.036)
WHITE = (0.9, 0.88, 0.85)
BOOKS = [(0.62, 0.13, 0.11), (0.80, 0.33, 0.25), (0.86, 0.55, 0.45), (0.13, 0.36, 0.27),
         (0.30, 0.52, 0.38), (0.10, 0.33, 0.38), (0.88, 0.80, 0.66), (0.85, 0.72, 0.55),
         (0.55, 0.68, 0.62), (0.12, 0.17, 0.30), (0.80, 0.55, 0.20), (0.92, 0.89, 0.82)]


def polar(a, r, y):
    return V((math.sin(a) * r, y, math.cos(a) * r))


def corner(i, r, y):
    return polar(i * STEP, r, y)


class Mesh:
    """Kumpulan bidang datar; tiap bidang punya titik sendiri supaya sudutnya tajam."""

    def __init__(self):
        self.v, self.f, self.c, self.uv = [], [], [], []
        self.origin = V((0, 0, 0))

    def face(self, pts, color=(1, 1, 1), out=None, uv=None):
        pts = [V(p) for p in pts]
        if out is not None:
            n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
            if n.dot(out) < 0:
                pts.reverse()
                if uv:
                    uv = list(reversed(uv))
        k = len(self.v)
        self.v += pts
        self.f.append(range(k, k + len(pts)))
        self.c += [color] * len(pts)
        self.uv += uv or [(0, 0)] * len(pts)

    def box(self, center, x, y, z, size, color, skip=""):
        """x,y,z = arah sumbu; size = ukuran penuh; skip = sisi yang tidak terlihat."""
        c, h = V(center), [s / 2 for s in size]
        ax = [V(x), V(y), V(z)]
        for i, names in enumerate(("xX", "yY", "zZ")):
            a, b = ax[(i + 1) % 3] * h[(i + 1) % 3], ax[(i + 2) % 3] * h[(i + 2) % 3]
            for sign, name in ((-1, names[0]), (1, names[1])):
                if name in skip:
                    continue
                n = ax[i] * sign
                o = c + n * h[i]
                self.face([o - a - b, o + a - b, o + a + b, o - a + b], color, n)

    def bar(self, p, q, w, d, out, color=(1, 1, 1), seg=1, extend=0.0, caps=True):
        """Batang persegi dari p ke q; out = arah kedalaman d."""
        p, q = V(p), V(q)
        t = (q - p).normalized()
        p, q = p - t * extend, q + t * extend
        s = t.cross(V(out)).normalized()
        n = s.cross(t).normalized()
        ring = [s * w / 2 + n * d / 2, s * -w / 2 + n * d / 2, s * -w / 2 - n * d / 2, s * w / 2 - n * d / 2]
        for k in range(seg):
            a, b = p.lerp(q, k / seg), p.lerp(q, (k + 1) / seg)
            for i in range(4):
                r0, r1 = ring[i], ring[(i + 1) % 4]
                self.face([a + r0, a + r1, b + r1, b + r0], color, r0 + r1)
        if caps:
            self.face([p + r for r in ring], color, -t)
            self.face([q + r for r in ring], color, t)

    def slab(self, r, y, t, color, rings=6, div=4, underside=True):
        """Lantai segi delapan yang cukup rapat untuk menyimpan cahaya per titik."""
        def pt(ri, s, yy):
            i, f = divmod(s, div)
            return corner(i, r, 0).lerp(corner(i + 1, r, 0), f / div) * (ri / rings) + V((0, yy, 0))
        for yy, up in ((y, 1), (y - t, -1)):
            if up < 0 and not underside:
                continue
            for s in range(8 * div):
                for k in range(rings):
                    q = [pt(k, s, yy), pt(k + 1, s, yy), pt(k + 1, s + 1, yy)]
                    if k:
                        q.append(pt(k, s + 1, yy))
                    self.face(q, color, (0, up, 0))
        for s in range(8 * div):
            a, b = pt(rings, s, y), pt(rings, s + 1, y)
            self.face([a, b, b - V((0, t, 0)), a - V((0, t, 0))], color, (a.x + b.x, 0, a.z + b.z))

    def sphere(self, c, r, color, seg=12, rows=8):
        def p(i, j):
            th, ph = math.pi * j / rows, 2 * math.pi * i / seg
            return V((math.sin(th) * math.sin(ph), math.cos(th), math.sin(th) * math.cos(ph)))
        for j in range(rows):
            for i in range(seg):
                q = [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)]
                if j == 0:
                    q = q[:3]
                elif j == rows - 1:
                    q = [q[0], q[1], q[3]]
                self.face([V(c) + n * r for n in q], color, sum(q, V((0, 0, 0))))

    def build(self, name, parent=None, uv=False):
        # faset berporos di tengahnya sendiri: urutan gambar kaca dan animasi bergantung padanya
        o = self.origin
        me = bpy.data.meshes.new(name)
        me.from_pydata([(p.x - o.x, o.z - p.z, p.y - o.y) for p in self.v], [], [list(f) for f in self.f])
        if not uv:
            at = me.color_attributes.new("albedo", "FLOAT_COLOR", "CORNER")
            for i, c in enumerate(self.c):
                at.data[i].color = (*c, 1)
        else:
            layer = me.uv_layers.new(name="UVMap")
            for i, u in enumerate(self.uv):
                layer.data[i].uv = (u[0], 1 - u[1])  # glTF membalik V saat ekspor
        me.validate()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        ob.location = (o.x, -o.z, o.y)
        ob.parent = parent
        return ob


def panel(points, inset):
    """Bidang faset. uv.y = 0 di tepi dan 1 di tengah, dipakai untuk memekatkan tepi kaca."""
    m = Mesh()
    n = len(points)
    mid = m.origin = sum(points, V((0, 0, 0))) / n
    normal = (points[1] - points[0]).cross(points[2] - points[0]).normalized()
    inner = []
    for i in range(n):
        p, a, b = points[i], (points[i - 1] - points[i]).normalized(), (points[(i + 1) % n] - points[i]).normalized()
        half = math.acos(max(-1, min(1, a.dot(b)))) / 2
        inner.append(p + (a + b).normalized() * inset / math.sin(half))
    out = V((mid.x, 0, mid.z))
    if normal.dot(out) < 0:
        normal = -normal
    for i in range(n):
        j = (i + 1) % n
        m.face([points[i], points[j], inner[j], inner[i]], out=normal, uv=[(0, 0), (1, 0), (1, 1), (0, 1)])
    m.face(inner, out=normal, uv=[(0.5, 1)] * n)
    return m


# --- adegan ------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def empty(name):
    ob = bpy.data.objects.new(name, None)
    scene.collection.objects.link(ob)
    return ob


L_ROOF, L_SHELL, L_LIB = empty("layer_roof"), empty("layer_shell"), empty("layer_library")
frame_s, frame_r, rglass, rlight, strip = Mesh(), Mesh(), Mesh(), Mesh(), Mesh()

for i in range(8):
    g0, g1 = corner(i, GIRDLE_R, 0), corner(i + 1, GIRDLE_R, 0)
    b0, b1 = corner(i, BASE_R, BASE_Y), corner(i + 1, BASE_R, BASE_Y)
    c0, c1 = corner(i, CROWN_R, CROWN_Y), corner(i + 1, CROWN_R, CROWN_Y)
    bm, cm = (b0 + b1) / 2, (c0 + c1) / 2
    face_out = polar((i + 0.5) * STEP, 1, 0)
    wall_n = (g1 - g0).cross(b0 - g0).normalized()
    if wall_n.dot(face_out) < 0:
        wall_n = -wall_n
    roof_n = (g1 - g0).cross(c0 - g0).normalized()
    if roof_n.dot(face_out) < 0:
        roof_n = -roof_n
    radial = polar(i * STEP, 1, 0)

    # rangka dinding: sudut, V di tiap bidang, sabuk, kaki
    frame_s.bar(g0, b0, 0.026, 0.028, radial, seg=6, extend=0.006)
    inset = wall_n * 0.002  # sedikit di luar kaca supaya rangka tetap gelap di atas warna status
    frame_s.bar(g0 + inset, bm + inset, 0.015, 0.015, wall_n, seg=6, caps=False)
    frame_s.bar(g1 + inset, bm + inset, 0.015, 0.015, wall_n, seg=6, caps=False)
    frame_s.bar(g0, g1, 0.028, 0.032, face_out, seg=6, extend=0.010)
    frame_s.bar(b0, b1, 0.024, 0.024, face_out, seg=4, extend=0.006)

    # rangka atap
    frame_r.bar(g0, c0, 0.019, 0.022, radial + V((0, 1, 0)), seg=5, extend=0.004)
    frame_r.bar(g0, cm, 0.021, 0.024, roof_n, seg=5)
    frame_r.bar(g1, cm, 0.021, 0.024, roof_n, seg=5)
    frame_r.bar(c0, c1, 0.022, 0.024, face_out, seg=3, extend=0.006)
    # garis panel surya: satu garis tengah dan tiga garis mendatar
    gm, lift = (g0 + g1) / 2, roof_n * 0.004
    frame_r.bar(gm + lift, cm + lift, 0.005, 0.006, roof_n, caps=False)
    for t in (0.22, 0.44, 0.66):
        frame_r.bar(g0.lerp(cm, t) + lift, g1.lerp(cm, t) + lift, 0.005, 0.006, roof_n, caps=False)

    rglass.face([g0, c0, cm], out=roof_n)
    rglass.face([g1, cm, c1], out=roof_n)
    rglass.face([V((0, CROWN_Y, 0)), c0, c1], out=V((0, 1, 0)))

    # strip lampu hangat di bawah sabuk dan di sisi dalam rusuk atap
    k = V((0, -0.030, 0))
    strip.bar(g0 * 0.965 + k, g1 * 0.965 + k, 0.013, 0.013, face_out, caps=False)
    a, b = g0.lerp(c0, 0.06), g0.lerp(c0, 0.96)
    ins = (radial + V((0, 0.8, 0))).normalized() * -0.018
    rlight.bar(a + ins, b + ins, 0.007, 0.007, radial, (1.0, 0.70, 0.42), caps=False)

    panel([g0, g1, b1, b0], 0.075).build(f"facet_{i + 1:02d}", L_SHELL, uv=True)
    panel([g0, g1, cm], 0.06).build(f"facet_{i + 9:02d}", L_ROOF, uv=True)

for i in range(4):
    frame_r.bar(corner(i, CROWN_R, CROWN_Y), corner(i + 4, CROWN_R, CROWN_Y), 0.014, 0.014, (0, 1, 0), caps=False)

# alas segi delapan dua tingkat
plinth = Mesh()
for r0, r1, y0, y1 in ((0.655, 0.655, BASE_Y - 0.004, BASE_Y - 0.026), (0.715, 0.735, BASE_Y - 0.026, BASE_Y - 0.085)):
    for i in range(8):
        a, b = corner(i, r0, y0), corner(i + 1, r0, y0)
        c, d = corner(i, r1, y1), corner(i + 1, r1, y1)
        plinth.face([a, b, d, c], out=polar((i + 0.5) * STEP, 1, 0))
        plinth.face([V((0, y0, 0)), a, b], out=(0, 1, 0))
for i in range(8):
    plinth.face([V((0, BASE_Y - 0.085, 0)), corner(i, 0.735, BASE_Y - 0.085), corner(i + 1, 0.735, BASE_Y - 0.085)], out=(0, -1, 0))

# --- perpustakaan ------------------------------------------------------------
inside, books, lamps = Mesh(), Mesh(), Mesh()
Y = V((0, 1, 0))
inside.slab(0.585, BASE_Y + 0.012, 0.014, PEACH, rings=5)
inside.slab(0.775, MID_Y, FLOOR_T, PEACH_LIGHT, rings=6)
CORE_TOP = 0.40

for side in range(4):
    a = side * math.pi / 2
    n, x = polar(a, 1, 0), polar(a + math.pi / 2, 1, 0)
    # dinding inti, dipecah supaya gradasi cahaya halus
    # baris titik tidak boleh jatuh di dalam lantai atau rak, karena cahayanya akan hitam
    ys = [BASE_Y + 0.016, BASE_Y + 0.29, MID_Y - FLOOR_T - 0.004, MID_Y + 0.004, MID_Y + 0.276, 0.02, 0.10, 0.19, 0.28, CORE_TOP]
    for j in range(len(ys) - 1):
        for k in range(4):
            u0, u1 = -CORE + 2 * CORE * k / 4, -CORE + 2 * CORE * (k + 1) / 4
            inside.face([n * CORE + x * u0 + Y * ys[j], n * CORE + x * u1 + Y * ys[j],
                         n * CORE + x * u1 + Y * ys[j + 1], n * CORE + x * u0 + Y * ys[j + 1]], PEACH_LIGHT, n)
    for floor in (BASE_Y + 0.012, MID_Y):
        width, depth, level, levels = 0.40, 0.055, 0.0520, 5
        face = n * (CORE + depth / 2)
        for s in (-1, 1):
            inside.box(face + x * s * width / 2 + Y * (floor + level * levels / 2 + 0.003), x, Y, n, (0.007, level * levels + 0.010, depth + 0.004), WOOD, "yz")
        for lv in range(levels + 1):
            inside.box(face + Y * (floor + 0.003 + lv * level), x, Y, n, (width - 0.011, 0.006, depth), WOOD, "xXz")
        for lv in range(levels):
            u = -width / 2 + 0.008
            y0 = floor + 0.006 + lv * level
            while u < width / 2 - 0.016:
                if random.random() < 0.05:
                    u += random.uniform(0.012, 0.03)
                    continue
                w = random.uniform(0.0095, 0.0175)
                h = random.uniform(0.030, 0.043)
                d = random.uniform(0.036, 0.046)
                col = random.choice(BOOKS)
                books.box(n * (CORE + 0.002 + d / 2) + x * (u + w / 2) + Y * (y0 + h / 2), x, Y, n, (w * 0.94, h, d), col, "yz")
                u += w
inside.face([V((sx * CORE, CORE_TOP, sz * CORE)) for sx, sz in ((-1, -1), (-1, 1), (1, 1), (1, -1))], PEACH_LIGHT, (0, 1, 0))


def chair(p, n, floor):
    """n = arah hadap kursi (menuju meja)."""
    x = n.cross(Y)
    p = p + Y * floor
    inside.box(p + Y * 0.044, x, Y, n, (0.040, 0.006, 0.040), PEACH, "")
    inside.box(p + Y * 0.072 - n * 0.019, x, Y, n, (0.040, 0.032, 0.005), PEACH, "")
    for sx in (-1, 1):
        inside.bar(p + x * sx * 0.017 - n * 0.018, p + x * sx * 0.017 - n * 0.018 + Y * 0.058, 0.004, 0.004, n, DARK, caps=False)
        inside.bar(p + x * sx * 0.017 + n * 0.017, p + x * sx * 0.017 + n * 0.017 + Y * 0.042, 0.004, 0.004, n, DARK, caps=False)


def desk(a, r, floor, laptops):
    n, x = polar(a, 1, 0), polar(a + math.pi / 2, 1, 0)
    c = n * r
    inside.box(c + Y * (floor + 0.080), x, Y, n, (0.200, 0.008, 0.085), WOOD)
    for sx in (-1, 1):
        for sz in (-1, 1):
            q = c + x * sx * 0.092 + n * sz * 0.036 + Y * floor
            inside.bar(q, q + Y * 0.077, 0.006, 0.006, n, DARK, caps=False)
    for sx in laptops:
        q = c + x * sx * 0.048 + Y * (floor + 0.086)
        inside.box(q, x, Y, n, (0.042, 0.003, 0.028), WHITE, "y")
        inside.box(q - n * 0.016 + Y * 0.015, x, Y, n, (0.042, 0.029, 0.003), WHITE, "y")
        chair(c + x * sx * 0.048 + n * 0.072, -n, floor)
    chair(c - n * 0.072 + x * 0.02, n, floor)


for k in range(8):
    desk((k + 0.5) * STEP, 0.435, BASE_Y + 0.012, (-1, 1) if k % 2 else (1,))
for q in range(4):
    for d in (31, 59):
        desk(math.radians(q * 90 + d), 0.585, MID_Y, (-1, 1) if d == 31 else (-1,))

lamp_points = []
for k in range(8):
    a = (k + 0.5) * STEP
    lamp_points.append((polar(a, 0.40, -0.435), MID_Y - FLOOR_T))
for q in range(4):
    for d, r, y in ((26, 0.56, -0.075), (64, 0.50, -0.035)):
        lamp_points.append((polar(math.radians(q * 90 + d), r, y), CROWN_Y - 0.01))
for p, top in lamp_points:
    # lampu lantai dua tergantung pada atap, jadi ikut lapis atap saat gedung dipisah
    upper = top > 0
    (rlight if upper else lamps).sphere(p, 0.026, (1.0, 0.96, 0.90))
    (rlight if upper else inside).bar(p + Y * 0.024, V((p.x, top, p.z)), 0.003, 0.003, (0, 0, 1), DARK, caps=False)

obs = {
    "frame": frame_s.build("frame", L_SHELL), "strip_light": strip.build("strip_light", L_SHELL),
    "plinth": plinth.build("plinth", L_SHELL),
    "frame_roof": frame_r.build("frame_roof", L_ROOF), "roof_glass": rglass.build("roof_glass", L_ROOF),
    "roof_light": rlight.build("roof_light", L_ROOF),
    "interior": inside.build("interior", L_LIB), "books": books.build("books", L_LIB), "lamps": lamps.build("lamps", L_LIB),
}

# --- cahaya per titik (Cycles, warna titik; tidak ada tekstur) ----------------


def material(name, color=None, emission=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    if emission:
        s = nt.nodes.new("ShaderNodeEmission")
        s.inputs[0].default_value, s.inputs[1].default_value = (*emission[0], 1), emission[1]
    else:
        s = nt.nodes.new("ShaderNodeBsdfDiffuse")
        if color:
            s.inputs[0].default_value = (*color, 1)
        else:
            at = nt.nodes.new("ShaderNodeAttribute")
            at.attribute_name = "albedo"
            nt.links.new(at.outputs["Color"], s.inputs[0])
    nt.links.new(s.outputs[0], out.inputs[0])
    return m


def b3(p):
    return (p.x, -p.z, p.y)


WARM = (1.0, 0.80, 0.62)
mats = {"albedo": material("albedo"), "metal": material("metal", (0.05, 0.05, 0.055)), "solar": material("solar", (0.10, 0.09, 0.085)),
        "glow": material("glow", emission=(WARM, 1.0))}
for name, ob in obs.items():
    key = "albedo" if name in ("interior", "books") else "glow" if name in ("lamps", "strip_light", "roof_light") else "metal"
    ob.data.materials.append(mats[key])
obs["roof_glass"].hide_render = True
for name in ("lamps", "strip_light", "roof_light"):
    obs[name].visible_shadow = False
for i in range(1, 17):
    ob = bpy.data.objects[f"facet_{i:02d}"]
    ob.data.materials.append(mats["solar"])
    ob.hide_render = i <= 8

lights = []
for p, _ in lamp_points:
    l = bpy.data.lights.new("lamp", "POINT")
    l.energy, l.color, l.shadow_soft_size = 0.75, WARM, 0.03
    o = bpy.data.objects.new("lamp", l)
    o.location = b3(p)
    lights.append(o)
for i in range(8):
    l = bpy.data.lights.new("strip", "AREA")
    l.shape, l.size, l.size_y, l.energy, l.color = "RECTANGLE", 0.7, 0.03, 2.3, WARM
    o = bpy.data.objects.new("strip", l)
    p = polar((i + 0.5) * STEP, 0.86, -0.06)
    o.location = b3(p)
    aim = V(b3(V((0, -0.12, 0)))) - V(b3(p))
    o.rotation_euler = aim.to_track_quat("-Z", "Y").to_euler()
    lights.append(o)
for o in lights:
    scene.collection.objects.link(o)
world = bpy.data.worlds.new("day")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (1.0, 0.95, 0.9, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
scene.world = world

scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 192
scene.cycles.max_bounces = 5
scene.render.bake.target = "VERTEX_COLORS"
scene.render.bake.use_clear = True


def bake(name, with_color):
    ob = obs[name]
    me = ob.data
    at = me.color_attributes.new("light", "FLOAT_COLOR", "CORNER")
    me.color_attributes.active_color = at
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    passes = {"DIRECT", "INDIRECT"} | ({"COLOR"} if with_color else set())
    bpy.ops.object.bake(type="DIFFUSE", pass_filter=passes)


def soften(c):
    """Terang berlebih dilandaikan pada kanal terbesar supaya warna hangatnya tidak bergeser ke kuning."""
    top = max(c)
    if top <= 0.62:
        return c
    new = 0.62 + 0.36 * (1 - math.exp(-(top - 0.62) / 0.6))
    return [v * new / top for v in c]


for name in ("interior", "books", "frame", "frame_roof"):
    bake(name, name in ("interior", "books"))

for name, ob in obs.items():
    me = ob.data
    src = me.color_attributes.get("light")
    if src:
        # rata-ratakan titik yang berimpit pada bidang searah supaya tidak berbintik
        acc = {}
        for poly in me.polygons:
            tag = tuple(round(c, 1) for c in poly.normal)
            alb = me.color_attributes["albedo"].data
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                key = (round(co.x, 4), round(co.y, 4), round(co.z, 4), tag, tuple(round(c, 3) for c in alb[li].color))
                acc.setdefault(key, []).append(li)
        # sudut yang terjepit benda lain tidak menerima cahaya; ambil dari sudut lain di bidang yang sama
        for poly in me.polygons:
            lum = {i: sum(src.data[i].color[:3]) for i in poly.loop_indices}
            best = max(lum, key=lum.get)
            for i, value in lum.items():
                if value < 0.3 * lum[best]:
                    src.data[i].color = [c * 0.45 for c in src.data[best].color[:3]] + [1]
        out = me.color_attributes.new("Color", "BYTE_COLOR", "CORNER")
        for key, ids in acc.items():
            mean = [sum(src.data[i].color[c] for i in ids) / len(ids) for c in range(3)]
            mean = soften(mean)
            if key[4][:3] == tuple(round(c, 3) for c in WHITE):  # layar laptop putih netral
                mean = [m * 0.35 + w * 0.65 for m, w in zip(mean, (0.95, 0.92, 0.88))]
            for i in ids:
                out.data[i].color = (*[min(1, max(0, c)) for c in mean], 1)
        me.color_attributes.remove(me.color_attributes["light"])
        me.color_attributes.active_color = me.color_attributes["Color"]
        me.color_attributes.render_color_index = me.color_attributes.active_color_index
    elif name == "roof_light":
        me.color_attributes["albedo"].name = "Color"
        me.color_attributes.active_color = me.color_attributes["Color"]
    while me.color_attributes.get("albedo"):
        me.color_attributes.remove(me.color_attributes["albedo"])
    me.shade_flat()

for poly in obs["lamps"].data.polygons:
    poly.use_smooth = True

bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "assets-src", "permata.blend"), compress=True)
for o in lights:
    bpy.data.objects.remove(o)
for ob in bpy.data.objects:
    if ob.type == "MESH":
        ob.data.materials.clear()

path = os.path.join(ROOT, "public", "models", "permata.glb")
bpy.ops.export_scene.gltf(
    filepath=path, export_format="GLB", export_yup=True, export_apply=True, export_normals=True,
    export_materials="NONE", export_vertex_color="ACTIVE", export_all_vertex_colors=False,
    export_active_vertex_color_when_no_material=True, export_animations=False, export_skins=False, export_morph=False,
    export_cameras=False, export_lights=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
    export_draco_position_quantization=11, export_draco_normal_quantization=5, export_draco_color_quantization=7,
    export_draco_texcoord_quantization=8,
)
tris = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == "MESH" for p in o.data.polygons)
print("PERMATA", tris, "segitiga,", round(os.path.getsize(path) / 1024, 1), "KB")
