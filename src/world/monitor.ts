import { CanvasTexture, SRGBColorSpace } from 'three';
import { MONITOR_SIZE } from './room';

export function makeMonitor() {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(288 * MONITOR_SIZE.width / MONITOR_SIZE.height);
  canvas.height = 288;
  const context = canvas.getContext('2d');
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;

  function paint(state: 'off' | 'boot' | 'plaza') {
    if (!context) return;
    context.fillStyle = state === 'off' ? '#101416' : '#18181b';
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (state === 'boot') {
      context.fillStyle = '#f5f5f7';
      context.font = '600 25px monospace';
      context.fillText('SRUJAN OS', 28, 48);
      context.fillStyle = '#a1a1aa';
      context.font = '18px system-ui';
      context.fillText('Opening Srujan Universe', 28, 118);
      context.fillStyle = '#45454b';
      context.fillRect(28, 69, canvas.width - 56, 1);
      context.fillStyle = '#ff6a00';
      context.fillRect(28, 146, 118, 5);
    }
    texture.needsUpdate = true;
  }

  paint('off');
  return { texture, paint };
}
