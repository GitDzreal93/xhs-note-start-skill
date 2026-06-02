// ============================================================
// 小红书图文卡片 — 共享类型定义
// 从 refer/write-then-publish/src/app.js 提取并 TypeScript 化
// ============================================================

/** 中文字体选项 */
export type ZhFont = 'zh-system' | 'zh-song' | 'zh-kai' | 'zh-hei';

/** 英文字体选项 */
export type EnFont = 'en-system' | 'en-serif' | 'en-rounded' | 'en-mono';

/** 裁剪区域 */
export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 图片布局参数 */
export interface ImageLayout {
  widthScale: number;
  align: 'left' | 'center' | 'right';
}

/** 图片素材 */
export interface ImageAsset {
  src: string; // URL 或 base64
  name: string;
  crop?: CropRect | null;
  layout?: ImageLayout | null;
}

/** 完整的卡片配置 */
export interface CardConfig {
  content: string;
  displayName: string;
  handle: string;
  avatar?: string;
  avatarCrop?: CropRect | null;
  images: Record<string, ImageAsset>;
  // 视觉设置
  textColor: string;
  accentColor: string;
  bgColor: string;
  fontSize: number;
  lineHeight: number;
  zhFont: ZhFont;
  enFont: EnFont;
  imageHeight: number;
  // 输出设置
  canvasWidth?: number;
  canvasHeight?: number;
  mode?: 'auto' | 'scroll';
}

// ============================================================
// DSL 解析类型
// ============================================================

export interface Token {
  text: string;
  bold?: boolean;
  italic?: boolean;
  color?: string;
  bgColor?: string;
  sourceStart: number;
  sourceEnd: number;
}

export type Block = ImageBlock | H1Block | H2Block | QuoteBlock | ParagraphBlock;

export interface ImageBlock {
  type: 'image';
  id: string;
}

export interface H1Block {
  type: 'h1';
  tokens: Token[];
}

export interface H2Block {
  type: 'h2';
  tokens: Token[];
}

export interface QuoteBlock {
  type: 'quote';
  tokens: Token[];
}

export interface ParagraphBlock {
  type: 'p';
  tokens: Token[];
}

// ============================================================
// 排版 & 渲染类型
// ============================================================

export interface TextStyle {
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

export interface TextPageItem {
  type: 'text';
  blockType: string;
  line: Token[];
  style: TextStyle;
  x: number;
  y: number;
  lineHeight: number;
}

export interface ImagePageItem {
  type: 'image';
  imageId: string;
  image: any; // Canvas Image
  sourceRect: CropRect;
  baseWidth: number;
  maxWidth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export type PageItem = TextPageItem | ImagePageItem;

export interface Page {
  avatar: any; // Canvas Image | null
  badge: any; // Canvas Image | null
  settings: CardConfig;
  items: PageItem[];
  bounds?: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
  scrollOffset?: number;
  scrollMax?: number;
}

// ============================================================
// 渲染输出
// ============================================================

export interface RenderResult {
  /** PNG buffer 数组 */
  buffers: Buffer[];
  /** 每张卡片的宽度 */
  width: number;
  /** 每张卡片的高度 */
  height: number;
  /** 生成模式 */
  mode: 'auto' | 'scroll';
}

// ============================================================
// 默认值
// ============================================================

export const DEFAULT_CARD_CONFIG: Omit<CardConfig, 'content'> = {
  displayName: '未命名作者',
  handle: '@profile',
  avatar: undefined,
  avatarCrop: null,
  images: {},
  textColor: '#202938',
  accentColor: '#2563eb',
  bgColor: '#ffffff',
  fontSize: 31,
  lineHeight: 1.85,
  zhFont: 'zh-system',
  enFont: 'en-system',
  imageHeight: 520,
  canvasWidth: 864,
  canvasHeight: 1152,
  mode: 'auto',
};
