import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Texture } from 'three';

const FONT = 'Archivo, system-ui, sans-serif';
const SMALLEST = 18;

/** A picture for a board that the Blender script made with `room.print`. Keep the board's proportions. */
export function paint(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (context) draw(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Paints a room's boards once and disposes them with the room. `make` must come from outside the component. */
export function usePrints(make: () => Record<string, Texture>) {
  const prints = useMemo(make, [make]);
  useEffect(() => () => Object.values(prints).forEach((texture) => texture.dispose()), [prints]);
  return prints;
}

function wrap(context: CanvasRenderingContext2D, text: string, width: number) {
  return text.split(/\s+/).reduce<string[]>((lines, word) => {
    const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
    return lines.length && context.measureText(joined).width <= width ? [...lines.slice(0, -1), joined] : [...lines, word];
  }, []);
}

type Lettering = { x: number; y: number; width: number; size: number; weight?: number; maxLines?: number; expanded?: boolean };

/** Writes text at the largest size that fits, and returns the y below its last line. */
export function write(context: CanvasRenderingContext2D, text: string, { x, y, width, size, weight = 500, maxLines = 3, expanded = false }: Lettering) {
  context.fontStretch = expanded ? 'expanded' : 'normal';
  const fit = (fitted: number): string[] => {
    context.font = `${weight} ${fitted}px ${FONT}`;
    const lines = wrap(context, text, width);
    return lines.length > maxLines || lines.some((line) => context.measureText(line).width > width) ? [] : lines;
  };
  let fitted = size;
  while (fitted > SMALLEST && !fit(fitted).length) fitted -= 2;
  const lines = fit(fitted).length ? fit(fitted) : wrap(context, text, width);
  lines.forEach((line, index) => context.fillText(line, x, y + fitted + index * fitted * 1.16));
  return y + fitted + (lines.length - 1) * fitted * 1.16;
}
