// 紙の差し替え（view/paper.js）：めくる向きと、動かす・動かさないの判断
import test from 'node:test';
import assert from 'node:assert/strict';
import { MOTIONS, createPapers, motion } from '../src/view/paper.js';

test('紙の動き：どれも元の位置から始まり、0.4秒以内に見えなくなって終わる', () => {
  for (const kind of MOTIONS) {
    for (const way of [1, -1]) {
      const { frames, time } = motion(kind, way);
      assert.doesNotMatch(frames[0].transform, /[1-9]\d*deg|[1-9]\d*%/, `${kind} の始まり`);
      const end = frames.at(-1);
      const tilt = Math.max(...[...end.transform.matchAll(/rotate[XY]\((-?\d+)deg/g)].map((m) => Math.abs(m[1])), 0);
      assert.ok(end.opacity === 0 || tilt >= 90, `${kind} が残る`);
      assert.ok(time > 0 && time <= 400);
    }
    assert.notDeepEqual(motion(kind, 1), motion(kind, -1), `${kind}：前へと次へで向きが違う`);
  }
});

// 画面の代わり：写しを作った記録だけを残す、最小の部品
function fakePaper() {
  const flown = [];
  const host = { contains: () => true, querySelectorAll: () => flown.filter((c) => !c.gone), append: (c) => flown.push(c) };
  const e = {
    parentElement: host, offsetParent: host, offsetLeft: 3, offsetTop: 4, offsetWidth: 50, offsetHeight: 60, scrollTop: 7, querySelectorAll: () => [],
    cloneNode: () => {
      const c = { classList: { add() {} }, style: {}, querySelectorAll: () => [], remove() { c.gone = true; }, animate: (frames) => { c.end = frames.at(-1).transform; return { finished: new Promise(() => {}) }; } };
      return c;
    },
  };
  return { e, flown };
}

test('紙の差し替え：書く物が変わったときだけ動き、写しは押せず、並び順か指定の向きへ進む', () => {
  const { e, flown } = fakePaper();
  const papers = createPapers(() => false);
  papers.swap(e, 'turn', 'a', 0);
  assert.equal(flown.length, 0, '初めて開いたとき');
  papers.swap(e, 'turn', 'a', 0);
  assert.equal(flown.length, 0, '同じ物');
  papers.swap(e, 'turn', 'c', 2);
  assert.equal(flown[0].end, motion('turn', 1).frames[1].transform);
  assert.ok(flown[0].inert);
  assert.deepEqual([flown[0].style.left, flown[0].style.top, flown[0].scrollTop], ['3px', '4px', 7]);
  papers.swap(e, 'turn', 'b', 1);
  assert.equal(flown[1].end, motion('turn', -1).frames[1].transform);
  assert.ok(flown[0].gone, '続けて押したら、前の写しは残さない');
  papers.swap(e, 'turn', 'z', 9, { way: -1 });
  assert.equal(flown[2].end, motion('turn', -1).frames[1].transform, '端から反対の端へ回るとき');
  e.offsetParent = null;
  papers.swap(e, 'turn', 'a', 0);
  assert.equal(flown.length, 3, '閉じている画面');
});

test('紙の差し替え：「視差効果を減らす」設定では動かさない', () => {
  const { e, flown } = fakePaper();
  const papers = createPapers(() => true);
  papers.swap(e, 'slip', 'a', 0);
  papers.swap(e, 'slip', 'b', 1);
  assert.equal(flown.length, 0);
});
