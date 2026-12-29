// 質感づくり。色は頂点の色、模様は textures.js がキャンバスに描いた画像で付ける。
import * as THREE from 'three';
import { coatTexture, detailTexture, grainTexture } from './textures.js';

// 画質の段階で変わるもの（renderer.js の setQuality から変える）
let fine = true; // 細かい凹凸を付けるか
const bumpy = new Set(); // 凹凸を持つ材質。[材質] に、外した画像を覚えておく
export function setFine(on) {
  if (on === fine) return;
  fine = on;
  for (const m of bumpy) {
    m.bumpMap = on ? m.userData.bump : null;
    m.needsUpdate = true;
  }
}
function rough(m, bump, scale) {
  Object.assign(m, { bumpMap: fine ? bump : null, bumpScale: scale });
  m.userData.bump = bump;
  bumpy.add(m);
  m.addEventListener('dispose', () => bumpy.delete(m));
  return m;
}

// 仕上げ：全部の立体に共通の陰。地面に近い所と、下を向いた面に、環境光が届きにくくする
// rim: 輪郭の明るみ（毛や葉が光を通す感じ） / detail: 地面の細かい模様 / leaf: 葉（裏面も表と同じ明るさ）
function finish(m, { rim = 0, detail = null, leaf = false } = {}) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = { value: rim };
    if (detail) s.uniforms.uDetail = { value: detail };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSpot;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 spot = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          spot = instanceMatrix * spot;
        #endif
        vSpot = (modelMatrix * spot).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uRim;
        varying vec3 vSpot;
        ${detail ? 'uniform sampler2D uDetail;' : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        ${detail ? `{ // 近くでは細かい粒、遠くでは大きなむらが見えるよう、2つの大きさで重ねる
          float near = texture2D(uDetail, vSpot.xz / 58.0).g;
          float wide = texture2D(uDetail, vSpot.zx / 263.0).g;
          diffuseColor.rgb *= 0.62 + near * 0.5 + wide * 0.24;
        }` : ''}`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
        ${detail ? '' : `{
          float up = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
          float open = mix(0.52, 1.0, smoothstep(-3.0, 20.0, vSpot.y)) * (1.0 - 0.3 * saturate(-up));
          reflectedLight.indirectDiffuse *= open;
          reflectedLight.indirectSpecular *= open;
          reflectedLight.directDiffuse *= mix(1.0, open, 0.3);
        }`}`)
      .replace('#include <opaque_fragment>', `
        ${rim ? `float edge = 1.0 - saturate(dot(normalize(vViewPosition), normal));
        edge *= edge;
        outgoingLight += (diffuseColor.rgb * 0.8 + 0.08) * uRim * edge * (0.35 + 0.65 * edge) * (0.55 + 0.6 * texture2D(map, vMapUv * 1.7).g); // 輪郭の明るみを毛先でむらにする` : ''}
        #include <opaque_fragment>`);
    if (leaf) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection;');
  };
  m.customProgramCacheKey = () => `finish/${rim > 0}/${Boolean(detail)}/${leaf}`;
  return m;
}

// 体表：模様を色と凹凸の両方に使い、輪郭をほんのり明るくして丸みを出す
export function coat({ base = 'fur', mark = 'plain', rim = 0.6, bump = 0.34, ...extra } = {}) {
  const map = coatTexture(base, mark);
  return finish(rough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, map, ...extra }), map, bump), { rim, leaf: base === 'leaf' });
}

export const foliage = () => coat({ base: 'leaf', rim: 0.3, bump: 2, side: THREE.DoubleSide });
// 塗った木や紙、しっくい。うっすらした塗りむらで、のっぺりさせない
export const matte = (extra = {}) => {
  const map = grainTexture();
  return finish(rough(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, map, ...extra }), map, 0.6));
};
export const gloss = (extra = {}) => finish(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, ...extra }));
// 地面。map: ステージ全体の絵 / kind: 近くで見える細かい模様
export const soil = (kind, extra = {}) => {
  const detail = detailTexture(kind);
  return finish(new THREE.MeshStandardMaterial({ roughness: 0.95, ...extra }), { detail });
};
export const glow = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
