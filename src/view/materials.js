// 質感づくり。色は頂点の色、模様は textures.js がキャンバスに描いた画像で付ける。
import * as THREE from 'three';
import { coatTexture } from './textures.js';

// 体表：模様を色と凹凸の両方に使い、輪郭をほんのり明るくして丸みを出す
export function coat({ base = 'fur', mark = 'plain', rim = 0.5, bump = 0.22 } = {}) {
  const map = coatTexture(base, mark);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, map, bumpMap: map, bumpScale: bump });
  const uRim = { value: rim };
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = uRim;
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uRim;')
      .replace('#include <opaque_fragment>', `
        float edge = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        outgoingLight += (diffuseColor.rgb * 0.75 + 0.1) * uRim * edge * edge * edge;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'coat';
  return m;
}

export const foliage = () => coat({ base: 'leaf', rim: 0.25, bump: 3 });
export const matte = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, ...extra });
export const gloss = (extra = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.22, ...extra });
export const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
