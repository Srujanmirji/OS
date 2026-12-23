import { CanvasTexture, SRGBColorSpace } from 'three';

/** Paints a building sign. The plaza loads Archivo before its canvas, so the lettering matches the interface. */
export function makeSign(title: string, label: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 320;
  const context = canvas.getContext('2d');
  if (context) {
    context.scale(2, 2);
    context.fillStyle = '#14151c';
    context.fillRect(0, 0, 512, 160);
    context.fillStyle = '#ff6a00';
    context.fillRect(0, 150, 512, 10);
    context.fillStyle = '#f6e9d2';
    context.fontStretch = 'expanded';
    context.font = '800 54px Archivo, system-ui, sans-serif';
    context.fillText(title, 28, 70);
    context.fillStyle = '#cdbfa9';
    context.fontStretch = 'normal';
    context.font = '500 36px Archivo, system-ui, sans-serif';
    context.fillText(label, 30, 123);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // Finger plates and far facades are read at a slant. Three caps this at what the device can do.
  texture.anisotropy = 8;
  return texture;
}
