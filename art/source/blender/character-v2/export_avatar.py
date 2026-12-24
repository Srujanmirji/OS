"""Write the game asset: avatar-v2.glb, its WebP maps beside it, and avatar-motion.json.

  blender -b --factory-startup --python-exit-code 1 -P export_avatar.py -- BAKED.blend avatar-motion.json OUT_DIR

BAKED.blend and the JSON come from motion/retarget.py. The site's CSP allows neither blob: nor data: images, so the
GLB names its maps by relative URI instead of holding them. No extension needs a decoder: rotations, UVs and skin
weights use the normalised integers of core glTF, and normals use KHR_mesh_quantization, which three.js reads itself.
"""
import json
import math
import shutil
import struct
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np

TEXTURES = Path(__file__).resolve().parent / 'body' / 'textures'
NAME = 'avatar-v2'
SMALL = {'skin-orm', 'shirt-orm', 'trousers-base', 'trousers-normal', 'trousers-orm', 'skin-normal'}  # 1024 px is plenty
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
KIND = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
CODE = {np.dtype(kind).str: code for code, kind in KIND.items()}


def read_glb(path):
    data = path.read_bytes()
    size = struct.unpack('<I', data[12:16])[0]
    return json.loads(data[20:20 + size]), data[28 + size:]


def array(gltf, binary, index):
    accessor = gltf['accessors'][index]
    view = gltf['bufferViews'][accessor['bufferView']]
    width, kind = WIDTH[accessor['type']], np.dtype(KIND[accessor['componentType']])
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    assert view.get('byteStride', 0) in (0, width * kind.itemsize), 'interleaved source'
    return np.frombuffer(binary, kind, accessor['count'] * width, start).reshape(-1, width)


def unit_int(values, kind):
    """Normalised integers, keeping every element four-byte aligned."""
    top = np.iinfo(kind).max
    out = np.round(np.clip(values, -1, 1) * top).astype(kind)
    return out


class Writer:
    def __init__(self):
        self.blob, self.views, self.accessors = bytearray(), [], []

    def add(self, values, kind, target=None, normalised=False, bounds=False):
        width = values.shape[1]
        step = -(-width * values.itemsize // 4) * 4 if target == 34962 else width * values.itemsize
        packed = np.zeros((len(values), step), 'u1')
        packed[:, :width * values.itemsize] = np.ascontiguousarray(values).view('u1').reshape(len(values), -1)
        while len(self.blob) % 4:
            self.blob.append(0)
        view = {'buffer': 0, 'byteOffset': len(self.blob), 'byteLength': packed.size}
        if target:
            view['target'] = target
        if target == 34962:
            view['byteStride'] = step
        self.blob += packed.tobytes()
        self.views.append(view)
        accessor = {'bufferView': len(self.views) - 1, 'componentType': CODE[values.dtype.str], 'count': len(values), 'type': kind}
        if normalised:
            accessor['normalized'] = True
        if bounds:
            accessor |= {'min': values.min(0).tolist(), 'max': values.max(0).tolist()}
        self.accessors.append(accessor)
        return len(self.accessors) - 1


def pack_mesh(primitive, load, out):
    packed = {}
    for name, index in primitive['attributes'].items():
        values = load(index)
        if name == 'POSITION':
            packed[name] = out.add(values, 'VEC3', 34962, bounds=True)
        elif name == 'NORMAL':
            packed[name] = out.add(unit_int(values, '<i2'), 'VEC3', 34962, True)
        elif name == 'TEXCOORD_0':
            assert values.min() >= 0 and values.max() <= 1, 'UVs leave the atlas'
            packed[name] = out.add(unit_int(values, '<u2'), 'VEC2', 34962, True)
        elif name == 'JOINTS_0':
            packed[name] = out.add(values.astype('u1'), 'VEC4', 34962)
        elif name == 'WEIGHTS_0':
            share = np.round(values / values.sum(1, keepdims=True) * 65535).astype(int)
            share[np.arange(len(share)), share.argmax(1)] += 65535 - share.sum(1)
            packed[name] = out.add(share.astype('<u2'), 'VEC4', 34962, True)
        else:
            raise SystemExit(f'Unexpected attribute {name}')
    indices = load(primitive['indices'])
    return primitive | {'attributes': packed, 'indices': out.add(indices.astype('<u2' if indices.max() < 65535 else '<u4'), 'SCALAR', 34963)}


def pack_clip(clip, nodes, load, out, times):
    """Drop tracks that never leave the rest pose and store rotations as shorts."""
    rest = {'translation': [0, 0, 0], 'rotation': [0, 0, 0, 1], 'scale': [1, 1, 1]}
    channels, samplers = [], []
    for channel in clip['channels']:
        path, node = channel['target']['path'], channel['target']['node']
        sampler = clip['samplers'][channel['sampler']]
        values, clock = load(sampler['output']), load(sampler['input'])
        home = np.array(nodes[node].get(path, rest[path]))
        if path != 'rotation' or 'pelvis' not in nodes[node]['name']:
            away = 1 - np.abs(values @ home) if path == 'rotation' else np.abs(values - home).max(1)
            if away.max() < (1e-7 if path == 'rotation' else 2e-5):
                continue
        key = clock.tobytes()
        if key not in times:
            times[key] = out.add(clock, 'SCALAR', bounds=True)
        rotation = path == 'rotation'
        stored = unit_int(values, '<i2') if rotation else values
        samplers.append({'input': times[key], 'interpolation': 'LINEAR',
                         'output': out.add(stored, 'VEC4' if rotation else 'VEC3', normalised=rotation)})
        channels.append({'sampler': len(samplers) - 1, 'target': channel['target']})
    return {'name': clip['name'], 'channels': channels, 'samplers': samplers}


def copy_maps(folder):
    folder.mkdir(parents=True, exist_ok=True)
    for source in sorted(TEXTURES.glob('*.webp')):
        target = folder / source.name
        if source.stem not in SMALL:
            shutil.copyfile(source, target)
            continue
        image = bpy.data.images.load(str(source), check_existing=False)
        image.colorspace_settings.name = 'Non-Color' if 'base' not in source.stem else 'sRGB'
        image.scale(1024, 1024)
        image.filepath_raw, image.file_format = str(target), 'WEBP'
        image.save(quality=86)


def export_plain(path):
    rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    rig.rotation_mode = 'XYZ'
    rig.rotation_euler.z += math.pi  # the site's avatar looks along -Z
    for obj in list(bpy.data.objects):
        if obj is not rig and obj.find_armature() is not rig:
            bpy.data.objects.remove(obj)
    rig.data.pose_position = 'POSE'
    for bone in rig.pose.bones:
        bone.matrix_basis.identity()
    bpy.ops.export_scene.gltf(
        filepath=str(path), export_format='GLB', export_image_format='WEBP', export_yup=True, export_morph=False,
        export_def_bones=False, export_tangents=False, export_animations=True, export_animation_mode='ACTIONS',
        export_force_sampling=True, export_frame_range=False, export_optimize_animation_size=False,
        export_rest_position_armature=True, export_extras=False)


def main():
    blend, motion, folder = (Path(p).resolve() for p in sys.argv[sys.argv.index('--') + 1:])
    bpy.ops.wm.open_mainfile(filepath=str(blend))
    with tempfile.TemporaryDirectory() as temporary:
        plain = Path(temporary) / 'plain.glb'
        export_plain(plain)
        gltf, binary = read_glb(plain)
    load = lambda index: array(gltf, binary, index)
    out, times = Writer(), {}
    meshes = [mesh | {'primitives': [pack_mesh(p, load, out) for p in mesh['primitives']]} for mesh in gltf['meshes']]
    skins = [skin | {'inverseBindMatrices': out.add(load(skin['inverseBindMatrices']), 'MAT4')} for skin in gltf['skins']]
    clips = [pack_clip(clip, gltf['nodes'], load, out, times) for clip in gltf['animations']]
    copy_maps(folder / NAME)
    images = [{'name': image['name'], 'mimeType': 'image/webp', 'uri': f"{NAME}/{Path(image['name']).stem}.webp"} for image in gltf['images']]
    for image in images:
        assert (folder / image['uri']).is_file(), image['uri']
    timing = json.loads(motion.read_text())
    assert set(timing) == {clip['name'] for clip in clips}, 'the clips and the motion table disagree'
    used = sorted({*gltf.get('extensionsUsed', []), 'KHR_mesh_quantization'})
    packed = gltf | {'meshes': meshes, 'skins': skins, 'animations': clips, 'images': images, 'bufferViews': out.views,
                     'accessors': out.accessors, 'buffers': [{'byteLength': len(out.blob)}], 'extensionsUsed': used,
                     'extensionsRequired': ['KHR_mesh_quantization']}
    head = json.dumps(packed, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    body = bytes(out.blob) + b'\0' * (-len(out.blob) % 4)
    (folder / f'{NAME}.glb').write_bytes(
        struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(body)) + struct.pack('<I4s', len(head), b'JSON') + head
        + struct.pack('<I4s', len(body), b'BIN\0') + body)
    (folder / 'avatar-motion.json').write_text(json.dumps(timing, indent=2) + '\n')
    report(packed, folder)


def report(gltf, folder):
    triangles = sum(gltf['accessors'][p['indices']]['count'] // 3 for m in gltf['meshes'] for p in m['primitives'])
    draws = sum(len(m['primitives']) for m in gltf['meshes'])
    glb = (folder / f'{NAME}.glb').stat().st_size
    maps = sum((folder / image['uri']).stat().st_size for image in gltf['images'])
    clips = sum(gltf['bufferViews'][gltf['accessors'][s['output']]['bufferView']]['byteLength'] for c in gltf['animations'] for s in c['samplers'])
    print(f'{NAME}.glb {glb} bytes (clips {clips}), maps {maps}, {triangles} triangles, {draws} draws')
    print('materials', [(m['name'], m.get('alphaMode', 'OPAQUE'), m.get('alphaCutoff'), m.get('doubleSided', False), m.get('extensions')) for m in gltf['materials']])
    print('extensions', gltf['extensionsUsed'], 'textures', gltf['textures'][:2])
    assert triangles <= 45000 and draws <= 6 and glb + maps <= 4_000_000, 'over budget'


main()
