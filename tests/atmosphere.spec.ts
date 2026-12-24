import { expect, test } from '@playwright/test';
import { MeshBasicMaterial, ShaderChunk, ShaderLib } from 'three';
import type { WebGLProgramParametersWithUniforms, WebGLRenderer } from 'three';
import { makeNoise } from '../src/universe/atmosphere';
import { Grade } from '../src/world/grade';

test('the shared grade and haze replace the shader chunks this Three release ships', () => {
  expect(Grade).toBeGreaterThan(0);
  expect(ShaderChunk.tonemapping_pars_fragment).toContain('vec3 film = ACESFilmicToneMapping( color );');
  expect(ShaderChunk.fog_fragment).toContain('duskHorizon');
  expect(ShaderChunk.fog_vertex).toContain('vFogRay');
});

test('only materials that opt out of tone mapping undo the grade, in a program of their own', () => {
  const compile = (material: MeshBasicMaterial) => {
    const shader = { uniforms: {}, fragmentShader: ShaderLib.basic.fragmentShader } as WebGLProgramParametersWithUniforms;
    material.onBeforeCompile(shader, {} as WebGLRenderer);
    return shader;
  };
  const sign = new MeshBasicMaterial({ toneMapped: false }), wall = new MeshBasicMaterial();
  expect(compile(sign).fragmentShader).toContain('gl_FragColor.rgb = undevelop( gl_FragColor.rgb );');
  expect(compile(sign).uniforms).toHaveProperty('uDeveloping');
  expect(compile(wall).fragmentShader).toBe(ShaderLib.basic.fragmentShader);
  expect(sign.customProgramCacheKey()).not.toBe(wall.customProgramCacheKey());
});

test('cloud noise spans its range and tiles without a seam', () => {
  const texture = makeNoise();
  const { data, width, height } = texture.image as { data: Uint8Array; width: number; height: number };
  for (let channel = 0; channel < 3; channel += 1) {
    const at = (x: number, y: number) => data[(y * width + x) * 4 + channel] ?? 0;
    let seam = 0, inside = 0, low = 255, high = 0;
    for (let y = 0; y < height; y += 1) {
      seam += Math.abs(at(width - 1, y) - at(0, y));
      inside += Math.abs(at(width / 2, y) - at(width / 2 + 1, y));
      for (let x = 0; x < width; x += 1) {
        low = Math.min(low, at(x, y));
        high = Math.max(high, at(x, y));
      }
    }
    expect(seam).toBeLessThan(inside * 2.5);
    expect([low, high]).toEqual([0, 255]);
  }
  texture.dispose();
});
