// ============================================================
// 渲染引擎 — Canvas 绘制
// 从 refer/write-then-publish/src/app.js 提取并 TypeScript 化
// ============================================================

import type { CardConfig, CropRect, Page, PageItem, Token } from './types';
import { fontString, fontFamilyForText } from './fonts';
import { clampCropRect } from './layout';

// Re-export fontString for use by callers who need text hit mapping
export { fontString };

// CRITICAL: @napi-rs/canvas uses a different font string format.
// It requires weight BEFORE style, e.g. "650 30px PingFang SC"
// NOT the CSS-standard "italic 650 30px ..." format.
// We fix this in drawTextLine where we build the font string.

// ============================================================
// 工具函数
// ============================================================

function isDarkHexColor(hex: string): boolean {
  const match = String(hex || '').match(/^#?([0-9a-fA-F]{6})$/);
  if (!match) return false;
  const value = match[1];
  const red = Number.parseInt(value.slice(0, 2), 16);
  const green = Number.parseInt(value.slice(2, 4), 16);
  const blue = Number.parseInt(value.slice(4, 6), 16);
  return (red * 299 + green * 587 + blue * 114) / 1000 < 128;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function clampText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let result = text;
  while (result.length > 1 && ctx.measureText(`${result}...`).width > maxWidth) {
    result = result.slice(0, -1);
  }
  return `${result}...`;
}

function drawSourceImage(
  ctx: CanvasRenderingContext2D,
  image: any,
  sourceRect: CropRect,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  ctx.drawImage(
    image,
    sourceRect.x,
    sourceRect.y,
    sourceRect.width,
    sourceRect.height,
    x,
    y,
    width,
    height,
  );
}

function drawSourceCoverImage(
  ctx: CanvasRenderingContext2D,
  image: any,
  sourceRect: CropRect,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  const sourceAspect = sourceRect.width / sourceRect.height;
  const destAspect = width / height;
  let sx = sourceRect.x;
  let sy = sourceRect.y;
  let sw = sourceRect.width;
  let sh = sourceRect.height;

  if (sourceAspect > destAspect) {
    sw = sourceRect.height * destAspect;
    sx = sourceRect.x + (sourceRect.width - sw) / 2;
  } else {
    sh = sourceRect.width / destAspect;
    sy = sourceRect.y + (sourceRect.height - sh) / 2;
  }
  ctx.drawImage(image, sx, sy, sw, sh, x, y, width, height);
}

// ============================================================
// 绘制组件
// ============================================================

function drawBackground(ctx: CanvasRenderingContext2D, settings: CardConfig) {
  ctx.fillStyle = settings.bgColor;
  ctx.fillRect(0, 0, settings.canvasWidth || 864, settings.canvasHeight || 1152);
}

function drawHeader(
  ctx: CanvasRenderingContext2D,
  settings: CardConfig,
  avatar: any,
  badge: any,
) {
  const x = 42;
  const y = 38;
  const size = 82;
  const darkCard = isDarkHexColor(settings.bgColor);

  // 圆形头像
  ctx.save();
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  if (avatar) {
    drawSourceCoverImage(
      ctx,
      avatar,
      clampCropRect(settings.avatarCrop, avatar),
      x,
      y,
      size,
      size,
    );
  } else {
    ctx.fillStyle = '#d8edc0';
    ctx.fillRect(x, y, size, size);
  }
  ctx.restore();

  // 头像边框
  ctx.lineWidth = 2;
  ctx.strokeStyle = darkCard ? 'rgba(255,255,255,.2)' : 'rgba(32,41,56,.12)';
  ctx.beginPath();
  ctx.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
  ctx.stroke();

  // 名称
  const textX = 152;
  ctx.fillStyle = settings.textColor;
  ctx.font = `650 30px ${fontFamilyForText(settings.displayName, settings.zhFont, settings.enFont)}`;
  ctx.textBaseline = 'alphabetic';
  const name = clampText(ctx, settings.displayName, 430);
  ctx.fillText(name, textX, 72);

  // 认证标识
  const nameWidth = ctx.measureText(name).width;
  drawVerifiedBadge(ctx, badge, textX + nameWidth + 24, 59);

  // Handle
  ctx.fillStyle = darkCard ? 'rgba(255,255,255,.72)' : '#6f7785';
  ctx.font = `400 29px ${fontFamilyForText(settings.handle, settings.zhFont, settings.enFont)}`;
  ctx.fillText(clampText(ctx, settings.handle, 480), textX, 113);

  // 三点菜单
  ctx.fillStyle = darkCard ? 'rgba(255,255,255,.5)' : '#9aa2af';
  for (let i = 0; i < 3; i += 1) {
    ctx.beginPath();
    ctx.arc(769 + i * 16, 79, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawVerifiedBadge(
  ctx: CanvasRenderingContext2D,
  badge: any,
  x: number,
  y: number,
) {
  ctx.save();
  if (badge) {
    const size = 34;
    ctx.drawImage(badge, x - size / 2, y - size / 2, size, size);
  } else {
    ctx.fillStyle = '#1d9bf0';
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4.7;
    ctx.lineCap = 'square';
    ctx.lineJoin = 'miter';
    ctx.beginPath();
    ctx.moveTo(x - 8.4, y - 0.7);
    ctx.lineTo(x - 2.2, y + 5.8);
    ctx.lineTo(x + 9.6, y - 8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawImageBlock(ctx: CanvasRenderingContext2D, item: PageItem) {
  const imgItem = item as any;
  ctx.save();
  roundedRect(ctx, imgItem.x, imgItem.y, imgItem.width, imgItem.height, imgItem.radius);
  ctx.clip();
  drawSourceImage(ctx, imgItem.image, imgItem.sourceRect, imgItem.x, imgItem.y, imgItem.width, imgItem.height);
  ctx.restore();
}

function drawTextLine(
  ctx: CanvasRenderingContext2D,
  item: PageItem,
  _settings: CardConfig,
) {
  const textItem = item as any;
  const { style, line, x, y, lineHeight } = textItem;

  // 引用竖线
  if (style.quote) {
    ctx.fillStyle = _settings.accentColor;
    roundedRect(ctx, x - 28, y + 7, 7, lineHeight - 13, 4);
    ctx.fill();
  }

  let cursor = x;
  const baseline = y + Math.round(lineHeight * 0.75);

  for (const token of line as Token[]) {
    // Build font string: @napi-rs/canvas expects "weight size family"
    const family = fontFamilyForText(token.text, style.zhFont, style.enFont);
    const weight = token.bold ? 650 : style.weight;
    ctx.font = `${weight} ${style.size}px ${family}`;

    const width = ctx.measureText(token.text).width;

    // 文字背景色
    if (token.bgColor) {
      ctx.fillStyle = token.bgColor;
      roundedRect(
        ctx,
        cursor - 3,
        y + Math.round(lineHeight * 0.14),
        width + 6,
        Math.round(lineHeight * 0.72),
        7,
      );
      ctx.fill();
    }

    // 文字颜色
    ctx.fillStyle = token.color || style.color;
    ctx.fillText(token.text, cursor, baseline);
    cursor += width;
  }
}

// ============================================================
// 主绘制入口
// ============================================================

export interface DrawContext {
  canvas: any; // Canvas (browser Canvas or @napi-rs/canvas)
  ctx: CanvasRenderingContext2D;
}

/**
 * 将整个 page 绘制到 canvas context。
 */
export function drawPageToContext(
  dctx: DrawContext,
  page: Page,
  scrollPage = false,
) {
  const { ctx } = dctx;
  const settings = page.settings;

  drawBackground(ctx, settings);
  drawHeader(ctx, settings, page.avatar, page.badge);

  if (!scrollPage) {
    for (const item of page.items) {
      if (item.type === 'image') drawImageBlock(ctx, item);
      if (item.type === 'text') drawTextLine(ctx, item, settings);
    }
    return;
  }

  // 滑动模式 — clip 到内容区域，translated by scrollOffset
  const { bounds } = page;
  if (!bounds) {
    // No bounds set, draw as normal
    for (const item of page.items) {
      if (item.type === 'image') drawImageBlock(ctx, item);
      if (item.type === 'text') drawTextLine(ctx, item, settings);
    }
    return;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(bounds.left, bounds.top, bounds.right - bounds.left, bounds.bottom - bounds.top);
  ctx.clip();
  ctx.translate(0, bounds.top - (page.scrollOffset || 0));

  for (const item of page.items) {
    if (item.type === 'image') drawImageBlock(ctx, item);
    if (item.type === 'text') drawTextLine(ctx, item, settings);
  }
  ctx.restore();

  // 分割线
  ctx.strokeStyle = isDarkHexColor(settings.bgColor)
    ? 'rgba(255,255,255,.12)'
    : 'rgba(23,32,47,.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(bounds.left, bounds.top - 10);
  ctx.lineTo(bounds.right, bounds.top - 10);
  ctx.stroke();
}

/**
 * 收集文本点击区域（用于浏览器端的预览交互）。
 */
export function collectTextHits(
  dctx: DrawContext,
  page: Page,
  scrollPage = false,
): Array<{
  x: number;
  y: number;
  width: number;
  height: number;
  sourceStart: number;
  sourceEnd: number;
}> {
  const { ctx } = dctx;
  const hits: any[] = [];
  const bounds = page.bounds || null;

  for (const item of page.items) {
    if (item.type !== 'text') continue;
    const textItem = item as any;
    let cursor = textItem.x;
    const y = scrollPage && bounds
      ? bounds.top + textItem.y - (page.scrollOffset || 0)
      : textItem.y;

    if (
      scrollPage &&
      bounds &&
      (y + textItem.lineHeight < bounds.top || y > bounds.bottom)
    ) {
      continue;
    }

    for (const token of textItem.line as Token[]) {
      const family = fontFamilyForText(token.text, textItem.style.zhFont, textItem.style.enFont);
      const weight = token.bold ? 650 : textItem.style.weight;
      ctx.font = `${weight} ${textItem.style.size}px ${family}`;
      const width = ctx.measureText(token.text).width;

      if (
        !/^\s+$/.test(token.text) &&
        Number.isFinite(token.sourceStart) &&
        Number.isFinite(token.sourceEnd)
      ) {
        const top = scrollPage && bounds
          ? Math.max(y, bounds.top)
          : y;
        const bottom = scrollPage && bounds
          ? Math.min(y + textItem.lineHeight, bounds.bottom)
          : y + textItem.lineHeight;
        hits.push({
          x: cursor,
          y: top,
          width,
          height: Math.max(0, bottom - top),
          sourceStart: token.sourceStart,
          sourceEnd: token.sourceEnd,
        });
      }
      cursor += width;
    }
  }

  return hits;
}
