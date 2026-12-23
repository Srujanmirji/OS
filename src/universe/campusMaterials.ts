import { Color, Matrix4 } from 'three';
import type { Mesh, MeshStandardMaterial, Object3D, Texture, WebGLProgramParametersWithUniforms } from 'three';
import { air, HORIZON } from './atmosphere';
import { buildingById, buildings, doorstep, lamps } from './buildings';

/**
 * The GLB and its materials are cached and outlive each plaza visit, so the
 * compiled shaders keep these holders. Each visit only swaps their values.
 */
export const wetStone = {
  map: { value: null as Texture | null },
  matrix: { value: new Matrix4() },
  /** 1 while the mirror pass runs; 0 works out a simpler reflection from the layout. */
  mirrored: { value: 0 },
  ground: [] as Mesh[],
};
/** 1 where no lamp or door lights exist, so the shaders add their pools themselves. */
const baked = { value: 0 };

type Shader = WebGLProgramParametersWithUniforms;

const LAMP = Math.abs(lamps[0][0]).toFixed(2);
const DOOR = Math.abs(doorstep(buildingById.institute, 1.5)[2]).toFixed(2);

/** Half width, height and distance of each facade, and whether its ground-floor glazing is lit. */
const FACADES = buildings.map(({ id, position: [x, , z], size: [width, height, depth] }) => {
  const site = [width / 2, height, Math.hypot(x, z) - depth / 2, Number(id === 'institute' || id === 'workshop')];
  return `if (dot(side, vec2(${Math.sign(x).toFixed(1)}, ${Math.sign(z).toFixed(1)})) > .5) return vec4(${site.map((value) => value.toFixed(2)).join()});`;
}).join('\n        ');

const COMMON = /* glsl */ `
  varying vec3 vWorld; varying vec3 vFace;
  uniform sampler2D uNoise; uniform float uTime, uBaked;
  float cellHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
  /** Metres across and up a wall, or along the floor, whichever way the face looks. */
  vec2 faceUv(vec3 p, vec3 n) {
    n = abs(n);
    return n.y > .6 ? p.xz : n.x > n.z ? p.zy : p.xy;
  }
  /** Joint lines of a course of blocks, faded out before they get thinner than a pixel. */
  float joints(vec2 uv, vec2 size, float gap, float bond, float pixel, out vec2 id) {
    vec2 cell = uv / size;
    cell.x += floor(cell.y) * bond;
    id = floor(cell);
    vec2 edge = (.5 - abs(fract(cell) - .5)) * size;
    return (1. - smoothstep(gap, gap + max(gap, pixel), min(edge.x, edge.y))) * clamp(gap * 2.2 / pixel, 0., 1.);
  }
  vec3 raise(vec3 at, vec3 n, float height) {
    vec3 sx = dFdx(at), sy = dFdy(at), a = cross(sy, n), b = cross(n, sx);
    float det = dot(sx, a);
    return normalize(abs(det) * n - sign(det) * (dFdx(height) * a + dFdy(height) * b));
  }
  float pool(vec3 gap, vec3 n) {
    float d = dot(gap, gap);
    return max(dot(n, gap), 0.) * inversesqrt(d) / (d + .3) * smoothstep(196., 60., d);
  }
  /** Uplights along each facade, and on phones the lamps and doors, which mirror one another across both axes. */
  vec3 practicals(vec3 p, vec3 n) {
    vec3 light = vec3(0.);
    float reach = length(p.xz);
    float toPlaza = dot(n.xz, -p.xz / max(reach, .1));
    if (toPlaza > .6 && reach < 30.) {
      float along = abs(n.x) > abs(n.z) ? p.z : p.x;
      float off = (abs(fract(along / 3.25) - .5)) * 3.25 / (.22 + .30 * max(p.y, 0.));
      light += vec3(1., .50, .19) * 4.4 * exp(-off * off) * exp(-p.y * .52) * smoothstep(-.05, .35, p.y);
    }
    if (uBaked > 0.) {
      vec3 q = vec3(abs(p.x), p.y, abs(p.z)), m = vec3(p.x < 0. ? -n.x : n.x, n.y, p.z < 0. ? -n.z : n.z);
      light += vec3(1., .40, .13) * 15. * pool(vec3(${LAMP}, 3.3, ${LAMP}) - q, m);
      if (q.x > q.z) { q = q.zyx; m = m.zyx; }
      light += vec3(1., .47, .18) * 8. * pool(vec3(0., 3.1, ${DOOR}) - q, m);
      // On a phone the top of a facade sits behind the header's labels.
      light *= mix(1., .5, smoothstep(3.6, 4.2, p.y));
    }
    return light;
  }`;

/** Each finish sets \`tone\`, \`rough\` and \`relief\` from \`uv\` in metres. */
const finishes = {
  stone: /* glsl */ `
    float seam = joints(uv, vec2(1.16, .54), .006, .5, pixel, id);
    vec4 fine = texture2D(uNoise, uv * .85), broad = texture2D(uNoise, uv * .11 + id * .17);
    float streak = texture2D(uNoise, vec2(uv.x * .9, uv.y * .045)).g;
    tone *= (.80 + .34 * cellHash(id)) * (.80 + .40 * broad.r) * (.82 + .3 * fine.a) * mix(.66, 1.12, smoothstep(.2, .7, streak));
    tone = mix(tone, tone * vec3(1.08, .98, .86), cellHash(id + 7.));
    tone *= 1. - .62 * seam;
    rough = .74 + .2 * fine.g;
    relief = (fine.a * .5 + fine.b * .5) * .010 - seam * .012;`,
  brick: /* glsl */ `
    float seam = joints(uv, vec2(.36, .115), .007, .5, pixel, id);
    vec4 fine = texture2D(uNoise, uv * 1.3), broad = texture2D(uNoise, uv * .09);
    tone *= .42 + .62 * mix(.5, cellHash(id), clamp(.05 / pixel, 0., 1.));
    tone *= (.72 + .5 * broad.r) * (.8 + .35 * fine.a);
    tone = mix(tone, vec3(.10, .082, .075) * (.7 + .5 * fine.r), seam * .8);
    rough = .82 + .12 * fine.g;
    relief = fine.a * .006 - seam * .012;`,
  concrete: /* glsl */ `
    float seam = joints(uv, vec2(2.45, 1.22), .007, 0., pixel, id);
    vec4 fine = texture2D(uNoise, uv * .7), broad = texture2D(uNoise, uv * .08 + id * .31);
    float streak = texture2D(uNoise, vec2(uv.x * .7, uv.y * .035)).r;
    vec2 tie = abs(fract(uv / vec2(1.225, .61)) - .5) * vec2(1.225, .61);
    float hole = smoothstep(.030, .018, length(tie)) * clamp(.02 / pixel, 0., 1.);
    tone *= (.86 + .22 * cellHash(id)) * (.70 + .62 * broad.r) * (.86 + .24 * fine.a) * mix(.72, 1.1, streak);
    tone *= (1. - .6 * seam) * (1. - .55 * hole);
    rough = .62 + .28 * broad.g;
    relief = fine.b * .006 - (seam + hole) * .010;`,
  metal: /* glsl */ `
    vec4 brushed = texture2D(uNoise, vec2(uv.x * 2.6, uv.y * .12)), stain = texture2D(uNoise, uv * .22);
    tone *= .74 + .30 * brushed.a + .28 * stain.r;
    rough = clamp(roughnessFactor * (.62 + .75 * stain.g) + .08 * brushed.a, .16, .9);
    relief = brushed.a * .0012;`,
  soil: /* glsl */ `
    vec4 clod = texture2D(uNoise, uv * .8);
    tone = mix(vec3(.018, .014, .011), vec3(.045, .040, .022), clod.r) * (.6 + .7 * clod.a);
    rough = .95;
    relief = clod.a * .03;`,
};
type Finish = keyof typeof finishes;

const VARYINGS = 'varying vec3 vWorld; varying vec3 vFace;';

function place(shader: Shader) {
  shader.uniforms.uNoise = air.noise;
  shader.uniforms.uTime = air.time;
  shader.uniforms.uBaked = baked;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>\n${VARYINGS}`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vWorld = (modelMatrix * vec4(position, 1.)).xyz; vFace = mat3(modelMatrix) * normal;`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}`);
}

const surfaceShader = (finish: Finish) => (shader: Shader) => {
  place(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec3 face = normalize(vFace);
      vec2 uv = faceUv(vWorld, face), id;
      float pixel = max(length(fwidth(uv)), 1e-4), relief, rough;
      vec3 tone = diffuseColor.rgb;
      ${finishes[finish]}
      // Splashed grime at the foot of a wall and shade under anything that overhangs.
      float upright = 1. - smoothstep(.3, .7, abs(face.y));
      tone *= mix(1., mix(.5, 1., smoothstep(-.1, 1.3, vWorld.y + .5 * texture2D(uNoise, uv * .2).b)), upright);
      tone *= mix(1., .5, smoothstep(-.4, -.9, face.y));
      diffuseColor.rgb = tone;
      roughnessFactor = rough;`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = raise(-vViewPosition, normal, relief * clamp(.03 / pixel, 0., 1.) * faceDirection);`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * practicals(vWorld, face);`);
};

function wetShader(shader: Shader) {
  place(shader);
  shader.uniforms.uMirror = wetStone.map;
  shader.uniforms.uMirrorMatrix = wetStone.matrix;
  shader.uniforms.uMirrored = wetStone.mirrored;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec4 vMirrorUv; uniform mat4 uMirrorMatrix;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMirrorUv = uMirrorMatrix * modelMatrix * vec4(position, 1.);');
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', `
      varying vec4 vMirrorUv; uniform sampler2D uMirror; uniform float uMirrored;
      ${HORIZON}
      /** Rings from drizzle landing in a puddle: x and y tilt, for one drop per cell. */
      vec2 ringTilt(vec2 p, float seed) {
        vec2 cell = floor(p), at = fract(p) - .5;
        float age = fract(uTime * .55 + cellHash(cell + seed));
        at -= (vec2(cellHash(cell + seed + 3.), cellHash(cell + seed + 5.)) - .5) * .5;
        float gap = length(at), ring = gap - age * .42;
        return at / max(gap, .02) * sin(ring * 60.) * exp(-ring * ring * 420.) * (1. - age) * (1. - age);
      }
      vec4 facade(vec2 side) {
        ${FACADES}
        return vec4(0.);
      }
      /** Without a mirror: the horizon, and the lit windows and doors where the ray meets a facade. */
      vec3 facadeReflection(vec3 p, vec3 ray) {
        vec3 color = mix(duskHorizon(ray), vec3(.05, .06, .14), smoothstep(0., .3, ray.y));
        vec2 way = vec2(ray.x < 0. ? -1. : 1., ray.z < 0. ? -1. : 1.);
        vec4 sideFacade = facade(vec2(way.x, 0.)), frontFacade = facade(vec2(0., way.y));
        vec2 reach = (way * vec2(sideFacade.z, frontFacade.z) - p.xz) / (abs(ray.xz) + 1e-4) * way;
        bool sideways = reach.x < reach.y;
        vec4 site = sideways ? sideFacade : frontFacade;
        float travel = max(sideways ? reach.x : reach.y, 0.), up = p.y + ray.y * travel;
        float at = sideways ? p.z + ray.z * travel : p.x + ray.x * travel, along = abs(at);
        float wall = smoothstep(site.x + 1., site.x - .8, along) * smoothstep(site.y + .4, site.y - 1., up);
        color = mix(color, vec3(.05, .042, .05), wall);
        float panes = smoothstep(.10, .24, abs(fract((along - 1.4) / 1.9) - .5)) * step(1.5, along) * smoothstep(5.4, 5., along);
        color += vec3(1.5, .72, .27) * mix(.45, 1., smoothstep(4., 1.4, up)) * panes * site.w * smoothstep(1., 1.5, up) * smoothstep(4.4, 3.4, up);
        // The offices above the Company's solid base, lit in the same rooms as its glass.
        float office = step(.6, cellHash(floor(vec2(at + 2.45, up) / vec2(4.9, 2.62)) + 5.));
        vec2 pane = abs(fract(vec2(at / 1.225, up / 2.62)) - .5);
        color += vec3(.30, .19, .11) * office * wall * smoothstep(4.4, 5.2, up) * smoothstep(.47, .36, pane.x) * smoothstep(.44, .26, pane.y);
        return color + vec3(1., .5, .2) * smoothstep(1.5, .9, along) * smoothstep(3.6, 1., up) * .7;
      }
      void main() {`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      vec3 face = normalize(vFace);
      vec2 at = faceUv(vWorld, face), slab;
      float pixel = max(length(fwidth(at)), 1e-4);
      float seam = joints(at + .02, vec2(1.32, .88), .005, .5, pixel, slab);
      vec4 grit = texture2D(uNoise, at * .62), worn = texture2D(uNoise, at * .07 + slab * .13), low = texture2D(uNoise, at * .031);
      // Water gathers where the ground dips, and each slab sits a little proud of its joint.
      float dip = low.r * .62 + texture2D(uNoise, at * .11 + .4).g * .38;
      float wet = smoothstep(.40, .56, dip + seam * .05 - worn.a * .04);
      float upward = step(.5, face.y);
      wet *= upward;
      diffuseColor.rgb *= (.66 + .5 * cellHash(slab)) * (.72 + .5 * worn.r) * (.78 + .4 * grit.a) * (1. - .55 * seam);
      diffuseColor.rgb *= mix(.74, .34, wet);
      roughnessFactor = mix(.60 + .3 * worn.g, .34, wet);
      float relief = mix((grit.a * .005 + grit.b * .004) - seam * .006, 0., wet);`)
    .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = raise(-vViewPosition, normal, relief * clamp(.03 / pixel, 0., 1.));`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * practicals(vWorld, face);
      // Light spilling from the glazing onto the first few metres of paving.
      float outward = max(abs(vWorld.x), abs(vWorld.z)), beside = min(abs(vWorld.x), abs(vWorld.z));
      totalEmissiveRadiance += diffuseColor.rgb * vec3(1., .5, .2) * 1.1 * smoothstep(12., 17.4, outward) * smoothstep(18., 17., outward) * smoothstep(8., 4., beside);`)
    .replace('#include <opaque_fragment>', `
      vec3 eye = vWorld - cameraPosition;
      float span = length(eye), facing = max(-eye.y / span, 0.);
      float fresnel = .10 + .90 * pow(1. - facing, 3.);
      vec2 tilt = (texture2D(uNoise, at * .9 + uTime * .013).rg + texture2D(uNoise, at * 1.7 - uTime * .017).ba - 1.) * .5;
      float near = smoothstep(15., 3., span);
      if (near * wet > .01) tilt += (ringTilt(at * 1.6, 0.) + ringTilt(at * 2.3 + .5, 11.)) * near * .9;
      float film = mix(.42 + .34 * worn.b, 1., wet) * (1. - .5 * seam * (1. - wet));
      vec3 reflected;
      if (uMirrored == 0.) {
        vec3 ray = reflect(eye / span, normalize(vec3(tilt.x * .10, 1., tilt.y * .10)));
        reflected = facadeReflection(vWorld, ray);
      } else {
        vec2 mirrorUv = vMirrorUv.xy / vMirrorUv.w + (tilt + (grit.ab - .5) * (1. - wet)) * mix(.020, .010, wet);
        // Rough stone reads lower mips, and smears towards the viewer the way real wet paving does.
        float blur = mix(2.3 + worn.b, .1, wet), stretch = mix(.050, .007, wet);
        float dither = cellHash(gl_FragCoord.xy) - .5;
        reflected = vec3(0.);
        for (int i = -2; i <= 2; i++) reflected += min(textureLod(uMirror, mirrorUv + vec2(0., (float(i) + dither) * stretch), blur).rgb, 6.);
        reflected /= 5.;
      }
      outgoingLight = mix(outgoingLight, reflected, fresnel * film * upward * .92);
      #include <opaque_fragment>`);
}

/**
 * Rooms behind flat panes. The view ray is walked into a box the size of a room, so
 * walls, lamps and shelves shift behind the glass as the visitor passes.
 */
const glassShader = (warm: boolean) => (shader: Shader) => {
  place(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <emissivemap_fragment>', `
      vec3 face = normalize(vFace);
      vec3 ray = normalize(vWorld - cameraPosition);
      bool across = abs(face.x) > abs(face.z);
      vec2 pane = across ? vWorld.zy : vWorld.xy;
      vec3 into = vec3(across ? ray.z : ray.x, ray.y, max(-dot(ray, face), .08));
      bool door = ${warm ? 'false' : 'vWorld.y < 2.75 && abs(pane.x) < 1.2'};
      vec3 room = door ? vec3(5.2, 3.1, 6.5) : vec3(4.9, 2.62, 4.2);
      vec2 origin = pane + vec2(room.x * .5, door ? 0. : ${warm ? 'vWorld.x < -10. ? -.85 : -1.32' : '0.'});
      vec2 id = floor(origin / room.xy);
      vec3 from = vec3(fract(origin / room.xy) * room.xy, 0.);
      vec3 wall = (max(sign(into), 0.) * room - from) / (into + sign(into) * 1e-4);
      float reach = min(wall.x, min(wall.y, wall.z));
      vec3 hit = from + into * reach;
      float seed = door ? .3 : cellHash(id + ${warm ? '1.' : '5.'});
      // Contact and the Workshop are navy rooms with benches, like the ones a visitor walks into.
      bool navy = max(vWorld.z, -vWorld.x) > 10.;
      vec3 paint = navy ? vec3(.022, .075, .26) : mix(vec3(.44, .27, .15), vec3(.24, .22, .20), seed);
      vec3 screens = vec3(0.);
      vec2 side = reach == wall.z ? hit.xy : hit.zy;
      if (reach == wall.y) {
        // Floorboards run away from the glass and catch the lamp overhead.
        float board = floor(hit.x / .19), gapLine = smoothstep(.0, .012, abs(fract(hit.x / .19) - .5) * .19 - .083);
        paint = hit.y > 1. ? paint * .8 : vec3(.30, .165, .085) * (.55 + .6 * cellHash(vec2(board, floor(hit.z / 1.3 + cellHash(vec2(board)))))) * (1. - .6 * gapLine);
      }
      else if (navy) {
        // A bench along the wall with equipment standing on it, under a row of framed boards.
        float unit = floor(side.x / .62), tall = .98 + .62 * cellHash(vec2(unit, id.x + 4.)) * step(.35, cellHash(vec2(unit, 2.)));
        float kit = step(.92, side.y) * step(side.y, tall) * step(abs(fract(side.x / .62) - .5), .36);
        paint = mix(paint, mix(vec3(.24, .13, .06), vec3(.05, .11, .19), cellHash(vec2(unit, 6.))), kit);
        paint = mix(paint, vec3(.24, .12, .05) * mix(.3, 1., step(.82, side.y)), step(side.y, .92));
        vec2 board = abs(vec2(fract(side.x / 1.7) - .5, side.y - 2.05)) - vec2(.36, .24);
        paint = mix(paint, vec3(.34, .18, .07), step(max(board.x, board.y), 0.));
        paint = mix(paint, vec3(.03, .035, .05), step(max(board.x, board.y), -.03));
        vec2 dial = vec2(fract(side.x / .155) - .5, (side.y - 1.05) / .155);
        screens = kit * step(length(dial), .24) * step(.45, cellHash(vec2(floor(side.x / .155), 9.))) * vec3(1., .52, .16) * 1.2;
      }
      else {
        // Bookshelves up to head height, a dark skirting, and frames on the wall above.
        vec2 grid = side / vec2(.62, .40);
        float shelf = step(.10, fract(grid.y)) * step(.07, fract(grid.x)) * step(side.y, 2.05);
        float books = .12 + .95 * cellHash(floor(grid * vec2(7., 1.)) + id) * step(fract(grid.y), .55 + .4 * cellHash(floor(grid * vec2(7., 1.)) + 3.));
        vec3 spine = mix(vec3(.55, .20, .10), vec3(.16, .24, .30), cellHash(floor(grid * vec2(7., 1.)) + 8.));
        float shelved = step(.5, fract(floor(side.x / 1.24) * .5 + seed));
        paint = mix(paint, mix(vec3(.05, .03, .02), spine * books, shelf), shelved * step(side.y, 2.1));
        vec2 frame = abs(vec2(fract(side.x / 1.24) - .5, side.y - 1.45)) - vec2(.26, .34);
        paint *= mix(mix(1., .25, step(max(frame.x, frame.y), 0.)), 1., shelved);
        // The Company keeps desks and screens where the others keep books.
        if (vWorld.x > 10.) {
          vec2 cell = vec2(fract(side.x / 1.05) - .5, side.y - 1.08), screen = abs(cell) - vec2(.32, .2);
          float desk = floor(side.x / 1.05), awake = step(.38, cellHash(vec2(desk, id.y + 5.)));
          paint = side.y > .80 ? vec3(.34, .30, .27) : side.y > .72 ? vec3(.46, .25, .11)
            : vec3(.07, .055, .05) + vec3(.10, .055, .025) * step(.40, abs(cell.x));
          // A stand under each screen and a chair pushed in at some desks.
          paint *= 1. - .8 * step(abs(cell.x), .03) * step(.80, side.y) * step(side.y, .9);
          float chair = step(length(vec2(max(abs(cell.x - .1) - .09, 0.), max(abs(side.y - .78) - .16, 0.))), .07) * step(.5, cellHash(vec2(desk, 7.)));
          float lit = step(max(screen.x, screen.y), 0.), row = floor(cell.y * 26.);
          float line = step(cell.x + .28, .14 + .36 * cellHash(vec2(row, desk))) * step(-.28, cell.x) * step(.45, fract(cell.y * 26.));
          paint *= 1. - lit;
          paint = mix(paint, vec3(.02, .022, .03), chair);
          screens = lit * (1. - chair) * mix(vec3(.004), mix(vec3(.035, .075, .16), vec3(.42, .62, .95), line * .8), awake);
        }
        paint *= mix(.3, 1., smoothstep(.08, .12, side.y));
      }
      vec3 bulb = vec3((floor(from.x / 2.45) + .5) * 2.45, room.y - .42, 1.9);
      vec3 gap = hit - bulb;
      gap.x = (fract(hit.x / 2.45) - .5) * 2.45;
      float glow = 1.7 / (.5 + dot(gap, gap));
      // The pendant itself, seen where the ray passes closest to it.
      float nearest = clamp(dot(bulb - from, into) / dot(into, into), 0., reach);
      float pendant = smoothstep(.10, .05, length(from + into * nearest - bulb));
      vec3 lamplight = mix(vec3(1., .55, .22), vec3(1., .68, .38), seed);
      vec3 inside = paint * lamplight * (glow + .20) + lamplight * pendant * 3.6;
      inside = inside * mix(1., .62, smoothstep(1., .2, from.y)) + screens;
      ${warm ? 'totalEmissiveRadiance = inside * 3.;' : `
      totalEmissiveRadiance = inside * (door ? 1.5 : mix(.05, .62, step(.6, seed)));`}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      diffuseColor.rgb = vec3(.012, .016, .022);
      roughnessFactor = .07;`);
};

function skylineShader(shader: Shader) {
  place(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <emissivemap_fragment>', `
      vec3 face = normalize(vFace);
      float upright = 1. - step(.5, abs(face.y));
      vec2 at = faceUv(vWorld, face);
      vec2 tower = floor(vWorld.xz / 9.);
      // Small panes make these near blocks read as large buildings far away.
      vec2 grid = at / mix(vec2(.40, .52), vec2(.62, .46), cellHash(tower));
      vec2 cell = floor(grid), pane = fract(grid);
      float detail = clamp(1.4 - length(fwidth(grid)) * 1.6, 0., 1.);
      float shape = smoothstep(.12, .2, pane.x) * smoothstep(.9, .82, pane.x) * smoothstep(.2, .3, pane.y) * smoothstep(.86, .76, pane.y);
      shape = mix(.45, shape, detail);
      // Whole floors stay late at work, and single rooms are scattered around them.
      float office = step(.80, cellHash(vec2(cell.y, tower.x + tower.y * 7.)));
      float lit = step(mix(.80, .30, office), cellHash(cell + tower));
      vec3 lamp = mix(vec3(1., .56, .24), vec3(.62, .76, 1.), step(.78, cellHash(cell + 9.)));
      diffuseColor.rgb *= mix(1., .55, shape * upright) * (.7 + .6 * texture2D(uNoise, at * .05).r);
      totalEmissiveRadiance += upright * lamp * shape * (lit * (.12 + .62 * cellHash(cell + 3.)) + .006);
      totalEmissiveRadiance += upright * vec3(.30, .14, .07) * exp(-vWorld.y * .5) * .5;`);
}

const surfaces: [RegExp, Finish][] = [
  [/^Limestone$/, 'stone'], [/^Brick$/, 'brick'], [/^(Graphite|Basalt)$/, 'concrete'],
  [/^(Bronze|Blackened steel)$/, 'metal'], [/^Planting soil$/, 'soil'],
];

/** Relights the cached campus for dusk. Safe to repeat on every visit, at either quality. `plain` skips the surface shaders. */
export function dressCampus(scene: Object3D, high: boolean, plain: boolean) {
  const ground: Mesh[] = [];
  baked.value = high ? 0 : 1;
  scene.traverse((object) => {
    const mesh = object as Mesh;
    if (!mesh.isMesh) return;
    const material = mesh.material as MeshStandardMaterial;
    const { name } = material;
    mesh.receiveShadow = true;
    mesh.castShadow = !/Asphalt|aving|Distant|soil/i.test(name);
    // Trees.tsx grows these beds instead, and the towers' shader draws their windows.
    if (!plain && /^Landscape.*(Foliage|Leaves|Brick|glass)/.test(mesh.name)) mesh.visible = false;
    const wet = /^(Asphalt|Paving|Light paving)$/.test(name);
    // Meshes on the mirror plane would block the mirrored view, and wet ones
    // would sample the target while it is being drawn.
    if (wet || (/^(Plaza|Landscape)/.test(mesh.name) && /Asphalt|aving|Basalt|Graphite|Bronze|Amber|soil/i.test(name))) ground.push(mesh);
    if (name === 'Amber light') {
      material.emissive = new Color('#ffa24a');
      material.emissiveIntensity = high ? 2.1 : 1.5;
    }
    if (name === 'Bronze') {
      material.color.set('#8a5a37');
      material.metalness = high ? 0.85 : 0.3;
    }
    if (name === 'Blackened steel') material.metalness = high ? 0.7 : 0.2;
    if (name === 'Asphalt') material.color.set('#262a33');
    if (name === 'Warm glass') {
      material.emissive = new Color('#ff9a45');
      material.emissiveIntensity = 1.2;
    }
    if (plain) return;
    const finish = surfaces.find(([pattern]) => pattern.test(name))?.[1];
    const compile = wet ? wetShader
      : finish ? surfaceShader(finish)
        : name === 'Warm glass' || name === 'Blue glass' ? glassShader(name === 'Warm glass')
          : name === 'Distant facade' ? skylineShader : null;
    if (!compile || material.userData.dressed) return;
    material.userData.dressed = true;
    material.onBeforeCompile = compile;
    // Three tells programs apart by this function's source, which the finishes share.
    material.customProgramCacheKey = () => `campus ${name}`;
  });
  wetStone.ground = ground;
}
