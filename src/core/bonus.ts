// bonus_str must follow the active language, like the TSP build does via tr().
import { tr } from './i18n.ts';

export function bonusStr(lang: 'zh' | 'en', bonus: number): string {
  return bonus ? tr(lang, 'streak_bonus_txt', { bonus }) : '';
}
