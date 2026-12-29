"""People of CityMind: clothes, hair and faces from a few interchangeable parts. The shader swings the limbs around the hips and the shoulders."""
import bmesh

from kit import BLACK, HAIR, PANTS, SHIRT, SKIN, WHITE, Model, ball, box, hexa, tube

NAVY, DENIM, ORANGE, GREY, SILVER = (0.012, 0.02, 0.05), (0.03, 0.05, 0.1), (0.85, 0.2, 0.015), (0.42, 0.42, 0.43), (0.6, 0.62, 0.64)
SNEAKER, LEATHER = (0.7, 0.7, 0.7), (0.09, 0.04, 0.02)
LIMBS = ((-1, 0.25, 1.0), (1, 0.5, 0.75))  # side, code of the leg, code of the arm


def scalp(at, r, line, back, squash=(0.99, 1.04, 1.18)):
    """Part of a sphere over the skull: open at the face below the hair line, ends at the neck."""
    bm = ball(r, at, squash, 14, 10)
    x0, y0, z0 = at
    gone = []
    for f in bm.faces:
        c = f.calc_center_median()
        if c.z < back or (c.y < y0 - r * 0.28 and c.z < line) or (abs(c.x) > r * 0.8 and c.y < y0 + 0.2 * r and c.z < z0 - r * 0.15):
            gone.append(f)
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    return bm


def person(name, height, hair="short", top="tee", legs="trousers", shoes=BLACK, hair_color=None, extras=()):
    m, k = Model(name), height / 1.76
    slim = legs in ("dress", "skirt") or "slim" in extras
    grow = 1.24 if height < 1.4 else 1.07
    p = lambda x, y, z: (x * k, y * k, z * k)
    b = lambda x, y, z, sx, sy, sz, *rest: box(x * k, y * k, z * k, sx * k, sy * k, sz * k, *rest)
    head = lambda x, y, z: (x * k * grow, (-0.005 + y * grow) * k, (1.635 + z * grow) * k)
    shoulder = 0.172 if slim else 0.198
    sleeve, fixed = {"officer": (NAVY, 0), "worker": (WHITE, SHIRT)}.get(top, (WHITE, SHIRT))

    for s, leg, arm in LIMBS:
        x = s * 0.09
        cloth, code = (NAVY, 0) if top == "officer" else (WHITE, PANTS)
        bare = legs in ("shorts", "skirt", "dress")
        m.add(tube(0.047 * k if bare else 0.056 * k, 0.42 * k, 7, p(x, 0, 0.28), tip=(0.056 if bare else 0.066) * k), WHITE if bare else cloth, SKIN if bare else code, leg, smooth=True)
        thigh = legs in ("skirt", "dress")
        m.add(tube((0.076 if legs == "shorts" else 0.066) * k, 0.42 * k, 7, p(x, 0, 0.69), tip=0.088 * k), WHITE if thigh else cloth, SKIN if thigh else code, leg, smooth=True)
        m.add(b(x, -0.045, 0.0, 0.1, 0.27, 0.035), (0.75, 0.75, 0.75) if shoes == SNEAKER else BLACK, v=leg)
        m.add(b(x, -0.04, 0.03, 0.095, 0.25, 0.075, 0.78), shoes, v=leg, bevel=0.012 * k)
        ax = s * (shoulder + 0.034)
        short = top in ("tee", "sport")
        m.add(tube((0.052 if short else 0.046) * k, 0.29 * k, 7, p(ax, 0, 1.275), tip=0.056 * k), sleeve, fixed, arm, smooth=True)
        m.add(ball(0.057 * k, p(ax, 0, 1.415), u=7, v=5), sleeve, fixed, arm, smooth=True)
        m.add(tube((0.032 if short else 0.04) * k, 0.3 * k, 7, p(ax, -0.004, 0.99), tip=(0.038 if short else 0.047) * k), WHITE if short else sleeve, SKIN if short else fixed, arm, smooth=True)
        m.add(ball(0.042 * k, p(ax, -0.006, 0.815), (0.72, 1, 1.25), 7, 5), WHITE, SKIN, arm, smooth=True)

    # Hips, skirt and the upper body
    if legs == "dress":
        m.add(tube(0.29 * k, 0.5 * k, 11, p(0, 0, 0.76), tip=0.13 * k), WHITE, SHIRT, smooth=True)
    elif legs == "skirt":
        m.add(tube(0.235 * k, 0.32 * k, 11, p(0, 0, 0.83), tip=0.135 * k), WHITE, PANTS, smooth=True)
    else:
        m.add(b(0, 0, 0.82, 0.31, 0.2, 0.16), NAVY if top == "officer" else WHITE, 0 if top == "officer" else PANTS, bevel=0.03 * k, smooth=True)
        m.add(b(0, 0, 0.955, 0.325, 0.21, 0.035), LEATHER)
    waist = 0.262 if slim else 0.32
    torso = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    m.add(hexa([p(a * waist / 2, c * 0.092, 0.965) for a, c in torso] + [p(a * shoulder, c * 0.1, 1.455) for a, c in torso]), *((NAVY, 0) if top == "officer" else (WHITE, SHIRT)), bevel=0.045 * k, segments=2, smooth=True)
    m.add(hexa([p(a * shoulder * 0.97, c * 0.088, 1.43) for a, c in torso] + [p(a * 0.062, c * 0.052 + 0.006, 1.512) for a, c in torso]), *((NAVY, 0) if top == "officer" else (WHITE, SHIRT)), bevel=0.02 * k, smooth=True)
    front = -0.108
    if top == "suit":
        m.add(hexa([p(-0.012, front, 1.16), p(0.012, front, 1.16), p(0.012, -0.08, 1.16), p(-0.012, -0.08, 1.16), p(-0.075, front, 1.455), p(0.075, front, 1.455), p(0.075, -0.08, 1.455), p(-0.075, -0.08, 1.455)]), (0.8, 0.8, 0.8))
        if slim:
            m.add(b(0, front - 0.004, 1.02, 0.012, 0.012, 0.14), (0.6, 0.6, 0.62))
        else:
            m.add(b(0, front - 0.004, 1.15, 0.045, 0.012, 0.27, 0.6), (0.3, 0.02, 0.03))
        m.add(b(0, 0, 0.8, 0.35 if not slim else 0.33, 0.24, 0.2, 0.92), WHITE, SHIRT, bevel=0.03 * k, smooth=True)
    if top == "coat":
        m.add(tube(0.215 * k, 0.5 * k, 10, p(0, 0, 0.75), tip=0.16 * k), WHITE, SHIRT, smooth=True)
        m.add(b(0, 0, 0.965, 0.32, 0.225, 0.05), LEATHER)
        for i in range(4):
            m.add(b(0.045, front - 0.002, 1.06 + i * 0.09, 0.022, 0.012, 0.022), (0.3, 0.2, 0.1))
        m.add(tube(0.085 * k, 0.07 * k, 9, p(0, 0.005, 1.475), tip=0.075 * k), (0.55, 0.5, 0.42), smooth=True)  # scarf
    if top == "hoodie":
        m.add(ball(0.12 * k, p(0, 0.075, 1.475), (1.1, 0.75, 0.62), 9, 6), WHITE, SHIRT, smooth=True)
        m.add(b(0, front + 0.004, 1.0, 0.2, 0.025, 0.12, 0.7, 1), WHITE, SHIRT)
        for s in (-1, 1):
            m.add(b(s * 0.035, front - 0.002, 1.3, 0.01, 0.01, 0.13), (0.8, 0.8, 0.8))
    if top == "sport":
        for s in (-1, 1):
            m.add(b(s * 0.115, front + 0.002, 1.0, 0.022, 0.014, 0.42), (0.8, 0.8, 0.8))
    if top == "worker":
        m.add(hexa([p(a * 0.17, c * 0.106, 0.98) for a, c in torso] + [p(a * 0.17, c * 0.112, 1.462) for a, c in torso]), ORANGE, bevel=0.03 * k)
        for z in (1.08, 1.24):
            m.add(b(0, 0, z, 0.352, 0.238, 0.035), SILVER)
    if top == "officer":
        m.add(b(0.07, front, 1.31, 0.035, 0.014, 0.045), (0.8, 0.55, 0.1))
        m.add(b(0, front, 1.3, 0.03, 0.012, 0.14), (0.01, 0.01, 0.012))
        m.add(b(-0.17, 0, 0.9, 0.05, 0.12, 0.09), BLACK)

    # Head: skull, ears, nose, eyes, brows and mouth. The face looks along -Y
    m.add(tube(0.047 * k, 0.12 * k, 7, p(0, 0.005, 1.515)), WHITE, SKIN, smooth=True)
    r = 0.105 * k * grow
    m.add(ball(r, head(0, 0, 0), (0.92, 1, 1.18), 12, 9), WHITE, SKIN, smooth=True)
    g = k * grow
    for s in (-1, 1):
        m.add(ball(0.021 * g, head(s * 0.097, 0.01, -0.005), (0.5, 1, 1.45), 6, 4), WHITE, SKIN, smooth=True)
        m.add(ball(0.0205 * g, head(s * 0.038, -0.0855, 0.016), (1.12, 0.62, 0.86), 8, 6), (0.85, 0.85, 0.84), smooth=True)
        m.add(ball(0.0115 * g, head(s * 0.037, -0.0955, 0.016), (1, 0.5, 1.12), 7, 5), (0.022, 0.014, 0.01), smooth=True)
        m.add(b_at(head(s * 0.04, -0.092, 0.05), 0.04 * g, 0.014 * g, 0.0075 * g), (0.03, 0.02, 0.015) if hair_color is None else hair_color, HAIR if hair_color is None else 0)
        if slim:
            m.add(b_at(head(s * 0.039, -0.094, 0.034), 0.046 * g, 0.014 * g, 0.005 * g), BLACK)
    m.add(hexa([head(*q) for q in ((-0.014, -0.115, -0.022), (0.014, -0.115, -0.022), (0.012, -0.085, -0.024), (-0.012, -0.085, -0.024), (-0.006, -0.1, 0.018), (0.006, -0.1, 0.018), (0.006, -0.085, 0.018), (-0.006, -0.085, 0.018))]), WHITE, SKIN, smooth=True)
    m.add(b_at(head(0, -0.0895, -0.054), 0.042 * g, 0.014 * g, 0.01 * g), (0.42, 0.06, 0.06) if slim else (0.3, 0.09, 0.07))

    # Hair
    tone, code = (WHITE, HAIR) if hair_color is None else (hair_color, 0)
    lock = lambda part, **o: m.add(part, tone, code, smooth=True, **o)
    top_of = lambda x, y, z: head(x, y, z)
    if hair in ("short", "part", "long", "bun", "pony", "bob", "tails"):
        lock(scalp(top_of(0, 0.006, 0.008), 0.112 * g, (1.63 + 0.075 * grow) * k, (1.63 - (0.03 if hair in ("short", "part") else 0.07) * grow) * k))
        lock(ball(0.066 * g, top_of(0.028 if hair == "part" else 0, -0.062, 0.096), (1.35, 0.72, 0.52), 9, 5))
    if hair == "short":
        for i in range(4):
            lock(ball(0.03 * g, top_of(-0.05 + i * 0.033, -0.078, 0.088 + 0.008 * (i % 2)), (0.9, 0.9, 0.8), 6, 4))
    if hair == "part":
        lock(ball(0.06 * g, top_of(-0.045, -0.035, 0.11), (1.1, 1.3, 0.5), 8, 5))
    if hair == "buzz":
        lock(scalp(top_of(0, 0.003, 0.004), 0.1085 * g, (1.63 + 0.07 * grow) * k, (1.63 - 0.02 * grow) * k))
    if hair == "curly":
        lock(scalp(top_of(0, 0.01, 0.01), 0.112 * g, (1.63 + 0.07 * grow) * k, (1.63 - 0.05 * grow) * k))
        for x, y, z in ((-0.06, -0.06, 0.09), (0, -0.078, 0.098), (0.06, -0.06, 0.09), (-0.085, 0, 0.075), (0.085, 0, 0.075), (-0.05, 0.03, 0.125), (0.05, 0.03, 0.125), (0, -0.02, 0.135), (-0.075, 0.07, 0.04), (0.075, 0.07, 0.04), (0, 0.1, 0.05), (0, 0.075, 0.105)):
            lock(ball(0.043 * g, top_of(x, y, z), u=6, v=4))
    if hair == "long":
        lock(b(0, 0.082, 1.33, 0.19, 0.075, 0.34, 1.0), bevel=0.028 * k)
        for s in (-1, 1):
            lock(tube(0.018 * k, 0.26 * k, 6, head(s * 0.092, -0.012, -0.075), tip=0.03 * k))
    if hair == "bun":
        lock(ball(0.05 * g, top_of(0, 0.075, 0.13), u=9, v=6))
    if hair == "pony":
        lock(ball(0.034 * g, top_of(0, 0.115, 0.075), u=7, v=5))
        lock(tube(0.013 * k, 0.27 * k, 7, head(0, 0.14, -0.06), tip=0.036 * k))
    if hair == "bob":
        lock(b(0, 0.055, 1.51, 0.215, 0.12, 0.17, 0.86), bevel=0.035 * k)
        for s in (-1, 1):
            lock(b_at(head(s * 0.095, -0.012, -0.045), 0.032 * g, 0.075 * g, 0.15 * g), bevel=0.012 * k)
    if hair == "tails":
        for s in (-1, 1):
            lock(ball(0.03 * g, top_of(s * 0.112, 0.03, 0.045), u=7, v=5))
            lock(tube(0.01 * g, 0.15 * g, 6, top_of(s * 0.13, 0.035, -0.04), tip=0.03 * g))
    if hair == "sides":  # an old man: bald on top, beard
        lock(scalp(top_of(0, 0.01, 0), 0.111 * g, (1.63 + 0.5) * k, (1.63 - 0.06) * k), )
        lock(ball(0.05 * g, top_of(0, -0.062, -0.085), (1.2, 0.75, 0.8), 8, 5))
    if hair == "cap":
        lock(scalp(top_of(0, 0.006, 0), 0.109 * g, 9, (1.63 - 0.05) * k))
        m.add(scalp(top_of(0, 0.002, 0.016), 0.117 * g, 0, (1.63 + 0.045) * k), WHITE, PANTS, smooth=True)
        m.add(b(0, -0.145, 1.672, 0.16, 0.12, 0.014, 0.9), WHITE, PANTS)
    if hair == "helmet":
        lock(scalp(top_of(0, 0.006, 0), 0.109 * g, 9, (1.63 - 0.05) * k))
        m.add(scalp(top_of(0, 0, 0.03), 0.124 * g, 0, (1.63 + 0.045) * k), (0.9, 0.55, 0.02), smooth=True)
        m.add(tube(0.146 * g, 0.012 * g, 14, top_of(0, -0.012, 0.05)), (0.9, 0.55, 0.02))
    if hair == "peak":
        lock(scalp(top_of(0, 0.006, 0), 0.109 * g, 9, (1.63 - 0.05) * k))
        m.add(tube(0.108 * g, 0.06 * g, 12, top_of(0, 0, 0.082)), (0.3, 0.01, 0.01), smooth=True)
        m.add(tube(0.112 * g, 0.05 * g, 12, top_of(0, -0.004, 0.13), tip=0.14 * g), NAVY, smooth=True)
        m.add(b(0, -0.12, 1.682, 0.15, 0.08, 0.012, 0.85), BLACK)
        m.add(b(0, -0.128, 1.735, 0.035, 0.016, 0.035), (0.8, 0.55, 0.1))

    # Things to carry
    if "backpack" in extras:
        m.add(b(0, 0.17, 1.0, 0.28, 0.16, 0.42, 0.86), (0.02, 0.1, 0.16), bevel=0.04 * k, smooth=True)
        m.add(b(0, 0.262, 1.04, 0.2, 0.04, 0.17, 0.9), (0.4, 0.12, 0.03), bevel=0.015 * k)
        for s in (-1, 1):
            m.add(b(s * 0.11, front + 0.002, 1.12, 0.035, 0.014, 0.33), (0.02, 0.1, 0.16))
    if "bag" in extras:
        m.add(b(0.245, 0.0, 0.8, 0.075, 0.24, 0.19, 0.9), LEATHER, v=0.75, bevel=0.015 * k)
        m.add(b(0.235, 0.0, 0.98, 0.014, 0.02, 0.44), LEATHER)
    if "case" in extras:
        m.add(b(0.235, 0.0, 0.5, 0.07, 0.36, 0.26), LEATHER, v=0.75, bevel=0.012 * k)
        m.add(b(0.235, 0.0, 0.76, 0.02, 0.1, 0.03), BLACK, v=0.75)
    if "phones" in extras:
        for s in (-1, 1):
            m.add(tube(0.034 * g, 0.026 * g, 9, head(s * 0.106, 0.008, 0.0), "X"), (0.02, 0.02, 0.022))
        for i in range(-2, 3):
            m.add(b_at(head(i * 0.043, 0.008, 0.137 - 0.0145 * i * i), 0.05 * g, 0.02 * g, 0.014 * g), (0.02, 0.02, 0.022))
    if "glasses" in extras:
        for s in (-1, 1):
            for dz in (-0.022, 0.02):
                m.add(b_at(head(s * 0.039, -0.104, 0.016 + dz), 0.058 * g, 0.006 * g, 0.005 * g), BLACK)
            for dx in (0.012, 0.066):
                m.add(b_at(head(s * dx, -0.103, 0.016), 0.005 * g, 0.006 * g, 0.044 * g), BLACK)
            m.add(b_at(head(s * 0.09, -0.05, 0.03), 0.006 * g, 0.11 * g, 0.007 * g), BLACK)
    return m.finish()


def b_at(at, sx, sy, sz):
    return box(at[0], at[1], at[2] - sz / 2, sx, sy, sz)


def person_far():
    """A few boxes with the same codes, for people who are only some pixels high."""
    m = Model("person_far")
    for s, leg, arm in LIMBS:
        m.add(box(s * 0.08, 0, 0.08, 0.13, 0.15, 0.8), WHITE, PANTS, leg)
        m.add(box(s * 0.08, -0.04, 0, 0.1, 0.25, 0.09), BLACK, v=leg)
        m.add(box(s * 0.225, 0, 0.92, 0.09, 0.1, 0.5), WHITE, SHIRT, arm)
        m.add(box(s * 0.225, 0, 0.8, 0.07, 0.08, 0.12), WHITE, SKIN, arm)
    m.add(box(0, 0, 0.88, 0.36, 0.2, 0.58), WHITE, SHIRT)
    m.add(box(0, -0.01, 1.46, 0.17, 0.19, 0.24), WHITE, SKIN)
    m.add(box(0, 0.03, 1.6, 0.2, 0.2, 0.16, 0.85), WHITE, HAIR)
    return m.finish()


def people():
    white = (0.55, 0.55, 0.56)
    return [
        person("person_man", 1.8, "short", "tee", shoes=SNEAKER),
        person("person_suit", 1.82, "part", "suit", extras=("case",)),
        person("person_hoodie", 1.78, "buzz", "hoodie", shoes=SNEAKER, extras=("phones",)),
        person("person_cap", 1.76, "cap", "tee", "shorts", SNEAKER),
        person("person_elder", 1.72, "sides", "coat", hair_color=white, extras=("glasses",)),
        person("person_woman", 1.68, "long", "tee", "dress", LEATHER),
        person("person_bun", 1.7, "bun", "suit", extras=("slim", "bag")),
        person("person_pony", 1.67, "pony", "sport", shoes=SNEAKER, extras=("slim",)),
        person("person_bob", 1.69, "bob", "coat", extras=("slim", "bag")),
        person("person_child", 1.25, "short", "tee", "shorts", SNEAKER),
        person("person_girl", 1.2, "tails", "tee", "skirt", SNEAKER),
        person("person_student", 1.74, "curly", "hoodie", shoes=SNEAKER, extras=("backpack",)),
        person("person_worker", 1.79, "helmet", "worker", shoes=LEATHER),
        person("person_officer", 1.82, "peak", "officer"),
        person_far(),
    ]
