const STRINGS = {
  en: {
    title: 'ROUGH Tag', subtitle: 'rough 鬼ごっこ', catch: 'Tag, but you can punch.',
    mode: 'Run Away!', modeNote: 'Stay untagged for 90 seconds.',
    rule1: 'Fouls work. But if Teacher Hoo SEES one, you gain infamy.',
    rule2: 'Infamy 50: he follows you. Infamy 100: frozen for 5 seconds.',
    rule3: 'A tag by IT is fair play. It is never a foul.',
    move: 'Move', dash: 'Dash', slide: 'Slide', punch: 'Punch', pause: 'Pause',
    you: 'YOU', it: 'IT', hoo: 'Hoo', noWebgl: 'This game needs WebGL 2. Please try another browser.', time: 'TIME', stamina: 'STAMINA', infamy: 'INFAMY',
    watched: 'WATCHED', marked: 'MARKED!', go: 'RUN!', itIs: (n) => `${n} is IT`,
    seen: (n) => `SEEN! +${n}`, unseen: 'Nobody saw that.', penalty: 'PENALTY!', saw: 'I saw that.',
    paused: 'Paused', resume: 'Resume', again: 'Play again', toTitle: 'Title',
    escaped: 'You got away!', caught: 'Tagged!',
    survived: 'Survived', sec: (s) => `${s} s`, rank: 'Place', rankOf: (r, n) => `${r} of ${n}`,
    fouls: 'Fouls landed', unseenFouls: 'Unseen', penalties: 'Penalties',
    names: { dogu: 'Dogu', pyoko: 'Pyoko', tanukeru: 'Tanukeru', hariki: 'Hariki', puko: 'Puko', kuroe: 'Kuroe' },
    lines: {
      dogu: "...I didn't do anything.", pyoko: 'Ha! Did you see that slide?', tanukeru: 'A misunderstanding, sir.',
      hariki: 'Come on! Who needs fair?', puko: 'Hehe, sorry. ...Not really.', kuroe: 'Yeah, yeah. I saw it all.',
    },
  },
  ja: {
    title: 'rough 鬼ごっこ', subtitle: 'ROUGH Tag', catch: '鬼ごっこ、ただし殴れる。',
    mode: 'にげろ！', modeNote: '90秒間、鬼につかまるな。',
    rule1: '犯則はできる。ただしホー先生に見られると悪名がたまる。',
    rule2: '悪名50で先生につけ回される。100で5秒間動けない。',
    rule3: '鬼のタッチは正規のルール。犯則にはならない。',
    move: '移動', dash: 'ダッシュ', slide: 'スライディング', punch: 'パンチ', pause: '一時停止',
    you: 'きみ', it: '鬼', hoo: '先生', noWebgl: 'WebGL 2 に対応したブラウザで開いてください。', time: '残り', stamina: 'スタミナ', infamy: '悪名',
    watched: '見られてる', marked: 'マーク中！', go: 'にげろ！', itIs: (n) => `鬼は${n}`,
    seen: (n) => `目撃！ +${n}`, unseen: 'バレてない', penalty: '退場ペナルティ！', saw: '見ておったぞ。',
    paused: '一時停止', resume: 'つづける', again: 'もう一度', toTitle: 'タイトルへ',
    escaped: '逃げ切り！', caught: 'つかまった！',
    survived: '生存時間', sec: (s) => `${s}秒`, rank: '生き残り順位', rankOf: (r, n) => `${n}体中 ${r}位`,
    fouls: '犯則成功', unseenFouls: '目撃ゼロ', penalties: 'ペナルティ',
    names: { dogu: 'ドグ', pyoko: 'ピョコ', tanukeru: 'タヌケル', hariki: 'ハリキ', puko: 'プーコ', kuroe: 'クロエ' },
    lines: {
      dogu: '……ぼくは何もしてないよ。', pyoko: 'あはっ、見えた？', tanukeru: '誤解でございまして。',
      hariki: '正々堂々なんて知るか！', puko: 'えへへ、ごめんねー。', kuroe: 'はいはい、見てたよ。',
    },
  },
};

// 言語切替UIは段階4。それまではブラウザの言語に従い、?lang=en / ?lang=ja で上書きできる。
const wanted = new URLSearchParams(location.search).get('lang') ?? navigator.language;
export const LANG = wanted.startsWith('ja') ? 'ja' : 'en';
export const T = STRINGS[LANG];
