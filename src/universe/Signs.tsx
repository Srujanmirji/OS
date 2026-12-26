import { useEffect, useMemo } from 'react';
import { CanvasTexture, PlaneGeometry, SRGBColorSpace } from 'three';
import type { BufferGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Point } from '../world/room';
import { buildings } from './buildings';
import { makeCityNames, makeSign, NAME_BAND } from './sign';

// Finger plates on the post, in the order of the buildings. The lowest hangs above the follow camera.
const BOARD_HEIGHTS = [3.93, 3.52, 3.11, 2.7];
/** Pixels of plain board between pictures, so that small copies of the sheet do not run into one another. */
const GUTTER = 32;

/** Every sign in the plaza as one shape with one picture, since phones have few draws to spend. */
function makeSigns(post: Point) {
  const signs = buildings.map(({ title, label }) => makeSign(title, label).image as HTMLCanvasElement);
  // ಹುಬ್ಬಳ್ಳಿ and ಧಾರವಾಡ go across the Institute, on the bare band above its columns.
  const names = makeCityNames().image as HTMLCanvasElement;
  const { width, height } = signs[0]!;
  const sheet = document.createElement('canvas');
  sheet.width = names.width;
  sheet.height = names.height + (height + GUTTER) * signs.length / 2;
  const context = sheet.getContext('2d');
  if (context) {
    context.fillStyle = '#14151c';
    context.fillRect(0, 0, sheet.width, sheet.height);
  }
  /** Puts a picture on the sheet, and returns a maker of planes that show it. */
  const place = (picture: HTMLCanvasElement, left: number, top: number) => {
    context?.drawImage(picture, left, top);
    return (across: number, up: number) => {
      const plane = new PlaneGeometry(across, up);
      const uv = plane.getAttribute('uv');
      for (let i = 0; i < uv.count; i += 1) {
        uv.setXY(i, (left + uv.getX(i) * picture.width) / sheet.width, 1 - (top + (1 - uv.getY(i)) * picture.height) / sheet.height);
      }
      return plane;
    };
  };
  const parts: BufferGeometry[] = [place(names, 0, 0)(...NAME_BAND).translate(0, 6.43, -17.86)];
  buildings.forEach(({ position, size, facing }, index) => {
    const show = place(signs[index]!, index % 2 * width, names.height + GUTTER + (index >> 1) * (height + GUTTER));
    parts.push(show(3.2, 1).translate(0, 3.39, size[2] / 2 + 0.37).rotateY(facing).translate(...position));
    for (const turn of [0, Math.PI]) {
      parts.push(show(1.2, 0.375).rotateY(turn).translate(0.72, 0, turn ? -0.028 : 0.028)
        .rotateY(Math.atan2(position[0], position[2]) - Math.PI / 2).translate(post[0], post[1] + BOARD_HEIGHTS[index]!, post[2]));
    }
  });
  const geometry = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  const texture = new CanvasTexture(sheet);
  texture.colorSpace = SRGBColorSpace;
  // Finger plates and far facades are read at a slant. Three caps this at what the device can do.
  texture.anisotropy = 8;
  return { geometry, texture };
}

export function Signs({ post }: { post: Point }) {
  const { geometry, texture } = useMemo(() => makeSigns(post), [post]);
  useEffect(() => () => { geometry.dispose(); texture.dispose(); }, [geometry, texture]);
  return <mesh name="Plaza_Signs" geometry={geometry}><meshBasicMaterial map={texture} toneMapped={false} fog={false} /></mesh>;
}
