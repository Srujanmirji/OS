import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending, BackSide, CanvasTexture, HalfFloatType, Mesh, PerspectiveCamera, PMREMGenerator,
  Scene, ShaderMaterial, SphereGeometry, Vector3, WebGLRenderTarget,
} from 'three';
import { buildings, doorstep, lamps } from './buildings';
import { wetStone } from './campusMaterials';

const SKY_RADIUS = 130;

function makeSky() {
  const material = new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: new Vector3(-0.55, 0.02, -1).normalize() } },
    vertexShader: `varying vec3 vDirection;
      void main() { vDirection = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 vDirection; uniform vec3 sun;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.7))) * 43758.5); }
      void main() {
        vec3 view = normalize(vDirection);
        float height = max(view.y, 0.);
        vec3 color = mix(vec3(.26, .125, .075), vec3(.085, .095, .15), smoothstep(0., .16, height));
        color = mix(color, vec3(.020, .045, .105), smoothstep(.1, .42, height));
        color = mix(color, vec3(.004, .010, .032), smoothstep(.4, 1., height));
        float glow = max(dot(view, sun), 0.);
        color += vec3(1., .36, .10) * (pow(glow, 5.) * .34 + pow(glow, 40.) * .5) * (1. - smoothstep(0., .5, height));
        vec3 grid = view * 110., cell = floor(grid);
        float star = step(.996, hash(cell)) * smoothstep(.16, .03, length(fract(grid) - .5)) * smoothstep(.2, .6, height);
        gl_FragColor = vec4(color + star * (.3 + hash(cell + 2.)) * .8, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new Mesh(new SphereGeometry(SKY_RADIUS, 32, 24), material);
  sky.name = 'Dusk_Sky';
  sky.frustumCulled = false;
  return sky;
}

/** The dusk dome. `probe` also bakes reflections from it, which costs every lit pixel a lookup. */
function Sky({ probe: bakes }: { probe: boolean }) {
  const { gl, scene } = useThree();
  const sky = useMemo(makeSky, []);
  useEffect(() => () => {
    sky.geometry.dispose();
    sky.material.dispose();
  }, [sky]);
  useEffect(() => {
    if (!bakes) return;
    const probeScene = new Scene();
    const dome = new Mesh(sky.geometry, sky.material);
    probeScene.add(dome);
    const generator = new PMREMGenerator(gl);
    const probe = generator.fromScene(probeScene, 0, 0.1, SKY_RADIUS * 2);
    generator.dispose();
    scene.environment = probe.texture;
    scene.environmentIntensity = 0.85;
    return () => {
      scene.environment = null;
      probe.dispose();
    };
  }, [bakes, gl, scene, sky]);
  return <primitive object={sky} />;
}

function Lamps({ lit }: { lit: boolean }) {
  const glow = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const context = canvas.getContext('2d');
    if (context) {
      const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(255, 190, 120, 1)');
      gradient.addColorStop(0.25, 'rgba(255, 150, 70, 0.35)');
      gradient.addColorStop(1, 'rgba(255, 120, 40, 0)');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
    }
    return new CanvasTexture(canvas);
  }, []);
  useEffect(() => () => glow.dispose(), [glow]);
  return lamps.map(([x, z]) => (
    <group key={`${x},${z}`} position={[x, 0, z]}>
      <mesh position={[0, 1.7, 0]} castShadow>
        <cylinderGeometry args={[0.045, 0.07, 3.4, 10]} />
        <meshStandardMaterial color="#1b1c22" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 3.5, 0]}>
        <sphereGeometry args={[0.17, 20, 14]} />
        <meshBasicMaterial color={[4, 2.3, 1.1]} />
      </mesh>
      <sprite position={[0, 3.5, 0]} scale={2.1}>
        <spriteMaterial map={glow} blending={AdditiveBlending} depthWrite={false} opacity={0.65} />
      </sprite>
      {lit && <pointLight position={[0, 3.3, 0]} color="#ffa45c" intensity={26} distance={13} />}
    </group>
  ));
}

export function Dusk({ high }: { high: boolean }) {
  return (
    <>
      <fog attach="fog" args={['#4a4a5c', 34, 150]} />
      <Sky probe={high} />
      <hemisphereLight args={high ? ['#7f97c4', '#221c1a', 0.55] : ['#b3a9cc', '#8a6a66', 3.4]} />
      <directionalLight
        position={[-24, 11, -20]} color="#ff9a5c" intensity={2.9}
        castShadow={high} shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
        shadow-camera-left={-28} shadow-camera-right={28} shadow-camera-top={28} shadow-camera-bottom={-28} shadow-camera-far={80}
      />
      {high && <directionalLight position={[14, 12, 22]} color="#8fa6ff" intensity={1.2} />}
      <Lamps lit={high} />
      {high && buildings.map((building) => {
        const [x, , z] = doorstep(building, 1.5);
        return <pointLight key={building.id} position={[x, 3.6, z]} color="#ffb070" intensity={20} distance={10} />;
      })}
    </>
  );
}

/**
 * Draws the plaza from below the ground for the wet stone to sample.
 * Mount it after the player so it runs once the follow camera has moved.
 */
export function WetStoneMirror() {
  const target = useMemo(() => new WebGLRenderTarget(960, 540, { type: HalfFloatType, samples: 2 }), []);
  const mirror = useMemo(() => ({ camera: new PerspectiveCamera(), direction: new Vector3() }), []);

  useEffect(() => {
    wetStone.map.value = target.texture;
    wetStone.mirrored.value = 1;
    return () => {
      wetStone.map.value = null;
      wetStone.mirrored.value = 0;
      target.dispose();
    };
  }, [target]);

  useFrame(({ gl, scene, camera }) => {
    const { ground } = wetStone;
    if (!ground.length) return;
    const { camera: below, direction } = mirror;
    camera.updateMatrixWorld();
    camera.getWorldDirection(direction);
    below.projectionMatrix.copy(camera.projectionMatrix);
    below.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    below.position.set(camera.position.x, -camera.position.y, camera.position.z);
    below.lookAt(below.position.x + direction.x, below.position.y - direction.y, below.position.z + direction.z);
    below.updateMatrixWorld();
    wetStone.matrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(below.projectionMatrix).multiply(below.matrixWorldInverse);

    const previous = gl.getRenderTarget();
    const updateShadows = gl.shadowMap.autoUpdate;
    for (const mesh of ground) mesh.visible = false;
    gl.shadowMap.autoUpdate = false;
    gl.setRenderTarget(target);
    gl.clear();
    gl.render(scene, below);
    gl.setRenderTarget(previous);
    gl.shadowMap.autoUpdate = updateShadows;
    for (const mesh of ground) mesh.visible = true;
  });
  return null;
}
