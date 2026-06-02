// ============================================================
// 排版引擎 — 将 Block 树转换为分页后的 PageItem 列表
// 从 refer/write-then-publish/src/app.js 提取并 TypeScript 化
// ============================================================

import { createCanvas as nodeCreateCanvas } from '@napi-rs/canvas';
import type {
  Block,
  CardConfig,
  CropRect,
  ImageLayout,
  Page,
  PageItem,
  Token,
} from './types';
import { fontString, fontFamilyForText } from './fonts';

// ============================================================
// 常量
// ============================================================

const CARD_SIDE_PADDING = 42;

// ============================================================
// 图片工具
// ============================================================

export function clampCropRect(crop: CropRect | null | undefined, image: { width: number; height: number }): CropRect {
  if (!crop) return { x: 0, y: 0, width: image.width, height: image.height };
  const width = clamp(Number(crop.width) || image.width, 20, image.width);
  const height = clamp(Number(crop.height) || image.height, 20, image.height);
  return {
    x: clamp(Number(crop.x) || 0, 0, image.width - width),
    y: clamp(Number(crop.y) || 0, 0, image.height - height),
    width,
    height,
  };
}

function normalizeImageLayout(layout?: ImageLayout | null): ImageLayout {
  const value = layout || { widthScale: 1, align: 'center' as const };
  return {
    widthScale: clamp(Number(value.widthScale) || 1, 0.25, 20),
    align: (['left', 'center', 'right'].includes(value.align) ? value.align : 'center') as ImageLayout['align'],
  };
}

export function imageBlockSize(
  sourceRect: CropRect,
  maxWidth: number,
  maxHeight: number,
  layout?: ImageLayout | null,
) {
  const normalized = normalizeImageLayout(layout);
  const aspect = sourceRect.width / sourceRect.height;
  const baseWidth = Math.min(maxWidth, maxHeight * aspect);
  const maxScale = baseWidth > 0 ? maxWidth / baseWidth : 1;
  const widthScale = clamp(normalized.widthScale, 0.25, maxScale);
  const width = baseWidth * widthScale;
  const height = width / aspect;
  const maxOffset = Math.max(0, maxWidth - width);
  let offsetX = maxOffset / 2;

  if (normalized.align === 'left') {
    offsetX = 0;
  } else if (normalized.align === 'right') {
    offsetX = maxOffset;
  }

  return { width, height, offsetX, baseWidth, maxWidth };
}

// ============================================================
// 文本排版
// ============================================================

interface TextStyle {
  zhFont: string;
  enFont: string;
  size: number;
  lineHeight: number;
  weight: number;
  italic: boolean;
  marginTop: number;
  marginBottom: number;
  color: string;
  quote?: boolean;
}

export function styleForBlock(type: string, settings: CardConfig): TextStyle {
  const baseSize = settings.fontSize;
  const fontFamily = {
    zhFont: settings.zhFont,
    enFont: settings.enFont,
  };

  if (type === 'h1') {
    return {
      ...fontFamily,
      size: Math.round(baseSize * 1.36),
      lineHeight: 1.45,
      weight: 650,
      italic: false,
      marginTop: 22,
      marginBottom: 10,
      color: settings.textColor,
    };
  }
  if (type === 'h2') {
    return {
      ...fontFamily,
      size: Math.round(baseSize * 1.12),
      lineHeight: 1.55,
      weight: 560,
      italic: false,
      marginTop: 20,
      marginBottom: 6,
      color: settings.textColor,
    };
  }
  if (type === 'quote') {
    return {
      ...fontFamily,
      size: baseSize,
      lineHeight: settings.lineHeight,
      weight: 400,
      italic: false,
      marginTop: 18,
      marginBottom: 10,
      color: settings.textColor,
      quote: true,
    };
  }
  return {
    ...fontFamily,
    size: baseSize,
    lineHeight: settings.lineHeight,
    weight: 400,
    italic: false,
    marginTop: 16,
    marginBottom: 10,
    color: settings.textColor,
  };
}

/**
 * 测量 token 的渲染宽度。
 * ctx 只需要支持 measureText。
 */
export function measureToken(
  ctx: { font: string; measureText(text: string): { width: number } },
  token: Token,
  style: TextStyle,
): number {
  ctx.font = fontString(style, token);
  return ctx.measureText(token.text).width;
}

/**
 * Grapheme 分段 — 使用 Intl.Segmenter（Node 18+ 都支持）。
 */
function graphemeSegments(text: string): Array<{ text: string; start: number; end: number }> {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    const segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (part) => ({
      text: part.segment,
      start: part.index,
      end: part.index + part.segment.length,
    }));
  }

  // Fallback
  const result: Array<{ text: string; start: number; end: number }> = [];
  let index = 0;
  for (const char of Array.from(text)) {
    result.push({ text: char, start: index, end: index + char.length });
    index += char.length;
  }
  return result;
}

/**
 * 将 token 按语素拆分，英文单词合并为一个 unit。
 */
function splitTokenText(token: Token): Array<{
  text: string;
  start: number;
  end: number;
  sourceStart: number;
  sourceEnd: number;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  bgColor?: string;
}> {
  const text = token.text || '';
  const segments = graphemeSegments(text);
  const units: Array<any> = [];
  let word: any = null;

  function flushWord() {
    if (!word) return;
    units.push(word);
    word = null;
  }

  for (const segment of segments) {
    if (/^[A-Za-z0-9_@#%+./:-]$/.test(segment.text)) {
      if (!word) {
        word = {
          text: '',
          start: segment.start,
          end: segment.end,
          sourceStart: token.sourceStart + segment.start,
          sourceEnd: token.sourceStart + segment.end,
          bold: token.bold,
          italic: token.italic,
          color: token.color,
          bgColor: token.bgColor,
        };
      }
      word.text += segment.text;
      word.end = segment.end;
      word.sourceEnd = token.sourceStart + segment.end;
      continue;
    }
    flushWord();
    units.push({
      text: segment.text,
      start: segment.start,
      end: segment.end,
      sourceStart: token.sourceStart + segment.start,
      sourceEnd: token.sourceStart + segment.end,
      bold: token.bold,
      italic: token.italic,
      color: token.color,
      bgColor: token.bgColor,
    });
  }

  flushWord();
  return units;
}

function isNoLineStartPunctuation(text: string): boolean {
  return /^[,.;:!?，。！？；：、…）\])}】》〉」』”’"'、]+$/.test(text);
}

function isNoLineEndPunctuation(text: string): boolean {
  return /^[（\[(【《〈「『“‘"']+$/.test(text);
}

/**
 * 将 token 数组按宽度折行。
 */
export function wrapTokens(
  ctx: { font: string; measureText(text: string): { width: number } },
  tokens: Token[],
  style: TextStyle,
  maxWidth: number,
): Token[][] {
  const lines: Token[][] = [];
  let line: Token[] = [];
  let width = 0;

  function pushLine() {
    while (line.length && /^\s+$/.test(line[0].text)) {
      width -= measureToken(ctx, line[0], style);
      line.shift();
    }
    while (line.length && /^\s+$/.test(line[line.length - 1].text)) {
      width -= measureToken(ctx, line[line.length - 1], style);
      line.pop();
    }
    if (line.length) lines.push(line);
    line = [];
    width = 0;
  }

  for (const token of tokens) {
    for (const unit of splitTokenText(token)) {
      const part: Token = {
        text: unit.text,
        bold: unit.bold,
        italic: unit.italic,
        color: unit.color,
        bgColor: unit.bgColor,
        sourceStart: unit.sourceStart,
        sourceEnd: unit.sourceEnd,
      };
      const measured = measureToken(ctx, part, style);
      const shouldStayWithPrevious = isNoLineStartPunctuation(unit.text);
      const previousText = line.length ? line[line.length - 1].text : '';
      const previousNeedsNext = isNoLineEndPunctuation(previousText);

      if (width + measured > maxWidth && line.length && !shouldStayWithPrevious && !previousNeedsNext) {
        pushLine();
      }
      if (!line.length && /^\s+$/.test(unit.text)) continue;
      if (!line.length && shouldStayWithPrevious && lines.length) {
        lines[lines.length - 1].push(part);
        continue;
      }
      line.push(part);
      width += measured;
    }
  }

  pushLine();
  return lines;
}

// ============================================================
// 分页引擎
// ============================================================

export interface BuildPagesInput {
  settings: CardConfig;
  blocks: Block[];
  avatar: any; // Canvas Image | null
  badge: any; // Canvas Image | null
  imageLoader: (src: string) => Promise<any>;
}

export function createEmptyPage(avatar: any, badge: any, settings: CardConfig): Page {
  return { avatar, badge, settings, items: [] };
}

/**
 * 根据 blocks 自动分页（auto 模式）。
 */
export async function buildPages(input: BuildPagesInput): Promise<Page[]> {
  const { settings, blocks, avatar, badge, imageLoader } = input;
  const measureCanvas = createMeasureCanvas();
  const ctx = measureCanvas.getContext('2d')!;
  const imageCache: Record<string, any> = {};

  const cw = settings.canvasWidth || 864;
  const ch = settings.canvasHeight || 1152;
  const bounds = {
    left: 42,
    right: cw - 42,
    top: 158,
    bottom: ch - 62,
  };
  const contentWidth = bounds.right - bounds.left;

  const pages: Page[] = [];
  let page = createEmptyPage(avatar, badge, settings);
  let y = bounds.top;
  let hasContent = false;

  function finishPage() {
    if (page.items.length) {
      pages.push(page);
    }
    page = createEmptyPage(avatar, badge, settings);
    y = bounds.top;
    hasContent = false;
  }

  function ensureSpace(height: number, topMargin = 0) {
    if (hasContent && y + topMargin + height > bounds.bottom) {
      finishPage();
    }
    if (!hasContent) topMargin = 0;
    y += topMargin;
  }

  for (const block of blocks) {
    if (block.type === 'image') {
      const data = settings.images[block.id];
      if (!data) continue;
      if (!imageCache[block.id]) {
        imageCache[block.id] = await imageLoader(data.src).catch(() => null);
      }
      const img = imageCache[block.id];
      if (!img) continue;

      const sourceRect = clampCropRect(data.crop, img);
      const maxImgHeight = Math.min(settings.imageHeight, bounds.bottom - bounds.top);
      const size = imageBlockSize(sourceRect, contentWidth, maxImgHeight, data.layout as any);

      ensureSpace(size.height, hasContent ? 24 : 0);
      page.items.push({
        type: 'image',
        imageId: block.id,
        image: img,
        sourceRect,
        baseWidth: size.baseWidth,
        maxWidth: size.maxWidth,
        x: bounds.left + size.offsetX,
        y,
        width: size.width,
        height: size.height,
        radius: 13,
      });
      y += size.height + 34;
      hasContent = true;
      continue;
    }

    const style = styleForBlock(block.type, settings);
    const lineHeight = Math.ceil(style.size * style.lineHeight);
    const textWidth = style.quote ? contentWidth - 28 : contentWidth;
    const lines = wrapTokens(ctx, block.tokens, style, textWidth);
    let firstLine = true;

    for (const line of lines) {
      const topMargin = firstLine ? (hasContent ? style.marginTop : 0) : 0;
      ensureSpace(lineHeight, topMargin);
      page.items.push({
        type: 'text',
        blockType: block.type,
        line,
        style,
        x: bounds.left + (style.quote ? 28 : 0),
        y,
        lineHeight,
      });
      y += lineHeight;
      firstLine = false;
      hasContent = true;
    }

    if (lines.length) {
      y += style.marginBottom;
    }
  }

  finishPage();
  return pages.length ? pages : [createEmptyPage(avatar, badge, settings)];
}

/**
 * 构建滑动截图模式页面。
 */
export async function buildScrollPage(input: BuildPagesInput): Promise<Page> {
  const { settings, blocks, avatar, badge, imageLoader } = input;
  const measureCanvas = createMeasureCanvas();
  const ctx = measureCanvas.getContext('2d')!;
  const imageCache: Record<string, any> = {};

  const cw = settings.canvasWidth || 864;
  const ch = settings.canvasHeight || 1152;
  const bounds = {
    left: 42,
    right: cw - 42,
    top: 158,
    bottom: ch - 62,
  };
  const contentWidth = bounds.right - bounds.left;
  const viewportHeight = bounds.bottom - bounds.top;

  const page: Page = {
    avatar,
    badge,
    settings,
    items: [],
    bounds,
    scrollOffset: 0,
    scrollMax: 0,
  };
  let y = 0;
  let hasContent = false;

  for (const block of blocks) {
    if (block.type === 'image') {
      const data = settings.images[block.id];
      if (!data) continue;
      if (!imageCache[block.id]) {
        imageCache[block.id] = await imageLoader(data.src).catch(() => null);
      }
      const img = imageCache[block.id];
      if (!img) continue;

      const sourceRect = clampCropRect(data.crop, img);
      const size = imageBlockSize(sourceRect, contentWidth, settings.imageHeight, data.layout as any);

      y += hasContent ? 24 : 0;
      page.items.push({
        type: 'image',
        imageId: block.id,
        image: img,
        sourceRect,
        baseWidth: size.baseWidth,
        maxWidth: size.maxWidth,
        x: bounds.left + size.offsetX,
        y,
        width: size.width,
        height: size.height,
        radius: 13,
      });
      y += size.height + 34;
      hasContent = true;
      continue;
    }

    const style = styleForBlock(block.type, settings);
    const lineHeight = Math.ceil(style.size * style.lineHeight);
    const textWidth = style.quote ? contentWidth - 28 : contentWidth;
    const lines = wrapTokens(ctx, block.tokens, style, textWidth);
    let firstLine = true;

    for (const line of lines) {
      y += firstLine && hasContent ? style.marginTop : 0;
      page.items.push({
        type: 'text',
        blockType: block.type,
        line,
        style,
        x: bounds.left + (style.quote ? 28 : 0),
        y,
        lineHeight,
      });
      y += lineHeight;
      firstLine = false;
      hasContent = true;
    }

    if (lines.length) {
      y += style.marginBottom;
    }
  }

  page.scrollMax = Math.max(0, y - viewportHeight);
  return page;
}

function createMeasureCanvas(): { getContext: (id: string) => any } {
  return nodeCreateCanvas(100, 100) as any;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}
