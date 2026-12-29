// BGM。曲はこのゲームのために書いた譜面で、音は Web Audio でその場で合成する（音源ファイルなし）。
// 譜面：1小節は8分音符8つ。「e5:2」は e5 を2つ分、長さを省くと1つ分、r は休み。小節は | で区切る。
// 伴奏は、コード（小節の中を , で半分に割れる）と8文字の型から作る。
//   bass … R:根音 5:五度 / comp … x:和音 0〜2:和音の中の1音 / tick … t:拍子木

const MENU_A = `e5 r g5 e5 c5:3 r | b4 r d5 e5 g4:3 r | a4 c5 r f5:2 e5 d5 c5 | e5:2 c5:2 d5:3 r
  | e5 r g5 e5 c5:3 r | a4 r c5 d5 e5:3 r | f5:2 d5 a4 b4:2 d5:2 | c5:4 r:4`;
const MENU_B = `r a5 r a5 g5 f5 c5:2 | r g5 r g5 f5 d5 b4:2 | e5:2 g5:2 b5:2 g5:2 | a5:3 e5 c5:4
  | f5 r a4 c5 f5:2 e5:2 | d5 r b4 d5 g5:3 f5 | e5 g5 r e5 c5 d5 r e5 | d5:4 r:4`;
const PLAY_A = `d5 b4 d5 r g5 r d5 r | e5 c5 e5 r g5 r e5 r | d5 r b4 g4 a4 b4 r d5 | a4:3 r f#4 a4 d5 r
  | d5 b4 d5 r g5 r d5 r | e5 r e5 f#5 g5 r e5 c5 | d5 c5 a4 r f#4 a4 c5 r | b4 g4 r g4 g4:2 r:2`;
const PLAY_B = `r e5 g5 r b5:2 a5 g5 | r c5 e5 r g5:2 f#5 e5 | d5 r d5 e5 d5 b4 g4 r | a4 b4 a4 r f#4:3 r
  | r e5 g5 r b5:2 a5 g5 | a5 r e5 c#5 e5:2 a4 r | f#5:2 e5 d5 a4 r d5 e5 | f#5 r d5 r a4 r:3`;
const PLAY_C = `g5:3 e5 c5:2 e5:2 | f#5:3 d5 a4:2 d5:2 | d5 r f#5 r b5 r a5 f#5 | g5:3 e5 b4:4
  | c5 e5 r g5 e5 r c5 r | d5 f#5 r a5 f#5 r d5 r | g5 r d5 b4 d5 r b4 a4 | g4 r d5 r g5 r:3`;
const RESULT = `c5:2 a4 c5 f5:3 r | e5:2 c5 e5 a4:3 r | d5:2 bb4 d5 f5:2 d5:2 | c5:3 d5 e5:3 r
  | c5:2 a4 c5 f5:2 g5:2 | a5:3 f5 d5:3 r | bb4:2 d5:2 e5:2 g5:2 | f5:5 r:3
  | r d5 f5 d5 bb5:3 a5 | g5:2 e5:2 c5:3 r | r c5 e5 c5 a5:3 g5 | f5:2 d5:2 a4:3 r
  | bb4 r d5 r g5:2 f5 d5 | e5 r c5 r g4:2 bb4:2 | a4:2 c5:2 f5:4 | r:8`;
const PLAY_AC = 'G C G D G C D G';

// swing: 裏拍を遅らせる分（8分音符に対する割合）
export const SONGS = {
  menu: {
    bpm: 96, swing: 0.28, wave: 'triangle', lead: 0.085, bass: 'R...5...', comp: '..x...xx', tick: '..t...t.',
    chords: 'C Em F C,G C Am Dm,G C F G Em Am F G C G', melody: [MENU_A, MENU_B],
  },
  play: {
    bpm: 120, swing: 0.1, wave: 'square', lead: 0.036, bass: 'R..R5.R.', comp: '..x.x.x.', tick: 't.t.t.tt',
    chords: `${PLAY_AC} Em C G D Em A D D ${PLAY_AC} C D Bm Em C D G G`, melody: [PLAY_A, PLAY_B, PLAY_A, PLAY_C],
  },
  result: {
    bpm: 84, swing: 0.12, wave: 'sine', lead: 0.095, bass: 'R...5...', comp: '01212121', tick: '........',
    chords: 'F Am Bb C F Dm Gm,C F Bb C Am Dm Gm C F F', melody: [RESULT],
  },
};

// 画面 → 曲。一時停止中と終了画面では止める（null）。ラウンドの合間は、メニューの曲でひと息つく
const SCENES = { play: 'play', pause: null, bye: null, final: 'result' };
export const songFor = (state) => (state in SCENES ? SCENES[state] : 'menu');

const BAR = 8;
const NAMES = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const SHIFT = { '#': 1, b: -1, '': 0 };
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

export function readMelody(text) {
  return text.split('|').map((bar) => {
    let at = 0;
    return bar.trim().split(/\s+/).map((word) => {
      const [name, len = 1] = word.split(':');
      const [, letter, mark, octave] = name.match(/^([a-g])([#b]?)(\d)$/) ?? [];
      if (!letter && name !== 'r') throw new Error(`読めない音：${word}`);
      const note = { at, len: Number(len), midi: letter ? 12 * (Number(octave) + 1) + NAMES[letter] + SHIFT[mark] : null };
      at += note.len;
      return note;
    });
  });
}

// 譜面を、鳴らす順の音の列に直す。at と len は8分音符いくつ分か
export function arrange(song) {
  const notes = [];
  const bars = song.melody.flatMap(readMelody);
  bars.forEach((bar, n) => {
    for (const o of bar) if (o.midi) notes.push({ part: 'lead', at: n * BAR + o.at, len: o.len, hz: hz(o.midi) });
  });
  song.chords.split(' ').forEach((bar, n) => {
    const halves = bar.split(',');
    for (let i = 0; i < BAR; i++) {
      const [, letter, mark, minor] = halves[Math.floor((i * halves.length) / BAR)].match(/^([A-G])([#b]?)(m?)$/);
      const root = (NAMES[letter.toLowerCase()] + SHIFT[mark] + 12) % 12;
      const at = n * BAR + i;
      const low = song.bass[i];
      if (low !== '.') notes.push({ part: 'bass', at, len: 1.6, hz: hz(36 + root + (low === '5' ? 7 : 0)) });
      // 和音は、メロディの下の1オクターブに折りたたむ
      const chord = [0, minor ? 3 : 4, 7].map((k) => 55 + ((root + k + 5) % 12)).sort((a, b) => a - b);
      const hit = song.comp[i];
      if (hit !== '.') for (const m of hit === 'x' ? chord : [chord[hit]]) notes.push({ part: 'comp', at, len: 1.4, hz: hz(m) });
      if (song.tick[i] === 't') notes.push({ part: 'tick', at, len: 0.2, hz: i % 4 ? 1500 : 1900 });
    }
  });
  return { notes: notes.sort((a, b) => a.at - b.at), steps: bars.length * BAR, step: 30 / song.bpm };
}

const AHEAD = 0.5; // 何秒先まで予約しておくか。描画が一瞬つかえても途切れない
const FADE = 0.12; // 音量の変わる速さ（時定数）。約0.5秒でつなぎ終わる
const GAP = 0.3; // 前の曲が小さくなってから次の曲を始めるまで

export function createPlayer(ctx) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const scores = {};
  let deck = null; // いま鳴らしている曲
  let volume = 0;
  let kept = { name: null, bar: 0 }; // 止めた所。同じ曲に戻ったら、その小節の頭から続ける

  const timeOf = (d, at) => d.origin + (at + (at % 2 === 1 ? d.song.swing : 0)) * d.score.step;

  function sound(d, note, t) {
    const { part } = note;
    const dur = note.len * d.score.step;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const g = amp.gain;
    osc.type = part === 'lead' ? d.song.wave : part === 'tick' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(note.hz, t);
    g.setValueAtTime(0.0001, t);
    if (part === 'lead') {
      const v = d.song.lead;
      g.linearRampToValueAtTime(v, t + 0.02);
      g.linearRampToValueAtTime(v * 0.6, t + dur * 0.8);
      g.linearRampToValueAtTime(0.0001, t + dur * 0.98);
    } else {
      g.linearRampToValueAtTime({ bass: 0.1, comp: 0.022, tick: 0.014 }[part], t + 0.006);
      g.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    osc.connect(amp).connect(d.out);
    osc.start(t);
    osc.stop(t + dur);
  }

  function stop() {
    if (!deck) return;
    const old = deck;
    const now = ctx.currentTime;
    const done = Math.max(0, (now - old.origin) / old.score.step) % old.score.steps;
    kept = { name: old.name, bar: Math.floor(done / BAR) };
    old.out.gain.cancelScheduledValues(now);
    old.out.gain.setTargetAtTime(0, now, FADE);
    setTimeout(() => old.out.disconnect(), 1500);
    deck = null;
  }

  function start(name, wait) {
    const song = SONGS[name];
    const score = scores[name] ??= arrange(song);
    const out = ctx.createGain();
    const from = ctx.currentTime + wait;
    const at = kept.name === name ? kept.bar * BAR : 0;
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, from, FADE / 2);
    out.connect(master);
    deck = { name, song, score, out, origin: from - at * score.step, next: score.notes.findIndex((n) => n.at >= at), loop: 0 };
  }

  return {
    get playing() { return deck?.name ?? null; },
    // 0.1秒ごとに呼ぶ。name: 鳴らす曲（null なら止める） / level: 音量 0〜1
    update(name, level) {
      const now = ctx.currentTime;
      if (name && level !== volume) {
        master.gain.setTargetAtTime(level, now, 0.05);
        volume = level;
      }
      if ((deck?.name ?? null) !== name) {
        const wait = deck ? GAP : 0.05;
        stop();
        if (name) start(name, wait);
      }
      if (!deck) return;
      const { notes, steps, step } = deck.score;
      for (;;) {
        const note = notes[deck.next];
        let t = timeOf(deck, deck.loop * steps + note.at);
        if (t >= now + AHEAD) break;
        // 長くつかえて予約が間に合わなかったら、まとめて鳴らさず、曲全体を後ろへずらす
        if (t < now) {
          deck.origin += now + 0.05 - t;
          t = now + 0.05;
        }
        sound(deck, note, t);
        if (++deck.next === notes.length) {
          deck.next = 0;
          deck.loop++;
        }
      }
    },
  };
}
