import { CanvasTexture, SRGBColorSpace } from 'three';

/** Paints a building sign with the system font, so no font download or CSP change is needed. */
export function makeSign(title: string, label: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  if (context) {
    context.fillStyle = '#18181b';
    context.fillRect(0, 0, 512, 160);
    context.fillStyle = '#ff6a00';
    context.fillRect(0, 150, 512, 10);
    context.fillStyle = '#f5f5f7';
    context.font = '600 58px system-ui, sans-serif';
    context.fillText(title, 28, 72);
    context.fillStyle = '#a1a1aa';
    context.font = '30px system-ui, sans-serif';
    context.fillText(label, 30, 122);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
