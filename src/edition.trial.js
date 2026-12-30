// 体験版（itch.io のブラウザ版）。通常版の edition.js と差し替えて使う。制限はここにまとめる。
// 遊びの中身（反則、悪名、ホー先生、AI）は変えない。AIの相手には、選べないキャラも出る
export const TRIAL = true;
// プレイヤーが選べる物 / rounds: 1プレイのラウンド数
export const LIMIT = { modes: ['run'], characters: ['pyoko', 'dogu', 'wafuru'], stages: ['schoolyard'], rounds: 1 };
// 通常版の文言（view/strings.js）のうち、体験版で差し替える物と足す物
export const WORDS = {
  en: {
    trial: 'Demo', fullOnly: 'Full version', runNote: 'Stay untagged for 90 seconds. 1 round.', oniNote: 'Tag all five runners in 90 seconds.', plotNote: '',
    notSaved: 'Not saved in the demo', trialEnd: 'Full version: play as IT, 8 characters, 5 stages.',
    sureNote: 'The demo does not save your progress.', byeNote: 'You can close this window now.', padPage: 'Menus: switch character',
  },
  ja: {
    trial: '体験版', fullOnly: '製品版', runNote: '90秒間つかまるな。1ラウンド。', oniNote: '90秒で5体全員をつかまえろ。', plotNote: '',
    notSaved: '体験版では保存されません', trialEnd: '製品版では、「おに！」モード、8体のキャラ、5つのステージで遊べます。',
    sureNote: '体験版では、記録は保存されません。', byeNote: 'この画面を閉じてください。', padPage: 'キャラ選びの切り替え',
  },
};
