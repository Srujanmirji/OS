"""Export a test GLB from character-v2.blend and check it against the game budget.

  blender -b character-v2.blend -P body/export_check.py -- out.glb
"""
import json
import struct
import sys

import bpy

path = sys.argv[-1]
bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_image_format='WEBP', export_image_quality=82,
                          export_animations=False, export_morph=False, export_def_bones=False, export_yup=True)
data = open(path, 'rb').read()
size = struct.unpack('<I', data[12:16])[0]
gltf = json.loads(data[20:20 + size])
binary = 28 + size
tris = sum(gltf['accessors'][p['indices']]['count'] // 3 for m in gltf['meshes'] for p in m['primitives'])
views = {v['bufferView']: v['name'] for v in gltf['images']}
images = {name: gltf['bufferViews'][index]['byteLength'] for index, name in views.items()}
print(f'GLB {len(data) / 1e6:.2f} MB, {tris} tris, {len(gltf["materials"])} materials, {len(gltf["skins"][0]["joints"])} joints')
print('images', {k: f'{v / 1024:.0f} KB' for k, v in images.items()}, f'{sum(images.values()) / 1e6:.2f} MB')
print('modes', {m['name']: m.get('alphaMode', 'OPAQUE') for m in gltf['materials']})
assert tris <= 45000 and len(gltf['materials']) <= 6 and len(data) <= 4_000_000, 'over budget'
assert not any('targets' in p for m in gltf['meshes'] for p in m['primitives'])
