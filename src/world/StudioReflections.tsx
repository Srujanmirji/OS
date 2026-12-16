import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { DataTexture, EquirectangularReflectionMapping, LinearFilter, PMREMGenerator, Vector3 } from 'three';

function makeStudioProbe() {
  const width = 128;
  const height = 64;
  const pixels = new Uint8Array(width * height * 4);
  const direction = new Vector3();
  const window = new Vector3(1, 0.25, 0.05).normalize();
  const cove = new Vector3(-0.25, 0.70, -1).normalize();
  for (let y = 0; y < height; y++) {
    const latitude = Math.PI * (y / (height - 1) - 0.5);
    for (let x = 0; x < width; x++) {
      const longitude = 2 * Math.PI * (x / (width - 1) - 0.5);
      direction.set(Math.cos(latitude) * Math.cos(longitude), Math.sin(latitude),
        Math.cos(latitude) * Math.sin(longitude));
      const daylight = Math.max(0, direction.dot(window)) ** 13;
      const tungsten = Math.max(0, direction.dot(cove)) ** 23;
      const ceiling = Math.max(0, direction.y) * 10;
      const offset = (y * width + x) * 4;
      pixels[offset] = 13 + ceiling + 58 * daylight + 142 * tungsten;
      pixels[offset + 1] = 14 + ceiling + 77 * daylight + 82 * tungsten;
      pixels[offset + 2] = 15 + ceiling + 104 * daylight + 41 * tungsten;
      pixels[offset + 3] = 255;
    }
  }
  const texture = new DataTexture(pixels, width, height);
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.mapping = EquirectangularReflectionMapping;
  texture.needsUpdate = true;
  return texture;
}

export function StudioReflections({ enabled }: { enabled: boolean }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    if (!enabled) return;
    const source = makeStudioProbe();
    const generator = new PMREMGenerator(gl);
    const probe = generator.fromEquirectangular(source);
    const previous = scene.environment;
    const previousIntensity = scene.environmentIntensity;
    scene.environment = probe.texture;
    scene.environmentIntensity = 0.46;
    source.dispose();
    generator.dispose();
    return () => {
      scene.environment = previous;
      scene.environmentIntensity = previousIntensity;
      probe.dispose();
    };
  }, [enabled, gl, scene]);
  return null;
}
