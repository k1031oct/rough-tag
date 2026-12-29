// 地面の絵と、場外の景色。ステージごとに1つずつ。
import * as THREE from 'three';
import { createRng } from '../logic/rng.js';
import { foliage, matte } from './materials.js';
import { ball, box, cone, merge, ring, tube } from './shapes.js';

export function solid(geometry, material) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* ---- 地面 ---- */

// 先生の巡回路。band: 帯の色, prints: 足あとの色
function trail(c, b, stage, band, prints) {
  const path = stage.patrol.map(([x, y]) => [x - b.x, y - b.y]);
  c.lineJoin = 'round';
  c.beginPath();
  path.forEach(([x, y]) => c.lineTo(x, y));
  c.closePath();
  c.strokeStyle = band;
  c.lineWidth = 20;
  c.stroke();
  c.fillStyle = prints;
  path.forEach(([x, y], i) => {
    const [x2, y2] = path[(i + 1) % path.length];
    const l = Math.hypot(x2 - x, y2 - y);
    const a = Math.atan2(y2 - y, x2 - x);
    for (let d = 10, k = 0; d < l - 4; d += 15, k++) {
      c.save();
      c.translate(x + Math.cos(a) * d, y + Math.sin(a) * d);
      c.rotate(a);
      for (const t of [-0.5, 0, 0.5]) { // 三本指
        c.save();
        c.translate(0, k % 2 ? 5 : -5);
        c.rotate(t);
        c.fillRect(0, -0.8, 6, 1.6);
        c.restore();
      }
      c.restore();
    }
  });
}

const speck = (c, b, rng, n, colors) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[Math.floor(rng() * colors.length)];
    const s = 0.5 + rng() * 1.1;
    c.fillRect(rng() * b.w, rng() * b.h, s, s);
  }
};
const blotch = (c, b, rng, n, tones) => { // 大きな色むら
  for (let i = 0; i < n; i++) {
    const [x, y, r] = [rng() * b.w, rng() * b.h, 40 + rng() * 90];
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    const tone = tones[Math.floor(rng() * tones.length)];
    g.addColorStop(0, `rgba(${tone},0.16)`);
    g.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
};

const GROUND = {
  schoolyard(c, b, rng, stage) {
    c.fillStyle = '#e2bd80';
    c.fillRect(0, 0, b.w, b.h);
    blotch(c, b, rng, 90, ['255,226,170', '190,140,80']);
    speck(c, b, rng, 9000, ['rgba(255,238,200,0.5)', 'rgba(150,105,60,0.28)']);
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 5;
    c.beginPath();
    c.roundRect(44, 40, b.w - 88, b.h - 80, 150);
    c.stroke();
    trail(c, b, stage, 'rgba(150,100,50,0.17)', 'rgba(70,95,60,0.5)');
  },
  // 芝生に、先生の歩く小道
  park(c, b, rng, stage) {
    c.fillStyle = '#9ccf74';
    c.fillRect(0, 0, b.w, b.h);
    blotch(c, b, rng, 110, ['214,240,150', '86,150,70']);
    speck(c, b, rng, 12000, ['rgba(235,255,190,0.45)', 'rgba(60,120,50,0.3)']);
    c.lineCap = 'round';
    trail(c, b, stage, '#ead9b2', 'rgba(90,110,70,0.5)');
    const [f] = stage.obstacles.filter((o) => o.jet);
    c.fillStyle = '#ead9b2'; // 噴水のまわりの広場
    c.beginPath();
    c.arc(f.x + f.w / 2 - b.x, f.y + f.h / 2 - b.y, 74, 0, 6.3);
    c.fill();
    c.strokeStyle = 'rgba(190,150,95,0.6)';
    c.lineWidth = 2;
    for (const r of [52, 63, 74]) {
      c.beginPath();
      c.arc(f.x + f.w / 2 - b.x, f.y + f.h / 2 - b.y, r, 0, 6.3);
      c.stroke();
    }
    for (let i = 0; i < 160; i++) { // 小さな花
      const [x, y] = [rng() * b.w, rng() * b.h];
      c.fillStyle = ['#ffffff', '#ffe36b', '#ffb3c7'][i % 3];
      for (let k = 0; k < 5; k++) c.fillRect(x + Math.cos(k * 1.257) * 1.6, y + Math.sin(k * 1.257) * 1.6, 1.4, 1.4);
    }
  },
  // 板張りの床に、競技の線
  gym(c, b, rng, stage) {
    for (let y = 0, row = 0; y < b.h; y += 11, row++) {
      for (let x = -((row * 53) % 120); x < b.w; x += 120) {
        const l = 66 + rng() * 9;
        c.fillStyle = `hsl(${31 + rng() * 4}, 62%, ${l}%)`;
        c.fillRect(x, y, 119.4, 10.4);
      }
    }
    c.lineWidth = 4;
    c.strokeStyle = '#ffffff';
    c.strokeRect(60, 104, b.w - 200, b.h - 124);
    c.beginPath();
    c.arc(b.w / 2 - 40, 270, 62, 0, 6.3);
    c.moveTo(b.w / 2 - 40, 104);
    c.lineTo(b.w / 2 - 40, b.h - 20);
    c.stroke();
    c.strokeStyle = '#3f7fd0';
    c.strokeRect(130, 150, b.w - 340, b.h - 200);
    c.strokeStyle = '#e0503f';
    for (const x of [60, b.w - 140]) {
      c.beginPath();
      c.arc(x, 270, 96, x < 100 ? -Math.PI / 2 : Math.PI / 2, x < 100 ? Math.PI / 2 : Math.PI * 1.5);
      c.stroke();
    }
    trail(c, b, stage, 'rgba(255,255,255,0.28)', 'rgba(60,95,75,0.55)');
  },
};

export function groundTexture(stage) {
  const b = stage.bounds;
  const S = 2;
  const cv = document.createElement('canvas');
  cv.width = b.w * S;
  cv.height = b.h * S;
  const c = cv.getContext('2d');
  c.scale(S, S);
  GROUND[stage.id](c, b, createRng(7), stage);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/* ---- 場外の景色 ---- */

// 奥に見える建物。どちらを向いているか分かるよう、ステージごとに違う形にする
const BACKDROP = {
  schoolyard(p, cx, t) {
    p.push(box('#f3e3c6', [620, 150, 90], [cx, 75, t - 150], undefined, 4), box('#b9573f', [640, 12, 104], [cx, 154, t - 150], undefined, 4));
    p.push(box('#f7ecd6', [110, 190, 100], [cx, 95, t - 146], undefined, 4), cone('#b9573f', 84, 46, [cx, 212, t - 146], [0, 45, 0], undefined, 4));
    for (let i = -6; i <= 6; i++) if (i) for (const y of [38, 88]) p.push(box('#7fb4d8', [28, 30, 3], [cx + i * 44 + Math.sign(i) * 22, y, t - 104], undefined, 1));
  },
  // 公園の奥は、色とりどりの家並み
  park(p, cx, t) {
    ['#ffd9a0', '#f6b8a4', '#bfe0d0', '#f7ecd6', '#c9d4f0', '#ffe39a', '#e9c3d8'].forEach((c, i) => {
      const [x, h, w] = [cx + (i - 3) * 128, 70 + ((i * 37) % 48), 92];
      const z = t - 170 - (i % 2) * 26;
      p.push(box(c, [w, h, 76], [x, h / 2, z], undefined, 3), cone(['#c9553f', '#5b7fb5', '#7a6a9a'][i % 3], 74, 44, [x, h + 21, z], [0, 45, 0], undefined, 4));
      for (const k of [-1, 1]) p.push(box('#6f9fc4', [18, 22, 3], [x + k * 22, h * 0.6, z + 38], undefined, 1));
      p.push(box('#8f5a3a', [16, 28, 3], [x, 14, z + 38], undefined, 1));
    });
  },
};

function outdoors(stage) {
  const { bounds: b } = stage;
  const group = new THREE.Group();
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200), new THREE.MeshStandardMaterial({ color: stage.id === 'park' ? '#86c266' : '#79b65c', roughness: 1 }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(b.x + b.w / 2, -1.5, b.y + b.h / 2);
  grass.receiveShadow = true;
  group.add(grass);

  // 柵。手前側は低くして場内を隠さない
  const p = [];
  const near = []; // 手前の柵。タイトル画面では隠す
  const post = (x, z, h, to = p) => to.push(box('#b98055', [6, h, 6], [x, h / 2, z], undefined, 1.5), ball('#d9a273', [3.4, 2.4, 3.4], [x, h, z], undefined, 8));
  const [l, r, t, bt] = [b.x - 5, b.x + b.w + 5, b.y - 5, b.y + b.h + 5];
  for (let i = 0; i <= 24; i++) { post(l + ((r - l) * i) / 24, t, 26); post(l + ((r - l) * i) / 24, bt, 13, near); }
  for (let i = 1; i < 12; i++) { post(l, t + ((bt - t) * i) / 12, 22); post(r, t + ((bt - t) * i) / 12, 22); }
  const cx = (l + r) / 2;
  const cz = (t + bt) / 2;
  for (const y of [9, 19]) {
    p.push(box('#cf9767', [r - l, 4, 2.5], [cx, y, t], undefined, 1));
    for (const x of [l, r]) p.push(box('#cf9767', [2.5, 4, bt - t], [x, y * 0.85, cz], undefined, 1));
  }
  near.push(box('#cf9767', [r - l, 4, 2.5], [cx, 8, bt], undefined, 1));
  const rail = solid(merge(near), matte());
  group.add(rail);

  BACKDROP[stage.id](p, cx, t);
  group.add(solid(merge(p), matte()));

  // まわりの木と茂み。どちらを向いているか分かるよう、奥は校舎、手前は並木、左右は茂みにする
  const rng = createRng(11);
  const bush = [];
  const trunk = [];
  const crown = [];
  for (let i = 0; i < 46; i++) {
    const side = i % 2;
    const x = side ? l - 110 - rng() * 330 : r + 110 + rng() * 330;
    const z = t - 160 + rng() * (bt - t + 380);
    const s = 18 + rng() * 26;
    bush.push(ball(rng() < 0.5 ? '#569c49' : '#66ad52', [s * 1.2, s, s], [x, s * 0.6, z], undefined, 14));
  }
  for (let i = 0; i < 15; i++) {
    const [x, z] = [l - 60 + ((r - l + 120) * i) / 14, bt + 135 + rng() * 70];
    const s = 34 + rng() * 14;
    trunk.push(tube('#8a5c3b', 8, 11, 60, [x, 30, z]));
    crown.push(ball('#5aa64c', [s, s * 1.1, s], [x, 78, z], undefined, 16), ball('#74bd5c', [s * 0.6, s * 0.6, s * 0.6], [x - 8, 108, z], undefined, 14));
  }
  const front = new THREE.Group(); // 手前の並木（タイトル画面では隠す）
  front.add(solid(merge(crown), foliage()), solid(merge(trunk), matte()));
  group.add(solid(merge(bush), foliage()), front);

  // 遠くの丘と空
  const hills = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    hills.push(ball(i % 2 ? '#8cc77a' : '#7dba74', [420, 120 + (i % 3) * 50, 260], [cx + Math.cos(a) * 1750, -20, cz + Math.sin(a) * 1500], [0, 90 - (a * 180) / Math.PI, 0], 20));
  }
  group.add(new THREE.Mesh(merge(hills), matte()));
  const sky = new THREE.SphereGeometry(2600, 24, 16);
  const [low, high] = [new THREE.Color('#d9f0f7'), new THREE.Color('#5fb4ea')];
  const tint = [];
  for (let i = 0; i < sky.attributes.position.count; i++) {
    const c = low.clone().lerp(high, Math.min(1, Math.max(0, sky.attributes.position.getY(i) / 1500)));
    tint.push(c.r, c.g, c.b);
  }
  sky.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, toneMapped: false }));
  dome.position.set(cx, 0, cz);
  group.add(dome);
  return { group, front, sky: dome.material, rail };
}

// 体育館の中。壁と天井で囲み、空は見えない
function indoors({ bounds: b }) {
  const group = new THREE.Group();
  const front = new THREE.Group(); // 手前の壁（低い位置から映す画面では隠す）
  const GAP = 78; // カメラが出てよい距離（camera.js の MARGIN）より外に壁を置く
  const [l, r, t, bt] = [b.x - GAP, b.x + b.w + GAP, b.y - GAP, b.y + b.h + GAP];
  const [cx, cz, H] = [(l + r) / 2, (t + bt) / 2, 330];
  const plain = (parts, extra) => {
    const m = new THREE.Mesh(merge(parts), matte(extra)); // 壁は影を落とさない（日差しをさえぎって暗くなるため）
    m.receiveShadow = true;
    return m;
  };
  const wall = (len, at, turn) => {
    const place = (x, y, z) => { const a = (turn * Math.PI) / 180; return [at[0] + x * Math.cos(a) + z * Math.sin(a), y, at[1] - x * Math.sin(a) + z * Math.cos(a)]; };
    const p = [box('#f4e6cb', [len, H, 8], place(0, H / 2, -4), [0, turn, 0]), box('#b9794b', [len, 64, 4], place(0, 32, 1), [0, turn, 0]), box('#8f5a38', [len, 5, 7], place(0, 66, 2), [0, turn, 0])];
    for (let x = -len / 2 + 70; x < len / 2 - 40; x += 118) p.push(box('#ffffff', [84, 74, 4], place(x, 210, 1), [0, turn, 0], 1), box('#a9dcf5', [76, 66, 5], place(x, 210, 1.6), [0, turn, 0]), box('#ffffff', [3, 66, 6], place(x, 210, 2), [0, turn, 0]));
    return p;
  };
  // 床の続き
  const floor = [box('#c99058', [r - l, 2, bt - t], [cx, -1.6, cz])];
  const back = wall(r - l, [cx, t], 0);
  // ステージの上の飾りと、時計
  back.push(box('#c4352f', [360, 44, 6], [480, 172, t + 6], undefined, 2), box('#f6bd41', [364, 6, 7], [480, 150, t + 7]), tube('#ffffff', 22, 22, 4, [760, 120, t + 6], [90, 0, 0]), tube('#4b5872', 25, 25, 3, [760, 120, t + 5], [90, 0, 0]), box('#2b2233', [2.4, 15, 2], [760, 126, t + 9]), box('#2b2233', [11, 2.4, 2], [765, 120, t + 9]));
  // 左右のバスケットゴール
  const hoops = [l + 14, r - 14].flatMap((x, i) => {
    const k = i ? -1 : 1;
    return [box('#ffffff', [5, 52, 78], [x, 176, cz], undefined, 1.5), box('#e0503f', [5.6, 20, 28], [x + k * 0.6, 168, cz]), box('#ffffff', [6, 15, 22], [x + k * 0.8, 168, cz]), ring('#ff6b3c', 15, 1.8, [x + k * 19, 154, cz], [90, 0, 0]), ring('#ffffff', 11, 0.9, [x + k * 19, 142, cz], [90, 0, 0])];
  });
  const rear = plain(back); // 奥の壁。場外の者を映すカメラが、この裏に回ったら隠す
  rear.userData.z = t + 12;
  group.add(plain(floor), rear, plain([...wall(bt - t, [l, cz], 90), ...wall(bt - t, [r, cz], -90), ...hoops]));
  // 天井の梁と照明
  const roof = [box('#e9d3ab', [r - l, 6, bt - t], [cx, H, cz])];
  for (let x = l + 60; x < r; x += 130) roof.push(box('#c98f5c', [12, 18, bt - t], [x, H - 12, cz], undefined, 2));
  group.add(plain(roof));
  const lamps = [];
  for (let x = l + 125; x < r - 60; x += 130) for (const z of [cz - 130, cz + 130]) lamps.push(tube('#fff6d8', 20, 24, 6, [x, H - 26, z]));
  group.add(new THREE.Mesh(merge(lamps), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  front.add(plain(wall(r - l, [cx, bt], 180)));
  group.add(front);
  return { group, front, rear };
}

export const surroundings = (stage) => (stage.id === 'gym' ? indoors(stage) : outdoors(stage));
