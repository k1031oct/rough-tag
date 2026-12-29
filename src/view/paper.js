// 紙の差し替え。書き直す直前の紙の写しを上に重ね、それだけをめくって捨てる。
// 下の新しい紙は最初から本物なので、動きの途中でも読めて、押せる（操作は待たされない）
export const MOTIONS = ['turn', 'lift', 'slip'];

// turn: 冊子のページをめくる / lift: 画鋲で留めた紙を上へめくる / slip: 札を抜き取る
// way: 1なら次へ、-1なら前へ
export function motion(kind, way) {
  if (kind === 'turn') {
    return { origin: way > 0 ? '0 50%' : '100% 50%', time: 380, frames: [{ transform: 'perspective(1400px) rotateY(0deg)' }, { transform: `perspective(1400px) rotateY(${way * -91}deg)` }] };
  }
  if (kind === 'lift') {
    return { origin: '50% 0', time: 340, frames: [{ transform: 'perspective(1200px) rotateX(0deg)' }, { transform: `perspective(1200px) rotate(${way * -4}deg) rotateX(91deg)` }] };
  }
  return { origin: '50% 100%', time: 280, frames: [{ transform: 'translate(0, 0) rotate(0deg)', opacity: 1 }, { opacity: 1, offset: 0.55 }, { transform: `translate(${way * 36}px, 62%) rotate(${way * 9}deg)`, opacity: 0 }] };
}

// 紙の写し。絵（canvas）は複製に引き継がれないので、描き直す
export function copyOf(e) {
  const copy = e.cloneNode(true);
  const all = (x) => [...(x.matches?.('canvas') ? [x] : []), ...x.querySelectorAll('canvas')];
  const drawn = all(copy);
  all(e).forEach((c, i) => { if (c.width && c.height) drawn[i].getContext('2d').drawImage(c, 0, 0); });
  return copy;
}

export function createPapers(calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const written = new Map(); // 紙ごとに、いま書いてある物と並び順
  const clear = () => { for (const e of document.querySelectorAll('.flying')) e.remove(); };
  return {
    clear,
    // 紙 e を書き直す前に呼ぶ。key: これから書く物（同じ物なら動かさない） / order: 並び順（進む向きを決める）
    // way: 向きの指定（端から反対の端へ回るとき） / host: 写しを入れる親
    swap(e, kind, key, order, { way = 0, host = e.parentElement } = {}) {
      const was = written.get(e);
      written.set(e, { key, order });
      if (!was || was.key === key || !e.offsetParent || calm()) return;
      for (const old of host.querySelectorAll(':scope > .flying')) if (old.from === e) old.remove(); // 続けて押したら、前の写しは捨てる
      const copy = copyOf(e);
      copy.from = e;
      copy.classList.add('flying');
      copy.inert = true;
      copy.ariaHidden = 'true';
      const { origin, time, frames } = motion(kind, way || Math.sign(order - was.order) || 1);
      let [x, y] = [e.offsetLeft, e.offsetTop];
      for (let p = e.offsetParent; p && p !== host && host.contains(p); p = p.offsetParent) [x, y] = [x + p.offsetLeft - p.scrollLeft, y + p.offsetTop - p.scrollTop];
      Object.assign(copy.style, { left: `${x}px`, top: `${y}px`, width: `${e.offsetWidth}px`, height: `${e.offsetHeight}px`, transformOrigin: origin });
      host.append(copy); // 本物より後ろに置く（同じ名前で探したとき、本物が先に見つかる）
      copy.scrollTop = e.scrollTop;
      copy.animate(frames, { duration: time, easing: 'cubic-bezier(.45, .05, .75, .6)', fill: 'forwards' }).finished.then(() => copy.remove(), () => copy.remove());
    },
  };
}
