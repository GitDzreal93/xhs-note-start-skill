// ============================================================
// 字体栈配置
// 从 refer/write-then-publish/src/app.js 提取
// ============================================================

export const FONT_STACKS: Record<string, string> = {
  'zh-system': '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif',
  'zh-song': '"Songti SC", SimSun, "Noto Serif CJK SC", serif',
  'zh-kai': '"Kaiti SC", KaiTi, STKaiti, serif',
  'zh-hei': 'STHeiti, "Heiti SC", "Microsoft YaHei", sans-serif',
  'en-system': '-apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
  'en-serif': 'Georgia, "Times New Roman", Times, serif',
  'en-rounded': '"Arial Rounded MT Bold", "Avenir Next", Arial, sans-serif',
  'en-mono': '"SFMono-Regular", Menlo, Consolas, monospace',
};

/**
 * 根据文本内容和字体设置，返回适合的 font-family 字符串。
 * 英文/数字优先用英文字体，中文优先用中文字体。
 */
export function fontFamilyForText(
  text: string,
  zhFont: string,
  enFont: string,
): string {
  const zh = FONT_STACKS[zhFont] || FONT_STACKS['zh-system'];
  const en = FONT_STACKS[enFont] || FONT_STACKS['en-system'];
  const emoji = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';

  if (/[A-Za-z0-9_@#%+./:-]/.test(text || '')) {
    return `${en}, ${zh}, ${emoji}`;
  }
  return `${zh}, ${en}, ${emoji}`;
}

/**
 * 构建 Canvas font 属性字符串。
 */
export function fontString(
  style: { size: number; weight: number; italic?: boolean; zhFont: string; enFont: string },
  token?: { bold?: boolean; italic?: boolean; text?: string },
): string {
  const italic = token?.italic || style.italic ? 'italic ' : '';
  const weight = token?.bold ? 650 : style.weight;
  const family = fontFamilyForText(token?.text || '', style.zhFont, style.enFont);
  return `${italic}${weight} ${style.size}px ${family}`;
}
