import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, Euler, Float32BufferAttribute, Matrix4,
  MeshStandardMaterial, Quaternion, SRGBColorSpace, Vector3,
} from 'three';
import type { InstancedMesh, WebGLProgramParametersWithUniforms } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { air } from './atmosphere';
import { lamps, planting } from './buildings';

/** The same trees on every visit. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** One spray of leaves, painted once. Its pale tips and dark gaps carry the detail at every distance. */
function paintLeaves() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  const next = random(5);
  if (context) {
    for (let i = 0; i < 74; i += 1) {
      const angle = next() * Math.PI * 2;
      const reach = Math.sqrt(next()) * 98;
      const shade = 0.35 + 0.65 * (i / 74);
      context.save();
      context.translate(128 + Math.cos(angle) * reach, 128 + Math.sin(angle) * reach);
      context.rotate(angle + (next() - 0.5) * 1.8);
      context.fillStyle = `rgb(${Math.round((92 + next() * 58) * shade)}, ${Math.round((116 + next() * 44) * shade)}, ${Math.round((58 + next() * 24) * shade)})`;
      const length = 17 + next() * 12;
      context.beginPath();
      context.moveTo(-length, 0);
      context.quadraticCurveTo(0, -length * 0.62, length, 0);
      context.quadraticCurveTo(0, length * 0.62, -length, 0);
      context.fill();
      context.restore();
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Leaf cards spread over a few overlapping clumps. Normals point out of the crown, so it shades as one soft volume. */
function growCrown(cards: number, size: number, seed: number) {
  const next = random(seed);
  const clumps = Array.from({ length: 7 }, (_, i) => {
    const turn = i * 2.4;
    const out = i === 0 ? 0 : 0.42 + next() * 0.16;
    return { at: new Vector3(Math.cos(turn) * out, (i === 0 ? 0.32 : (next() - 0.4) * 0.62), Math.sin(turn) * out), radius: 0.5 + next() * 0.14 };
  });
  const position: number[] = [], normal: number[] = [], uv: number[] = [];
  const corner = new Vector3(), centre = new Vector3(), out = new Vector3(), turn = new Quaternion(), tilt = new Euler();
  for (let i = 0; i < cards; i += 1) {
    const clump = clumps[i % clumps.length];
    if (!clump) continue;
    out.set(next() - 0.5, next() - 0.5, next() - 0.5).normalize();
    centre.copy(clump.at).addScaledVector(out, clump.radius * (0.62 + 0.38 * next()));
    turn.setFromEuler(tilt.set(next() * 6.3, next() * 6.3, next() * 6.3));
    const half = size * (0.75 + next() * 0.5);
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]] as const;
    for (const [x, y] of corners) {
      corner.set(x * half, y * half, 0).applyQuaternion(turn).add(centre);
      position.push(corner.x, corner.y, corner.z);
      corner.sub(clump.at).normalize().addScaledVector(centre, 0.6).normalize();
      normal.push(corner.x, corner.y, corner.z);
      uv.push((x + 1) / 2, (y + 1) / 2);
    }
  }
  return new BufferGeometry()
    .setAttribute('position', new Float32BufferAttribute(position, 3))
    .setAttribute('normal', new Float32BufferAttribute(normal, 3))
    .setAttribute('uv', new Float32BufferAttribute(uv, 2));
}

function growTrunk() {
  const limb = (length: number, radius: number, lean: number, turn: number, from: number) =>
    new CylinderGeometry(radius * 0.45, radius, length, 6).translate(0, length / 2, 0).rotateZ(lean).rotateY(turn).translate(0, from, 0);
  const parts = [
    limb(2.7, 0.13, 0.03, 0, 0), limb(1.7, 0.065, 0.62, 0.4, 1.75), limb(1.6, 0.06, 0.7, 2.6, 1.95), limb(1.5, 0.055, 0.55, 4.5, 2.15),
  ];
  const trunk = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return trunk;
}

const LAMP = Math.abs(lamps[0][0]).toFixed(2);

function leafShader(shader: WebGLProgramParametersWithUniforms, lit: boolean) {
  shader.uniforms.uTime = air.time;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vLeaf; varying float vDepth, vSky;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 root = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz;
      float gust = .6 + .4 * sin(uTime * .37 + root.x * .13 + root.z * .09);
      float flutter = sin(uTime * 1.7 + root.x + position.y * 5.) * .022 + sin(uTime * 4.1 + position.x * 17. + position.z * 13.) * .009;
      transformed += vec3(flutter, flutter * .4, flutter * .7) * gust + vec3(.05, 0., .02) * gust * sin(uTime * .6 + root.z) * (position.y + 1.);
      vLeaf = (instanceMatrix * vec4(transformed, 1.)).xyz;
      vDepth = clamp(length(position) * .95, 0., 1.);
      vSky = .5 + .5 * normalize(mat3(instanceMatrix) * normal).y;`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vLeaf; varying float vDepth, vSky;')
    // Leaves face the viewer from both sides; flipping their normals would blacken half the crown.
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      diffuseColor.rgb *= mix(.22, 1.1, vDepth * vDepth);
      vec3 toLamp = vec3(abs(vLeaf.x) - ${LAMP}, vLeaf.y - 3.3, abs(vLeaf.z) - ${LAMP});
      // Lamplight bleeds through thin leaves${lit ? '' : ', and stands in for the lamps phones leave out'}.
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .46, .16) * ${lit ? '1.6' : '5.'} / (1.5 + dot(toLamp, toLamp) * .16);
      // Dusk sky from above and the city's glow from below, or leaves far from a lamp would be black cut-outs.
      totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(.30, .17, .12), vec3(.34, .46, .86), vSky) * ${lit ? '.8' : '.3'};`);
}

/** Height of a crown's centre above its roots, before scaling. */
const CROWN = 3.7;
const HEDGE = 88;
const OUTER_TREES = 26;

type Plant = { at: Vector3; scale: Vector3; turn: number; tint: Color };

function plantOut() {
  const next = random(77);
  const plant = (x: number, y: number, z: number, wide: number, tall: number, tint: string): Plant => ({
    at: new Vector3(x, y, z), scale: new Vector3(wide * (0.9 + next() * 0.2), tall * (0.9 + next() * 0.2), wide * (0.9 + next() * 0.2)),
    turn: next() * 6.3, tint: new Color(tint).offsetHSL((next() - 0.5) * 0.05, 0, (next() - 0.5) * 0.12),
  });
  const trees = planting.map(([x, z]) => plant(x, CROWN, z, 1.75, 1.75, '#c7c79a'));
  const shrubs = planting.map(([x, z]) => plant(x, 0.26, z, 0.62, 0.42, '#a9b98a'));
  // Past the walkable square, a hedge rooted below the paving hides where the towers meet the
  // ground, and trees behind it break up its top.
  const around = (i: number, count: number, out: number) => {
    const lap = (i + next() * 0.7) / count * 4;
    const side = Math.floor(lap), along = ((lap - side) * 2 - 1) * out;
    const across = side < 2 ? out : -out;
    return side % 2 ? [across, along] as const : [along, across] as const;
  };
  const hedge = Array.from({ length: HEDGE }, (_, i) => {
    const [x, z] = around(i, HEDGE, 43.4 + next() * 1.6);
    const tall = 1.5 + next() * 0.9;
    return plant(x, tall * 0.4, z, 2.7, tall, '#8f9c84');
  });
  const outer = Array.from({ length: OUTER_TREES }, (_, i) => {
    const [x, z] = around(i, OUTER_TREES, 47 + next() * 2.5);
    const size = 1.15 + next() * 0.5;
    return plant(x, CROWN * size, z, 1.75 * size, 1.5 * size, '#a3a98a');
  });
  // Two looser clumps make each distant crown for fewer triangles than one full crown.
  const crowns = outer.flatMap(({ at, scale, turn, tint }) => [-1, 1].map((side) => ({
    at: at.clone().add(new Vector3(Math.cos(turn) * side * 0.7, side * 0.45, Math.sin(turn) * side * 0.7)), scale, turn: turn + side, tint,
  })));
  return { trees, trunks: [...trees, ...outer], low: [...shrubs, ...hedge, ...crowns] };
}

function Leaves({ plants, geometry, material, shadow }: { plants: Plant[]; geometry: BufferGeometry; material: MeshStandardMaterial; shadow: boolean }) {
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const matrix = new Matrix4(), turn = new Quaternion(), up = new Vector3(0, 1, 0);
    plants.forEach(({ at, scale, turn: angle, tint }, i) => {
      mesh.current?.setMatrixAt(i, matrix.compose(at, turn.setFromAxisAngle(up, angle), scale));
      mesh.current?.setColorAt(i, tint);
    });
    mesh.current?.computeBoundingSphere();
  }, [plants]);
  return <instancedMesh ref={mesh} args={[geometry, material, plants.length]} castShadow={shadow} receiveShadow={shadow} />;
}

/** The planting beds, their undergrowth and a treeline beyond the plaza, in three draws. */
export function Trees({ high }: { high: boolean }) {
  const trunks = useRef<InstancedMesh>(null);
  const grove = useMemo(() => {
    const map = paintLeaves();
    const material = new MeshStandardMaterial({ map, alphaTest: 0.42, alphaToCoverage: true, side: DoubleSide, roughness: 0.78 });
    material.onBeforeCompile = (shader) => leafShader(shader, high);
    material.customProgramCacheKey = () => `leaves ${high}`;
    const bark = new MeshStandardMaterial({ color: '#33291f', roughness: 0.95 });
    return { ...plantOut(), map, material, bark, crown: growCrown(high ? 340 : 170, high ? 0.26 : 0.34, 3), bush: growCrown(70, 0.4, 9), trunk: growTrunk() };
  }, [high]);
  useEffect(() => () => [grove.map, grove.material, grove.bark, grove.crown, grove.bush, grove.trunk].forEach((part) => part.dispose()), [grove]);
  useLayoutEffect(() => {
    const matrix = new Matrix4(), size = new Vector3();
    grove.trunks.forEach(({ at, turn }, i) => trunks.current?.setMatrixAt(i, matrix.makeRotationY(turn).scale(size.setScalar(at.y / CROWN)).setPosition(at.x, 0, at.z)));
    trunks.current?.computeBoundingSphere();
  }, [grove]);
  return (
    <group name="Plaza_Trees">
      <instancedMesh ref={trunks} args={[grove.trunk, grove.bark, grove.trunks.length]} castShadow={high} />
      <Leaves plants={grove.trees} geometry={grove.crown} material={grove.material} shadow={high} />
      <Leaves plants={grove.low} geometry={grove.bush} material={grove.material} shadow={false} />
    </group>
  );
}
