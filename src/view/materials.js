// 質感づくり。画像素材は使わず、シェーダー内のノイズと色だけで表現する。
import * as THREE from 'three';

const HASH = `
float fuzzHash(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
`;

// ぬいぐるみ風の短い毛足。同じ形を少しずつ膨らませて重ね（InstancedMesh の1個が1層）、
// 外側の層ほどまばらに抜く。層数を1にすると、ただの柔らかい陰影の面になる。
export function fuzzMaterial({ length = 2, density = 1.05, layers, rim = 0.35 }) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
  const uniforms = { uLen: { value: length }, uDens: { value: density }, uRim: { value: rim }, uLayers: layers };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uLen; uniform float uLayers; varying vec3 vFuzz; varying float vLayer;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vFuzz = position;
        vLayer = float(gl_InstanceID) / max(uLayers, 1.0);
        transformed += normal * vLayer * uLen;
        transformed.y -= vLayer * vLayer * uLen * 0.35;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uDens; uniform float uRim; uniform float uLayers; varying vec3 vFuzz; varying float vLayer;${HASH}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float strand = fuzzHash(floor(vFuzz * uDens) + 57.0);
        if (vLayer > 0.0 && strand < vLayer * 1.05) discard;
        diffuseColor.rgb *= mix(uLayers > 1.0 ? 0.86 : 0.98, 1.08, vLayer) * (0.94 + 0.12 * strand);`)
      .replace('#include <opaque_fragment>', `
        float edge = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        outgoingLight += (diffuseColor.rgb * 0.7 + 0.12) * uRim * edge * edge * edge;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'fuzz';
  return m;
}

export const matte = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...extra });
export const gloss = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, ...extra });
export const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
