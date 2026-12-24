import type { Object3D } from 'three';

/** Accepted names per joint, compared without case, punctuation or a Mixamo prefix. */
const names = {
  pelvis: ['pelvis', 'hips', 'hip'],
  chest: ['chest', 'upperchest', 'spine2', 'spine03', 'spine3', 'spine1', 'spine02', 'spine'],
  neck: ['neck', 'neck01', 'neck1'],
  head: ['head'],
  armL: ['arml', 'leftarm', 'upperarml', 'leftupperarm'],
  armR: ['armr', 'rightarm', 'upperarmr', 'rightupperarm'],
  forearmL: ['forearml', 'leftforearm', 'lowerarml', 'leftlowerarm'],
  forearmR: ['forearmr', 'rightforearm', 'lowerarmr', 'rightlowerarm'],
  handL: ['handl', 'lefthand'],
  handR: ['handr', 'righthand'],
  thighL: ['thighl', 'leftupleg', 'upperlegl', 'leftupperleg', 'uplegl'],
  thighR: ['thighr', 'rightupleg', 'upperlegr', 'rightupperleg', 'uplegr'],
  shinL: ['shinl', 'leftleg', 'lowerlegl', 'leftlowerleg', 'calfl', 'legl'],
  shinR: ['shinr', 'rightleg', 'lowerlegr', 'rightlowerleg', 'calfr', 'legr'],
  footL: ['footl', 'leftfoot'],
  footR: ['footr', 'rightfoot'],
  toeL: ['toel', 'balll', 'lefttoebase', 'lefttoe'],
  toeR: ['toer', 'ballr', 'righttoebase', 'righttoe'],
} as const;

export type Joint = keyof typeof names;

/** Missing joints stay undefined, which switches off only the layer that needs them. */
export function findBones(root: Object3D): Partial<Record<Joint, Object3D>> {
  const found = new Map<string, Object3D>();
  root.traverse((node) => {
    if (!('isBone' in node)) return;
    const key = node.name.toLowerCase().replace(/^mixamorig\d*/, '').replace(/[^a-z0-9]/g, '');
    if (key && !found.has(key)) found.set(key, node);
  });
  return Object.fromEntries((Object.keys(names) as Joint[]).flatMap((joint) => {
    const bone = names[joint].map((name) => found.get(name)).find(Boolean);
    return bone ? [[joint, bone]] : [];
  }));
}
