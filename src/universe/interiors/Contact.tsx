import { useFrame } from '@react-three/fiber';
import { use, useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { ExtrudeGeometry, MeshStandardMaterial, Path, Shape } from 'three';
import type { Group } from 'three';
import manifest from '../../../art/exports/rooms/contact/manifest.json' with { type: 'json' };
import { portfolio } from '../../content/portfolio';
import { StudioAsset } from '../../world/StudioAsset';
import { makeSign } from '../sign';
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

/** The plaza's sign: a night plate with the orange rule along its foot. */
function plate(context: CanvasRenderingContext2D, width: number, height: number) {
  context.fillStyle = PLATE;
  context.fillRect(0, 0, width, height);
  context.fillStyle = ORANGE;
  context.fillRect(0, height - 20, width, 20);
}

const profileSign = (label: string, href: string) => paint(1024, 673, (context) => {
  plate(context, 1024, 673);
  context.fillStyle = CREAM;
  const line = { x: 56, width: 912, maxLines: 1 };
  write(context, label, { ...line, y: 70, size: 176, width: 760, weight: 800, expanded: true });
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

const emailScreen = (address: string) => paint(1280, 721, (context) => {
  const at = address.lastIndexOf('@');
  plate(context, 1280, 721);
  context.fillStyle = DIM;
  write(context, 'Email', { x: 54, y: 48, width: 600, size: 72, weight: 600 });
  context.fillStyle = CREAM;
  const line = { x: 48, width: 1184, size: 190, weight: 800, maxLines: 1, expanded: true };
  const y = write(context, address.slice(0, at), { ...line, y: 160 });
  write(context, address.slice(at), { ...line, y: y + 30 });
  // A quiet level trace, as a studio display shows between programmes.
  context.fillStyle = '#4a4742';
  for (let x = 54; x < 1226; x += 12) {
    const tall = 4 + 40 * Math.abs(Math.sin(x * 0.011) * Math.sin(x * 0.083 + 1) * Math.cos(x * 0.031));
    context.fillRect(x, 640 - tall, 6, tall * 2);
  }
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

const ignore = () => undefined;

function Scene({ high, reducedMotion }: { high: boolean; reducedMotion: () => boolean }) {
  return (
    <>
      <RoomShell room={room} high={high} prints={usePrints(makePrints)} />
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
