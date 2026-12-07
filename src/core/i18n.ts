// i18n — TSP's strings, re-worded after the UI review.
//
// Wording rules applied here:
//   * no word names a platform ("對戰" with no opponent) or a key that may be absent
//   * numbers first in CJK labels ("12 分", not "分 12")
//   * one punctuation style per message (no ASCII colon inside Chinese copy)
//   * an ambiguous symbol is replaced by a word ("✕ 全部" -> "✕ 清除")
//   * Cantonese stays Cantonese; 書面語 fragments inside Cantonese lines are gone
//   * English copy uses real plurals and asks a question where the player claims
//     something ("Unsolvable?"), instead of abbreviating ("No sol.")

export type Lang = 'zh' | 'en';
export const LANGS: readonly Lang[] = ['zh', 'en'];

type Dict = Record<string, string>;

const T: Record<Lang, Dict> = {
  zh: {
    title: '24 點',
    subtitle: '全牌挑戰',
    tagline: '✦ 一副牌 52 張 · 13 回合 · 用 + − × ÷ 湊出 24 ✦',
    best: '★ 最佳 {score}',
    start: '開始遊戲',
    quit: '關閉遊戲',
    round: '回合 {r}/{max}',
    remaining: '剩 {n} 張',
    score: '{n} 分',
    streak: '連勝 ×{n}',
    hand_label: '你嘅四張牌（點擊加入算式）',
    expr_label: '你嘅算式（點 token 或按 X 移除）',
    expr_label_touch: '你嘅算式（點擊 token 可移除）',
    expr_empty: '點一張牌開始砌算式',
    expr_empty_kb: '揀一張牌開始砌算式（點擊都可以）',
    submit: '✓ 提交',
    no_sol: '無解？',
    undo: '撤銷',
    clear: '清除',
    ops_paren_l: '(',
    ops_paren_r: ')',
    no_number: '未放數字入算式',
    need_1: '仲有 1 張牌未用',
    need_2: '仲有 2 張牌未用',
    need_3: '仲有 3 張牌未用',
    num_num: '數字之間要加運算元',
    op_op: '運算元之間要有數字',
    paren: '括號唔成對',
    format: '算式計唔到',
    wrong: '✕ 等於 {result}（仲有 {left} 次機會）',
    wrong_one: '✕ 等於 {result}（最後一次機會）',
    has_sol: '✕ 呢手有解㗎！（仲有 {left} 次機會）',
    has_sol_one: '✕ 呢手有解㗎！（最後一次機會）',
    reveal: '錯兩次，答案：{sol}',
    correct: '✓ {expr} = 24  +{base}{bonus_str}',
    no_sol_ok: '✓ 真係無解！+{base}{bonus_str}',
    streak_bonus_txt: '（連勝 +{bonus}）',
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
    help_kb: '方向鍵 揀・Space 確認・X 移除・Enter 提交',
    help_touch: '點牌／運算元加入・點 token 移除',
    lang_label: '語言',
    quit_hint: '可以關閉此分頁了',
    rotate_hint: '手機轉直向，按鈕會大啲',
    mute_on: '靜音中',
    mute_off: '有聲',
  },
  en: {
    title: '24 Game',
    subtitle: 'Full Deck Challenge',
    tagline: '✦ 52 cards · 13 rounds · make 24 with + − × ÷ ✦',
    best: '★ BEST {score}',
    start: 'Play',
    quit: 'Close',
    round: 'Round {r}/{max}',
    remaining: '{n} left',
    score: '{n} pts',
    streak: 'Streak ×{n}',
    hand_label: 'Your four cards (tap to add)',
    expr_label: 'Expression (tap a token or press X to remove)',
    expr_label_touch: 'Expression (tap a token to remove)',
    expr_empty: 'Tap a card to start',
    expr_empty_kb: 'Pick a card to start (or click one)',
    submit: 'Submit',
    no_sol: 'Unsolvable?',
    undo: 'Undo',
    clear: 'Clear',
    ops_paren_l: '(',
    ops_paren_r: ')',
    no_number: 'Add a card first',
    need_1: '1 card still unused',
    need_2: '2 cards still unused',
    need_3: '3 cards still unused',
    num_num: 'An operator goes between numbers',
    op_op: 'A number goes between operators',
    paren: 'Brackets do not match',
    format: 'That expression does not compute',
    wrong: '✕ Equals {result} ({left} tries left)',
    wrong_one: '✕ Equals {result} (last try)',
    has_sol: '✕ It IS solvable! ({left} tries left)',
    has_sol_one: '✕ It IS solvable! (last try)',
    reveal: 'Two misses — answer: {sol}',
    correct: '✓ {expr} = 24  +{base}{bonus_str}',
    no_sol_ok: '✓ Truly unsolvable! +{base}{bonus_str}',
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
    back_title: 'Title screen',
    help_nav: '←→ select  ↑↓ row  A confirm  B undo  X clear  START lang',
    help_kb: 'Arrows select · Space confirm · X remove · Enter submit',
    help_touch: 'Tap a card or operator · tap a token to remove',
    lang_label: 'Language',
    quit_hint: 'You can close this tab now',
    rotate_hint: 'Turn the phone upright for bigger buttons',
    mute_on: 'Muted',
    mute_off: 'Sound on',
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
