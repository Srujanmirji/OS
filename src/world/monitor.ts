import { CanvasTexture, SRGBColorSpace } from 'three';

export function makeMonitor() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 288;
  const context = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  function paint(state: 'off' | 'boot' | 'guest') {
    if (!context) return;
    context.fillStyle = state === 'off' ? '#101416' : '#18181b';
    context.fillRect(0, 0, 512, 288);
    if (state === 'boot') {
      context.fillStyle = '#f5f5f7';
      context.font = '600 25px monospace';
      context.fillText('SRUJAN OS', 28, 48);
      context.fillStyle = '#a1a1aa';
      context.font = '18px system-ui';
      context.fillText('Starting guest session', 28, 118);
      context.fillStyle = '#45454b';
      context.fillRect(28, 69, 456, 1);
      context.fillStyle = '#ff6a00';
      context.fillRect(28, 146, 118, 5);
    }
    texture.needsUpdate = true;
  }

  paint('off');
  return { texture, paint };
}
