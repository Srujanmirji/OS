import { CanvasTexture, SRGBColorSpace } from 'three';

/** Hubballi and Dharwad, the twin cities this plaza stands for. */
export const CITY_NAMES = ['ಹುಬ್ಬಳ್ಳಿ', 'ಧಾರವಾಡ'] as const;
/** Metres of the band across the Institute, above its columns. */
export const NAME_BAND = [12.4, 0.88] as const;

/** Carves both names, one over each half of the building. */
export function makeCityNames() {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = Math.round(canvas.width * NAME_BAND[1] / NAME_BAND[0]);
  const context = canvas.getContext('2d');
  if (context) {
    const { width, height } = canvas;
    context.fillStyle = '#561a10';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#f6e9d2';
    context.textAlign = 'center';
    context.font = `800 ${height}px "Noto Sans Kannada", system-ui, sans-serif`;
    // Second consonants hang below the line, so the ink is measured and fitted instead of the line height.
    const inks = CITY_NAMES.map((name) => context.measureText(name));
    const above = Math.max(...inks.map((ink) => ink.actualBoundingBoxAscent)), below = Math.max(...inks.map((ink) => ink.actualBoundingBoxDescent));
    const fit = Math.min(height * 0.9 / (above + below), width * 0.37 / Math.max(...inks.map((ink) => ink.width)));
    CITY_NAMES.forEach((name, index) => {
      context.setTransform(fit, 0, 0, fit, width * (index ? 0.655 : 0.345), height / 2 + (above - below) / 2 * fit);
      context.fillText(name, 0, 0);
    });
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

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
    // The second line must survive the walk across the plaza, where the whole sign is about 100 pixels wide.
    context.fillStyle = '#e2d5bf';
    context.fontStretch = 'normal';
    context.letterSpacing = '0.8px';
    context.font = '600 42px Archivo, system-ui, sans-serif';
    context.fillText(label, 29, 126);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  // Finger plates and far facades are read at a slant. Three caps this at what the device can do.
  texture.anisotropy = 8;
  return texture;
}
