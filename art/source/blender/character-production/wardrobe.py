"""Surface-following hoodie construction and layered high-top sneakers."""
from math import cos, pi, sin, tau

from mathutils import Vector
from mathutils.bvhtree import BVHTree


def finish(surface, line, mesh_part, cloth, rib, thread, orange, cream, sole, metal):
    attachments = []

    def front(x, z, gap=.002):
        hit, _, _, _ = surface.ray_cast(Vector((x, -.4, z)), Vector((0, 1, 0)), .4)
        if hit is None:
            raise RuntimeError(f"No garment surface at {x}, {z}")
        return hit + Vector((0, -gap, 0))

    # A fitted kangaroo pocket with thickness toward its centre and a
    # tapered boundary. Stitching and welt edges follow the same surface.
    verts, faces = [], []
    for row in range(9):
        v = row / 8
        for col in range(13):
            u = col / 12
            width = .137 - .042 * v
            x = (2 * u - 1) * width
            verts.append(front(x, .968 + .128 * v, .0018 + .010 * sin(pi*u) * sin(pi*v)))
            if row and col:
                i = row * 13 + col
                faces.append((i-14, i-13, i, i-1))
    pocket = mesh_part("Hoodie | tailored kangaroo pocket", verts, faces, cloth)
    attachments.append((pocket, "Chest"))
    for side in (-1, 1):
        welt = line("Hoodie | stitched pocket opening", [
            front(side * (.135 - .041 * j/7), .975 + .113*j/7, .004) for j in range(8)
        ], .00165, thread)
        attachments.append((welt, "Chest"))
    for z in (.945, .949):
        hem = line("Hoodie | triple-stitched hem", [front(x/100, z) for x in range(-12, 13, 4)], .0007, rib)
        attachments.append((hem, "Chest"))

    def shell(name, rings, material):
        count = 40
        vertices = [point(angle*tau/count, *ring) for ring in rings for angle in range(count)]
        faces = [tuple(reversed(range(count)))]
        for row in range(len(rings)-1):
            start = row * count
            for i in range(count):
                j = (i+1) % count
                faces.append((start+i, start+j, start+j+count, start+i+count))
        faces.append(tuple(range(len(vertices)-count, len(vertices))))
        shoe = mesh_part(name, vertices, faces, material)
        attachments.append((shoe, "Foot." + suffix))
        return BVHTree.FromPolygons(vertices, faces)

    for side, suffix in ((1, "L"), (-1, "R")):
        def point(t, width, length, center, z):
            y = center + length * sin(t)
            # The last widens towards the toe and turns outward slightly.
            taper = .86 - .20 * sin(t)
            x = side * (.176 - .18 * (y + .025)) + width * taper * cos(t)
            return (x, y, z)

        shell("Sneaker | rubber outsole", [(.074,.139,-.046,.002), (.078,.142,-.046,.006),
                                           (.076,.139,-.046,.015)], sole)
        shell("Sneaker | ivory midsole", [(.076,.139,-.046,.013), (.078,.141,-.046,.020),
                                          (.076,.137,-.046,.030), (.070,.128,-.046,.034)], cream)
        vamp = shell("Sneaker | leather upper", [(.071,.132,-.046,.026), (.070,.129,-.044,.036),
                                          (.063,.119,-.037,.056), (.055,.079,-.014,.081),
                                          (.051,.059,.017,.105), (.052,.055,.026,.127),
                                          (.049,.052,.027,.136)], cream)
        shell("Sneaker | orange heel counter", [(.069,.035,.056,.031), (.068,.033,.056,.040),
                                                (.065,.029,.056,.075), (.062,.026,.056,.086)], orange)
        for j in range(6):
            t = j / 5
            y = -.102 + .090*t
            x = side * (.176 - .18*(y+.025))
            lace = []
            for fraction in (-1, -.5, 0, .5, 1):
                point, _, _, _ = vamp.ray_cast(Vector((x+.026*fraction, y+.003*fraction, .18)),
                                               Vector((0,0,-1)), .18)
                if point is None:
                    raise RuntimeError("Lace sample missed the upper")
                lace.append(point + Vector((0,0,.0014)))
            cross = line("Sneaker | woven lace", lace, .0019, thread)
            attachments.append((cross, "Foot."+suffix))
        for sign in (-1,1):
            stripe = []
            for y, z in ((-.095,.042),(-.057,.053),(-.020,.067)):
                point, _, _, _ = vamp.ray_cast(Vector((side*.176+sign*.16,y,z)),
                                               Vector((-sign,0,0)), .20)
                if point is not None:
                    stripe.append(point + Vector((sign*.0015,0,0)))
            if len(stripe) == 3:
                accent = line("Sneaker | stitched side stripe", stripe, .0028, orange)
                attachments.append((accent, "Foot."+suffix))
    return attachments
