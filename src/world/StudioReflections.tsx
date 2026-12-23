import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { BackSide, BoxGeometry, Color, Mesh, MeshBasicMaterial, PMREMGenerator, Scene, Vector3 } from 'three';
import { wallSpots } from './studioMaterials';

type Panel = [size: [number, number, number], at: [number, number, number], glow: [number, number, number]];

/** The studio's own light shapes: blue window, timber alcove, task lamp, shelves and ceiling spots. */
const panels: Panel[] = [
  [[6, 0.02, 7.2], [0, 0.01, 1.1], [0.085, 0.052, 0.034]],
  [[0.04, 1.5, 2.5], [2.96, 1.7, 0.33], [0.32, 0.40, 0.95]],
  [[3.2, 2, 0.04], [0, 1.7, -2.45], [0.42, 0.17, 0.07]],
  [[3.1, 0.05, 0.05], [0, 2.72, -2.4], [7, 3.4, 1.25]],
  [[0.25, 0.05, 0.25], [-0.83, 1.32, -1.75], [16, 9, 3.8]],
  [[0.5, 0.5, 0.04], [2.17, 1.2, -1.6], [1.1, 0.55, 0.2]],
  ...wallSpots.map(({ x, z }): Panel => [[0.16, 0.02, 0.16], [x, 2.98, z], [14, 8, 3.8]]),
];

function bakeStudio(generator: PMREMGenerator) {
  const scene = new Scene();
  const box = new BoxGeometry();
  const shell = new Mesh(box, new MeshBasicMaterial({ color: new Color(0.060, 0.056, 0.062), side: BackSide }));
  shell.scale.set(6, 3, 7.2);
  shell.position.set(0, 1.5, 1.1);
  const parts = [shell, ...panels.map(([size, at, glow]) => {
    const panel = new Mesh(box, new MeshBasicMaterial({ color: new Color(...glow) }));
    panel.scale.set(...size);
    panel.position.set(...at);
    return panel;
  })];
  scene.add(...parts);
  const probe = generator.fromScene(scene, 0.02, 0.05, 12, { position: new Vector3(0, 1.1, 0.3) });
  box.dispose();
  parts.forEach(({ material }) => material.dispose());
  return probe;
}

export function StudioReflections({ enabled }: { enabled: boolean }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    if (!enabled) return;
    const generator = new PMREMGenerator(gl);
    const probe = bakeStudio(generator);
    const previous = scene.environment;
    const previousIntensity = scene.environmentIntensity;
    scene.environment = probe.texture;
    scene.environmentIntensity = 0.8;
    generator.dispose();
    return () => {
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
      probe.dispose();
    };
  }, [enabled, gl, scene]);
  return null;
}
