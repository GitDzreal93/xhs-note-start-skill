// ============================================================
// @xhs-card/core — 主入口
// 小红书图文卡片渲染引擎
// ============================================================

import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import type { CardConfig, ImageAsset, RenderResult, Page } from './types';
import { DEFAULT_CARD_CONFIG } from './types';
import { parseBlocks } from './parser';
import { buildPages, buildScrollPage } from './layout';
import { drawPageToContext, collectTextHits, type DrawContext, fontString } from './renderer';

// Re-export types and utilities for consumers
export type { CardConfig, ImageAsset, RenderResult, Page, CropRect } from './types';
export { DEFAULT_CARD_CONFIG } from './types';
export { parseBlocks, parseInline } from './parser';
export { buildPages, buildScrollPage, styleForBlock, wrapTokens } from './layout';
export { drawPageToContext, drawPageToContext as drawPage, collectTextHits } from './renderer';

// ============================================================
// 认证徽章 SVG
// ============================================================

const VERIFIED_BADGE_SRC = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="0 0 112 112">
  <g fill="#1d9bf0">
    <circle cx="56" cy="56" r="34"/>
    <circle cx="56" cy="25" r="18"/>
    <circle cx="78" cy="34" r="18"/>
    <circle cx="87" cy="56" r="18"/>
    <circle cx="78" cy="78" r="18"/>
    <circle cx="56" cy="87" r="18"/>
    <circle cx="34" cy="78" r="18"/>
    <circle cx="25" cy="56" r="18"/>
    <circle cx="34" cy="34" r="18"/>
  </g>
  <path d="M34 55.5 48.5 70 79 36" fill="none" stroke="#fff" stroke-width="11" stroke-linecap="square" stroke-linejoin="miter"/>
</svg>`)}`;

// ============================================================
// 默认头像 SVG
// ============================================================

const DEFAULT_AVATAR_SRC = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`
<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
  <rect width="160" height="160" fill="#b8dd8a"/>
  <circle cx="80" cy="82" r="55" fill="#f5f3d8" stroke="#223622" stroke-width="7"/>
  <path d="M42 48c16-15 56-16 76 1" fill="none" stroke="#223622" stroke-width="8" stroke-linecap="round"/>
  <circle cx="59" cy="75" r="7" fill="#223622"/>
  <circle cx="100" cy="75" r="7" fill="#223622"/>
  <path d="M63 105c10 9 25 9 35 0" fill="none" stroke="#223622" stroke-width="7" stroke-linecap="round"/>
  <rect x="39" y="62" width="31" height="20" rx="6" fill="none" stroke="#223622" stroke-width="5"/>
  <rect x="90" y="62" width="31" height="20" rx="6" fill="none" stroke="#223622" stroke-width="5"/>
  <path d="M70 72h20" stroke="#223622" stroke-width="5"/>
</svg>`)}`;

// ============================================================
// 图片加载器
// ============================================================

async function imageLoader(src: string): Promise<any> {
  // Data URL 或远程 URL
  if (src.startsWith('data:')) {
    return loadImage(Buffer.from(src.split(',')[1], 'base64'));
  }
  // 远程 URL — fetch 后转 buffer
  const response = await fetch(src);
  const arrayBuffer = await response.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  return loadImage(buffer);
}

// ============================================================
// 配置合并
// ============================================================

function mergeConfig(partial: Partial<CardConfig>): CardConfig {
  return {
    ...DEFAULT_CARD_CONFIG,
    ...partial,
    images: { ...(partial.images || {}) },
  } as CardConfig;
}

// ============================================================
// 主渲染函数
// ============================================================

export interface RenderOptions {
  /** 卡片配置 */
  config: Partial<CardConfig>;
  /** 输出目录（CLI 使用） */
  outputDir?: string;
}

/**
 * 渲染卡片为 PNG buffer 数组。
 * 这是主要的公共 API。
 */
export async function renderCards(options: RenderOptions): Promise<RenderResult> {
  const config = mergeConfig(options.config);
  const cw = config.canvasWidth!;
  const ch = config.canvasHeight!;
  const mode = config.mode || 'auto';

  // 加载资源
  const avatar = await imageLoader(config.avatar || DEFAULT_AVATAR_SRC).catch(() => null);
  const badge = await imageLoader(VERIFIED_BADGE_SRC).catch(() => null);

  // 解析内容
  const blocks = parseBlocks(config.content);

  // 排版
  let pages: Page[];
  if (mode === 'scroll') {
    const scrollPage = await buildScrollPage({
      settings: config,
      blocks,
      avatar,
      badge,
      imageLoader,
    });
    pages = [scrollPage];
  } else {
    pages = await buildPages({
      settings: config,
      blocks,
      avatar,
      badge,
      imageLoader,
    });
  }

  // 渲染每页为 PNG buffer
  const buffers: Buffer[] = [];
  for (const page of pages) {
    const canvas = createCanvas(cw, ch);
    const ctx = canvas.getContext('2d');
    (ctx as any).imageSmoothingQuality = 'high';

    const dctx: DrawContext = { canvas, ctx: ctx as any };
    const isScroll = mode === 'scroll';
    drawPageToContext(dctx, page, isScroll);

    // 收集文本点击区域（可选）
    const textHits = collectTextHits(dctx, page, isScroll);
    (canvas as any)._textHits = textHits;

    const pngBuffer = await canvas.encode('png');
    buffers.push(Buffer.from(pngBuffer));
  }

  return {
    buffers,
    width: cw,
    height: ch,
    mode,
  };
}

/**
 * 快速生成单张卡片（便利方法）。
 */
export async function renderSingleCard(config: Partial<CardConfig>): Promise<Buffer> {
  const result = await renderCards({ config: { ...config, mode: 'auto' } });
  return result.buffers[0];
}

/**
 * 注册自定义字体（Node.js 端）。
 * 调用示例：registerFont('/path/to/PingFang.ttf', 'PingFang SC')
 */
export function registerFont(fontPath: string, family: string) {
  GlobalFonts.registerFromPath(fontPath, family);
}

/**
 * 注册系统默认中文字体（macOS 常见路径）。
 */
export function registerSystemFonts() {
  const fontMap: Record<string, string> = {
    'PingFang SC': '/System/Library/Fonts/PingFang.ttc',
    'Heiti SC': '/System/Library/Fonts/STHeiti Light.ttc',
    STKaiti: '/System/Library/Fonts/STKaiti.ttc',
    'Kaiti SC': '/System/Library/Fonts/STKaiti.ttc',
    STSongti: '/System/Library/Fonts/STSongti.ttc',
    'Songti SC': '/System/Library/Fonts/STSongti.ttc',
  };

  const fs = require('fs');
  for (const [family, path] of Object.entries(fontMap)) {
    if (fs.existsSync(path)) {
      try {
        GlobalFonts.registerFromPath(path, family);
      } catch {
        // 字体注册失败，跳过
      }
    }
  }
}
