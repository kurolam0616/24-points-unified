// i18n — strings carried over verbatim from the TSP build (game/i18n.py),
// so the multi-platform edition reads the same as the handheld.

export type Lang = 'zh' | 'en';
export const LANGS: readonly Lang[] = ['zh', 'en'];

type Dict = Record<string, string>;

const T: Record<Lang, Dict> = {
  zh: {
    title: '24 點',
    subtitle: '全牌挑戰',
    tagline: '✦ 一副牌 52 張 · 13 回合 · 用加減乘除湊出 24 ✦',
    best: '★ 最佳 {score}',
    start: '開始對戰',
    quit: '離開',
    round: '回合 {r}/{max}',
    remaining: '剩 {n}',
    score: '分 {n}',
    streak: '連勝 x{n}',
    hand_label: '你嘅牌 — 點卡加入算式',
    expr_label: '你嘅算式（揀 token 按 X 移除）',
    expr_label_touch: '你嘅算式（點 token 移除）',
    expr_empty: '點擊卡牌開始砌...',
    submit: '✓ 提交',
    no_sol: '◎ 無解',
    undo: '◀ 撤銷',
    clear: '✕ 全部',
    ops_paren_l: '(',
    ops_paren_r: ')',
    no_number: '請放入數字',
    need_1: '仲有 1 張牌未用',
    need_2: '仲有 2 張牌未用',
    need_3: '仲有 3 張牌未用',
    num_num: '數字之間要有運算元',
    op_op: '運算元之間要有數字',
    paren: '括號唔平衡',
    format: '算式格式錯誤',
    wrong: '✕ 等於 {result}（仲有 {left} 次機會）',
    wrong_one: '✕ 等於 {result}（最後一次機會）',
    has_sol: '✕ 呢手有解㗎！（仲有 {left} 次機會）',
    has_sol_one: '✕ 呢手有解㗎！（最後一次機會）',
    reveal: '錯兩次 — 答案: {sol}',
    correct: '✓ {expr} = 24  +{base}{bonus_str}',
    no_sol_ok: '◎ 真係無解！+{base}{bonus_str}',
    streak_bonus_txt: '（連勝+{bonus}）',
    history_empty: '未有紀錄',
    history: '回合紀錄 ▼',
    history_open: '回合紀錄 ▲',
    stat_correct: '答對',
    stat_skip: '跳過',
    stat_fail: '失敗',
    game_over_title: '★ 完成 13 回合！',
    final_score: '總分',
    new_record: '★ 新紀錄！',
    best_line: '最佳 {best}',
    restart: '再玩一次',
    back_title: '返回標題',
    help_nav: '←→ 揀  ↑↓ 轉行  A 確認  B 撤銷  X 清除  START 語言',
    help_kb: '←→↑↓ 揀  Space 確認  Backspace 撤銷  X 清除  Tab 語言  Esc 清除/離開  M 靜音',
    help_touch: '點卡／運算元加入 · 點算式 token 移除 · 點提交／無解',
    lang_label: '語言',
    quit_hint: '可以關閉此分頁了',
    mute_on: '🔇 靜音',
    mute_off: '🔊 音效',
  },
  en: {
    title: '24 Game',
    subtitle: 'Full Deck Challenge',
    tagline: '✦ 52 cards · 13 rounds · make 24 with + − × ÷ ✦',
    best: '★ BEST {score}',
    start: 'Start',
    quit: 'Quit',
    round: 'Round {r}/{max}',
    remaining: '{n} left',
    score: '{n} pts',
    streak: 'Streak x{n}',
    hand_label: 'Your cards — select to add',
    expr_label: 'Expression (select token, X remove)',
    expr_label_touch: 'Expression (tap a token to remove)',
    expr_empty: 'Pick a card to start...',
    submit: 'Submit',
    no_sol: 'No sol.',
    undo: 'Undo',
    clear: 'Clear',
    ops_paren_l: '(',
    ops_paren_r: ')',
    no_number: 'Add numbers first',
    need_1: '1 more card needed',
    need_2: '2 more cards needed',
    need_3: '3 more cards needed',
    num_num: 'Operator needed between numbers',
    op_op: 'Number needed between operators',
    paren: 'Unbalanced parentheses',
    format: 'Invalid expression',
    wrong: '✕ Equals {result} ({left} tries left)',
    wrong_one: '✕ Equals {result} (last try)',
    has_sol: '✕ It IS solvable! ({left} tries left)',
    has_sol_one: '✕ It IS solvable! (last try)',
    reveal: 'Out of tries — Answer: {sol}',
    correct: '✓ {expr} = 24  +{base}{bonus_str}',
    no_sol_ok: '◎ Truly unsolvable! +{base}{bonus_str}',
    streak_bonus_txt: ' (streak +{bonus})',
    history_empty: 'Nothing yet',
    history: 'History ▼',
    history_open: 'History ▲',
    stat_correct: 'Correct',
    stat_skip: 'Skipped',
    stat_fail: 'Failed',
    game_over_title: '★ All 13 rounds done!',
    final_score: 'Final Score',
    new_record: '★ NEW RECORD!',
    best_line: 'Best {best}',
    restart: 'Play again',
    back_title: 'Title',
    help_nav: '←→ select  ↑↓ row  A confirm  B undo  X clear  START lang',
    help_kb: '←→↑↓ select  Space confirm  Backspace undo  X clear  Tab lang  Esc clear/quit  M mute',
    help_touch: 'Tap a card or operator · tap a token to remove · tap Submit / No sol.',
    lang_label: 'Language',
    quit_hint: 'You can close this tab now',
    mute_on: '🔇 Muted',
    mute_off: '🔊 Sound',
  },
};

export function tr(lang: Lang, key: string, fmt?: Record<string, string | number>): string {
  const dict = T[lang] ?? T.zh;
  // One try left reads badly in English as "1 tries left"; prefer the singular
  // string when the caller passes left: 1.
  let template = fmt && fmt.left === 1 && dict[`${key}_one`] ? dict[`${key}_one`]! : (dict[key] ?? key);
  if (fmt) {
    for (const [k, v] of Object.entries(fmt)) {
      template = template.replaceAll(`{${k}}`, String(v));
    }
  }
  return template;
}

/** Thousands separators, TSP parity (fmt_score). */
export function fmtScore(n: number): string {
  return n.toLocaleString('en-US');
}
