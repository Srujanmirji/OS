import { useEffect, useMemo } from 'react';
import { CustomBlending, Float32BufferAttribute, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { RoomManifest } from './shellFiles';

const VERTEX = /* glsl */ `
  attribute vec2 size; varying vec2 vAt, vSize; varying vec3 vNormal, vWay;
  void main() {
    vAt = uv * size; vSize = size;
    vec4 at = modelMatrix * vec4( position, 1. );
    vNormal = mat3( modelMatrix ) * normal; vWay = cameraPosition - at.xyz;
    gl_Position = projectionMatrix * viewMatrix * at;
  }`;

/** Black on a powered display still glows. Close to, its modules and its diodes show. */
const FRAGMENT = /* glsl */ `
  varying vec2 vAt, vSize; varying vec3 vNormal, vWay;
  float line( float at, float pitch, float wide ) {
    float off = abs( fract( at / pitch + .5 ) - .5 ) * pitch, blur = fwidth( at );
    return smoothstep( wide + blur, wide, off ) * min( 1., wide * 2. / blur );
  }
  void main() {
    vec2 module = vSize / max( round( vSize / .34 ), 1. );
    float seam = max( line( vAt.x, module.x, .0011 ), line( vAt.y, module.y, .0011 ) );
    vec2 dot2 = abs( fract( vAt / .004 ) - .5 );
    float near = smoothstep( .0016, .0006, max( fwidth( vAt.x ), fwidth( vAt.y ) ) );
    float mask = seam * .30 + near * .16 * smoothstep( .30, .48, max( dot2.x, dot2.y ) );
    float glance = pow( 1. - abs( dot( normalize( vWay ), normalize( vNormal ) ) ), 4. );
    // Light leaks a little more in the middle of each module than along its edges.
    vec2 cell = fract( vAt / module ) - .5;
    vec3 floorGlow = vec3( .0105, .0128, .0185 ) * ( 1.12 - dot( cell, cell ) * .8 ) + vec3( .030, .032, .036 ) * glance;
    gl_FragColor = vec4( floorGlow, mask );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** One sheet of glass in front of every project screen, drawn together. The screenshots behind it stay as they are. */
export function WorkshopScreens({ room }: { room: RoomManifest }) {
  const geometry = useMemo(() => {
    const sheets = Object.entries(room.prints).filter(([name]) => /(cover|phone)$/.test(name)).map(([, { position, yaw, width, height }]) => {
      const sheet = new PlaneGeometry(width, height).translate(0, 0, 0.002).rotateY(yaw).translate(...position);
      return sheet.setAttribute('size', new Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [width, height]), 2));
    });
    const whole = mergeGeometries(sheets);
    sheets.forEach((sheet) => sheet.dispose());
    return whole;
  }, [room]);
  const material = useMemo(() => new ShaderMaterial({
    vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
    blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
  }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh geometry={geometry} material={material} renderOrder={1} />;
}
