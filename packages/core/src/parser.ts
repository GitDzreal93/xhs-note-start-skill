// ============================================================
// DSL 解析器 — 将标记文本解析为 Block / Token 树
// 从 refer/write-then-publish/src/app.js 提取并 TypeScript 化
// ============================================================

import type { Block, ImageBlock, Token } from './types';

/**
 * 解析文本为 block 数组。
 * DSL 语法：
 * - [[image:id]]  → 图片块
 * - # text         → 大标题
 * - ## text        → 小标题
 * - > text         → 引用块
 * - **text**       → 加粗
 * - *text*         → 斜体
 * - {{color:#hex|text}}  → 文字颜色
 * - {{bg:#hex|text}}     → 文字背景色
 * - 其他           → 段落
 */
export function parseBlocks(content: string): Block[] {
  const normalized = content.replace(/\r\n/g, '\n');
  const lines = normalized.match(/[^\n]*(?:\n|$)/g) || [];
  const blocks: Block[] = [];
  let offset = 0;

  for (const rawLine of lines) {
    const line = rawLine.endsWith('\n') ? rawLine.slice(0, -1) : rawLine;
    const leading = countLeadingSpaces(line);
    const trailing = countTrailingSpaces(line);
    const trimmed = line.slice(leading, line.length - trailing);
    const trimmedStart = offset + leading;

    if (trimmed) {
      const imageInline = trimmed.match(/^\[\[image:([\w-]+)\]\]$/);
      if (imageInline) {
        blocks.push({ type: 'image', id: imageInline[1] } as ImageBlock);
      } else if (trimmed.startsWith('# ')) {
        const contentStart = trimmedStart + 2 + countLeadingSpaces(trimmed.slice(2));
        blocks.push({ type: 'h1', tokens: parseInline(trimmed.slice(2).trim(), contentStart) });
      } else if (trimmed.startsWith('## ')) {
        const contentStart = trimmedStart + 3 + countLeadingSpaces(trimmed.slice(3));
        blocks.push({ type: 'h2', tokens: parseInline(trimmed.slice(3).trim(), contentStart) });
      } else if (trimmed.startsWith('> ')) {
        const contentStart = trimmedStart + 2 + countLeadingSpaces(trimmed.slice(2));
        blocks.push({ type: 'quote', tokens: parseInline(trimmed.slice(2).trim(), contentStart) });
      } else {
        blocks.push({ type: 'p', tokens: parseInline(trimmed, trimmedStart) });
      }
    }

    offset += rawLine.length;
  }

  return blocks;
}

/**
 * 解析行内标记（加粗、斜体、颜色、背景色）为 token 数组。
 */
export function parseInline(text: string, baseStart = 0): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < text.length) {
    // 颜色标记 {{color:#hex|text}}
    const colorMatch = text.slice(i).match(/^\{\{color:(#[0-9a-fA-F]{3,8})\|([\s\S]*?)\}\}/);
    if (colorMatch) {
      const textStart = baseStart + i + colorMatch[0].indexOf('|') + 1;
      tokens.push({
        text: colorMatch[2],
        color: colorMatch[1],
        sourceStart: textStart,
        sourceEnd: textStart + colorMatch[2].length,
      });
      i += colorMatch[0].length;
      continue;
    }

    // 背景色标记 {{bg:#hex|text}}
    const bgMatch = text.slice(i).match(/^\{\{bg:(#[0-9a-fA-F]{3,8})\|([\s\S]*?)\}\}/);
    if (bgMatch) {
      const textStart = baseStart + i + bgMatch[0].indexOf('|') + 1;
      tokens.push({
        text: bgMatch[2],
        bgColor: bgMatch[1],
        sourceStart: textStart,
        sourceEnd: textStart + bgMatch[2].length,
      });
      i += bgMatch[0].length;
      continue;
    }

    // 加粗 **text**
    if (text.startsWith('**', i)) {
      const close = text.indexOf('**', i + 2);
      if (close !== -1) {
        tokens.push({
          text: text.slice(i + 2, close),
          bold: true,
          sourceStart: baseStart + i + 2,
          sourceEnd: baseStart + close,
        });
        i = close + 2;
        continue;
      }
    }

    // 斜体 *text*
    if (text.startsWith('*', i)) {
      const close = text.indexOf('*', i + 1);
      if (close !== -1) {
        tokens.push({
          text: text.slice(i + 1, close),
          italic: true,
          sourceStart: baseStart + i + 1,
          sourceEnd: baseStart + close,
        });
        i = close + 1;
        continue;
      }
    }

    // 普通文本 — 找到下一个特殊标记的位置
    const nextMarkers = ['{{color:', '{{bg:', '**', '*']
      .map((marker) => text.indexOf(marker, i + 1))
      .filter((index) => index !== -1);
    const next = nextMarkers.length ? Math.min(...nextMarkers) : text.length;
    tokens.push({
      text: text.slice(i, next),
      sourceStart: baseStart + i,
      sourceEnd: baseStart + next,
    });
    i = next;
  }

  return tokens.filter((token) => token.text.length > 0);
}

function countLeadingSpaces(text: string): number {
  return text.match(/^\s*/)![0].length;
}

function countTrailingSpaces(text: string): number {
  return text.match(/\s*$/)![0].length;
}
