"""UV atlases and Cycles bakes that hand per-texel maps to the numpy painters."""
import bmesh
import bpy
import numpy as np

from meshkit import activate, uv_islands


def ensure_atlas(obj):
    """Pack UVs live in 'Source'; the packed texture layout is written to 'Atlas'."""
    layers = obj.data.uv_layers
    layers.active.name = 'Source'
    layers.new(name='Atlas', do_init=True)
    layers.active = layers['Atlas']


def island_transform(obj, islands, angle_for=None, scale_for=None):
    """Rotate and scale whole islands of the active UV map."""
    mesh = obj.data
    layer = mesh.uv_layers.active.data
    for index, island in enumerate(islands):
        loops = [l for f in island for l in mesh.polygons[f].loop_indices]
        uv = np.array([layer[l].uv[:] for l in loops])
        middle = uv.mean(0)
        angle = angle_for(index, island, loops, uv) if angle_for else 0
        scale = scale_for(index, island) if scale_for else 1
        c, s = np.cos(angle), np.sin(angle)
        uv = (uv - middle) @ np.array([[c, s], [-s, c]]) * scale + middle
        for l, p in zip(loops, uv):
            layer[l].uv = p


def unwrap(obj):
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='ANGLE_BASED', margin=0)
    bpy.ops.object.mode_set(mode='OBJECT')


def equalise(obj):
    """Give every island the same texel density."""
    mesh = obj.data
    layer = mesh.uv_layers.active.data
    islands = uv_islands(mesh)

    def ratio(_, island):
        flat = 0
        for f in island:
            q = [layer[l].uv for l in mesh.polygons[f].loop_indices]
            flat += abs(sum(a.x * b.y - b.x * a.y for a, b in zip(q, q[1:] + q[:1]))) / 2
        return (sum(mesh.polygons[f].area for f in island) / max(flat, 1e-12)) ** .5
    island_transform(obj, islands, scale_for=ratio)
    return islands


def pack(obj, margin=.004, rotate=False):
    activate(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=rotate, margin_method='FRACTION', margin=margin, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def orient(obj, islands, up, weight=None):
    """Turn islands so the gradient of the per-vertex height up[] points to +v."""
    mesh = obj.data

    def angle(_, island, loops, uv):
        height = np.array([up[mesh.loops[l].vertex_index] for l in loops])
        a = np.c_[uv - uv.mean(0), np.ones(len(uv))]
        if weight is not None:
            w = np.array([weight[mesh.loops[l].vertex_index] for l in loops])
            if (w > .5).sum() > 40:
                a, height = a * w[:, None], height * w
        g = np.linalg.lstsq(a, height, rcond=None)[0][:2]
        return np.pi / 2 - np.arctan2(g[1], g[0])
    island_transform(obj, islands, angle_for=angle)


def set_attribute(obj, name, values, domain='POINT'):
    old = obj.data.attributes.get(name)
    if old:
        obj.data.attributes.remove(old)
    obj.data.attributes.new(name, 'FLOAT', domain).data.foreach_set('value', np.asarray(values, np.float32))


class Baker:
    def __init__(self, obj, size):
        self.obj, self.size = obj, size
        scene = bpy.context.scene
        scene.render.engine = 'CYCLES'
        scene.cycles.device = 'CPU'
        scene.cycles.use_denoising = False
        self.image = bpy.data.images.new('bake', size, size, float_buffer=True, alpha=True)
        self.image.colorspace_settings.name = 'Non-Color'
        self.material = bpy.data.materials.new('bake')
        obj.data.materials.clear()
        obj.data.materials.append(self.material)
        for polygon in obj.data.polygons:
            polygon.material_index = 0

    def run(self, kind, build=None, samples=1, margin=6, high=None, reach=.02):
        material = self.material
        material.use_nodes = True
        tree = material.node_tree
        tree.nodes.clear()
        output = tree.nodes.new('ShaderNodeOutputMaterial')
        if kind == 'EMIT':
            shader = tree.nodes.new('ShaderNodeEmission')
            tree.links.new(build(tree), shader.inputs['Color'])
        else:
            shader = tree.nodes.new('ShaderNodeBsdfPrincipled')
            if build:
                tree.links.new(build(tree), shader.inputs['Normal'])
        tree.links.new(shader.outputs[0], output.inputs['Surface'])
        target = tree.nodes.new('ShaderNodeTexImage')
        target.image = self.image
        tree.nodes.active = target
        self.obj.data.uv_layers.active = self.obj.data.uv_layers['Atlas']
        self.obj.data.uv_layers['Atlas'].active_render = True
        bpy.context.scene.cycles.samples = samples
        activate(self.obj, *([high] if high else []))
        options = dict(type=kind, margin=margin, use_clear=True)
        if high:
            options.update(use_selected_to_active=True, cage_extrusion=reach, max_ray_distance=reach * 2)
        if kind == 'NORMAL':
            options['normal_space'] = 'TANGENT'
        bpy.ops.object.bake(**options)
        out = np.empty(self.size * self.size * 4, np.float32)
        self.image.pixels.foreach_get(out)
        return out.reshape(self.size, self.size, 4)

    def position(self):
        """World position per texel and the coverage mask (no margin, so the mask is exact)."""
        def build(tree):
            geometry = tree.nodes.new('ShaderNodeNewGeometry')
            shift = tree.nodes.new('ShaderNodeVectorMath')
            shift.inputs[1].default_value = (2, 2, 2)
            tree.links.new(geometry.outputs['Position'], shift.inputs[0])
            return shift.outputs[0]
        out = self.run('EMIT', build, margin=0)
        mask = out[..., :3].sum(2) > .5
        return out[..., :3] - 2, mask

    def attribute(self, name):
        def build(tree):
            node = tree.nodes.new('ShaderNodeAttribute')
            node.attribute_name = name
            return node.outputs['Fac']
        return self.run('EMIT', build)[..., 0]

    def texture(self, path):
        """A pack texture carried from Source to Atlas UVs, linear light."""
        def build(tree):
            node = self.sampler(tree, path)
            node.image.colorspace_settings.name = 'sRGB'
            return node.outputs['Color']
        return self.run('EMIT', build)[..., :3]

    def normal(self, path=None, strength=1, high=None, reach=.02):
        def build(tree):
            node = self.sampler(tree, path)
            node.image.colorspace_settings.name = 'Non-Color'
            bump = tree.nodes.new('ShaderNodeNormalMap')
            bump.uv_map = 'Source'
            bump.inputs['Strength'].default_value = strength
            tree.links.new(node.outputs['Color'], bump.inputs['Color'])
            return bump.outputs['Normal']
        return self.run('NORMAL', build if path else None, high=high, reach=reach)[..., :3]

    def occlusion(self, samples=24, distance=.25):
        world = bpy.context.scene.world or bpy.data.worlds.new('Bake')
        bpy.context.scene.world = world
        world.light_settings.distance = distance
        return self.run('AO', samples=samples)[..., 0]

    @staticmethod
    def sampler(tree, path):
        node = tree.nodes.new('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(path), check_existing=False)
        uv = tree.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'Source'
        tree.links.new(uv.outputs['UV'], node.inputs['Vector'])
        return node


def dilate(array, mask, rounds=24):
    """Bleed painted texels past island borders so mip levels stay clean."""
    out, solid = array.astype(np.float32).copy(), mask.copy()
    if out.ndim == 2:
        return dilate(out[..., None], mask, rounds)[..., 0]
    for _ in range(rounds):
        total, count = np.zeros_like(out), np.zeros(mask.shape, np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            s = np.roll(solid, (dy, dx), (0, 1))
            total += np.roll(out, (dy, dx), (0, 1)) * s[..., None]
            count += s
        fill = ~solid & (count > 0)
        out[fill] = total[fill] / count[fill][:, None]
        solid |= fill
    if not solid.all():
        out[~solid] = out[mask].mean(0)
    return out
