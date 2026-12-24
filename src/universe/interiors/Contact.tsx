import { useFrame } from '@react-three/fiber';
import { use, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, ExtrudeGeometry, MeshStandardMaterial, Path, Shape } from 'three';
import type { Group } from 'three';
import manifest from '../../../art/exports/rooms/contact/manifest.json' with { type: 'json' };
import { portfolio } from '../../content/portfolio';
import { StudioAsset } from '../../world/StudioAsset';
import { makeSign } from '../sign';
import { ContactShadow } from './ContactShadow';
import { paint, usePrints, write } from './prints';
import { RoomShell } from './RoomShell';
import { loadRoom, readManifest } from './shellFiles';
import type { Interior } from './types';

// Modelled and baked by art/source/blender/rooms-v2/contact.py. Move furniture there, not here.
const room = readManifest(manifest);

// ponytail: the wall has two light boxes; a third profile needs another. The contact page lists every link.
const links = portfolio.links.slice(0, 2);
const { email } = portfolio;

const PLATE = '#14151c';
const CREAM = '#f6e9d2';
const DIM = '#cdbfa9';
const ORANGE = '#ff6a00';

/** The light box's face: a night plate over tubes, so it glows unevenly, with the plaza's orange rule along its foot. */
function litPlate(context: CanvasRenderingContext2D, width: number, height: number) {
  context.fillStyle = PLATE;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = 'lighter';
  for (const [x, y, reach] of [[0.27, 0.3, 0.62], [0.76, 0.42, 0.55], [0.5, 0.95, 0.5]] as const) {
    const glow = context.createRadialGradient(x * width, y * height, 0, x * width, y * height, reach * width);
    glow.addColorStop(0, 'rgba(40, 34, 34, .5)');
    glow.addColorStop(1, 'rgba(40, 34, 34, 0)');
    context.fillStyle = glow;
    context.fillRect(0, 0, width, height);
  }
  context.globalCompositeOperation = 'source-over';
  context.fillStyle = ORANGE;
  context.fillRect(0, height - 14, width, 14);
}

const profileSign = (label: string, href: string) => paint(1024, 673, (context) => {
  litPlate(context, 1024, 673);
  // Light creeps out round letters cut from a lit face.
  context.shadowColor = 'rgba(255, 178, 104, .55)';
  context.shadowBlur = 26;
  context.fillStyle = CREAM;
  const line = { x: 56, width: 912, maxLines: 1 };
  write(context, label, { ...line, y: 70, size: 176, width: 760, weight: 800, expanded: true });
  context.shadowBlur = 14;
  context.fillStyle = DIM;
  // The site above, the name below: one long line would be too small to read from the door.
  const [site = '', ...rest] = href.replace(/^https:\/\/(www\.)?|\/$/g, '').split('/');
  const y = write(context, `${site}/`, { ...line, y: 322, size: 112, weight: 600 });
  write(context, rest.join('/'), { ...line, y: y + 24, size: 112, weight: 600 });
  // The arrow that marks a link leaving the site, as on the contact page.
  context.strokeStyle = ORANGE;
  context.lineWidth = 18;
  context.stroke(new Path2D('M864 164 950 78M876 78H950V152'));
});

/** Two level bars, as on any broadcast display. `level` is the share that is lit. */
function levelBars(context: CanvasRenderingContext2D, x: number, y: number, levels: readonly number[]) {
  const cells = 30;
  levels.forEach((level, row) => {
    for (let cell = 0; cell < cells; cell += 1) {
      const color = cell > 25 ? '#d2553a' : cell > 19 ? '#d3a244' : '#5f9c74';
      context.fillStyle = cell < level * cells ? color : '#23272d';
      context.fillRect(x + cell * 15, y + row * 26, 11, 17);
    }
  });
}

/** The studio display: an editor's screen with the address where the programme's title would be. */
const emailScreen = (address: string) => paint(1280, 721, (context) => {
  const at = address.lastIndexOf('@');
  const back = context.createLinearGradient(0, 0, 0, 721);
  back.addColorStop(0, '#151a21');
  back.addColorStop(1, '#0c0f14');
  context.fillStyle = back;
  context.fillRect(0, 0, 1280, 721);
  context.fillStyle = '#1b2129';
  context.fillRect(0, 0, 1280, 116);
  context.fillRect(0, 586, 1280, 135);
  context.fillStyle = DIM;
  write(context, 'Email', { x: 48, y: 18, width: 600, size: 72, weight: 600 });
  levelBars(context, 782, 37, [0.62, 0.71]);
  context.fillStyle = CREAM;
  const line = { x: 48, width: 1184, size: 190, weight: 800, maxLines: 1, expanded: true };
  const y = write(context, address.slice(0, at), { ...line, y: 142 });
  write(context, address.slice(at), { ...line, y: y + 30 });
  // The recording on its timeline: what has played is brighter than what is to come.
  const head = 806;
  for (let x = 24; x < 1258; x += 8) {
    const tall = 3 + 52 * Math.abs(Math.sin(x * 0.011) * Math.sin(x * 0.083 + 1) * Math.cos(x * 0.031));
    context.fillStyle = x < head ? '#7f9fb0' : '#3f4c57';
    context.fillRect(x, 653 - tall, 5, tall * 2);
  }
  context.fillStyle = CREAM;
  context.fillRect(head, 592, 4, 122);
});

const lampGlass = () => paint(384, 128, (context) => {
  context.fillStyle = '#4a130c';
  context.fillRect(0, 0, 384, 128);
  context.fillStyle = '#e8b9a0';
  context.textAlign = 'center';
  write(context, 'ON AIR', { x: 192, y: 26, width: 330, size: 78, weight: 800, maxLines: 1, expanded: true });
});

const makePrints = () => ({
  ...(email && { Email: emailScreen(email) }),
  ...Object.fromEntries(links.map(({ label, href }, index) => [`Profile ${index + 1}`, profileSign(label, href)])),
  Lamp: lampGlass(),
  Exit: makeSign('Way out', 'Back to the plaza'),
});

const REEL = { radius: 0.092, hub: 0.026, turnsPerSecond: 0.32 };

/** A three-spoke tape reel, 6 mm thick. */
function makeReel() {
  const reel = new Shape().absarc(0, 0, REEL.radius, 0, Math.PI * 2);
  for (let index = 0; index < 3; index += 1) {
    const from = (index * Math.PI * 2) / 3 + 0.28;
    const to = from + (Math.PI * 2) / 3 - 0.56;
    reel.holes.push(new Path().absarc(0, 0, REEL.radius * 0.82, from, to, false).absarc(0, 0, REEL.hub * 1.35, to, from, true));
  }
  return new ExtrudeGeometry(reel, { depth: 0.004, bevelSize: 0.0012, bevelThickness: 0.001, bevelSegments: 1, curveSegments: 24 });
}

/** The tape machine is the one thing that moves. It stands still for reduced motion. */
function Reels({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  // Without the machine they would hang in the air, so they wait for the room's files and share their fate.
  use(loadRoom(room, high));
  const group = useRef<Group>(null);
  const art = useMemo(() => ({
    geometry: makeReel(), material: new MeshStandardMaterial({ color: '#b9b6ae', metalness: 0.75, roughness: 0.38 }),
  }), []);
  useEffect(() => () => {
    art.geometry.dispose();
    art.material.dispose();
  }, [art]);
  useFrame((_, delta) => {
    if (reducedMotion()) return;
    group.current?.children.forEach((reel) => { reel.rotation.z -= Math.min(delta, 0.05) * REEL.turnsPerSecond * Math.PI * 2; });
  });
  return (
    <group ref={group}>
      {['Left reel', 'Right reel'].map((name) => room.anchors[name]).map((anchor) => anchor && (
        <mesh key={anchor.position.join()} geometry={art.geometry} material={art.material} position={anchor.position} rotation={[0, anchor.yaw, 0]} />
      ))}
    </group>
  );
}

const { Email: display } = room.prints;

/** The display's matt glass. It only adds what it mirrors: the lamps and the room, blurred. */
function DisplayGlass() {
  if (!display) return null;
  const [x, y, z] = display.position;
  return (
    <mesh position={[x, y, z + 0.004]}>
      <planeGeometry args={[display.width, display.height]} />
      <meshPhysicalMaterial color="#000000" roughness={0.38} specularIntensity={0.45} envMapIntensity={0.9} blending={AdditiveBlending} transparent depthWrite={false} />
    </mesh>
  );
}

const ignore = () => undefined;

function Scene({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  return (
    <>
      <RoomShell room={room} high={high} prints={usePrints(makePrints)} />
      {high && <DisplayGlass />}
      <ContactShadow body={high} />
      <StudioAsset fallback={null} onFailure={ignore}>
        <Reels high={useDeferredValue(high)} reducedMotion={reducedMotion} />
      </StudioAsset>
    </>
  );
}

export const Contact: Interior = {
  size: room.size,
  solids: room.solids,
  exhibits: [
    ...(email ? [{ title: 'Email', ...room.spots.Email! }] : []),
    ...links.map(({ label }, index) => ({ title: label, ...room.spots[`Profile ${index + 1}`]! })),
  ],
  Scene,
};
