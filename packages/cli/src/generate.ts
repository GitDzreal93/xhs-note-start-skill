// ============================================================
// CLI: generate 命令 — 批量生成 PNG 图片
// ============================================================

import * as fs from 'node:fs';
import * as path from 'node:path';
import { renderCards, registerSystemFonts, CardConfig } from '@xhs-card/core';

export interface GenerateOptions {
  config?: string;
  content?: string;
  title?: string;
  output: string;
  displayName?: string;
  handle?: string;
  bgColor?: string;
  textColor?: string;
  accentColor?: string;
  fontSize?: number;
  mode?: 'auto' | 'scroll';
}

export async function generateCommand(options: GenerateOptions): Promise<void> {
  // 注册系统字体
  registerSystemFonts();

  let config: Partial<CardConfig> = {};

  // 优先从配置文件加载
  if (options.config) {
    const configPath = path.resolve(options.config);
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf-8');
      config = JSON.parse(raw);
    } else {
      console.error(`配置文件不存在: ${configPath}`);
      process.exit(1);
    }
  }

  // CLI 参数覆盖
  if (options.content) {
    config.content = options.content;
  }
  if (options.displayName) {
    config.displayName = options.displayName;
  }
  if (options.handle) {
    config.handle = options.handle.startsWith('@') ? options.handle : `@${options.handle}`;
  }
  if (options.bgColor) config.bgColor = options.bgColor;
  if (options.textColor) config.textColor = options.textColor;
  if (options.accentColor) config.accentColor = options.accentColor;
  if (options.fontSize) config.fontSize = options.fontSize;
  if (options.mode) config.mode = options.mode;

  // 验证必须有内容
  if (!config.content) {
    console.error('错误：没有内容。请通过 --config 或 --content 提供内容。');
    process.exit(1);
  }

  const outputDir = path.resolve(options.output || './outputs');
  fs.mkdirSync(outputDir, { recursive: true });

  console.log('正在生成卡片...');
  console.log(`  内容长度: ${config.content.length} 字符`);
  console.log(`  作者: ${config.displayName || '未设置'}`);
  console.log(`  模式: ${config.mode || 'auto'}`);

  try {
    const result = await renderCards({ config, outputDir });

    // 保存 PNG 文件
    for (let i = 0; i < result.buffers.length; i++) {
      const filename =
        result.mode === 'scroll'
          ? 'scroll-shot.png'
          : `page-${String(i + 1).padStart(2, '0')}.png`;
      const filePath = path.join(outputDir, filename);
      fs.writeFileSync(filePath, result.buffers[i]);
      console.log(`  ✓ ${filename} (${result.width}x${result.height})`);
    }

    // 保存配置（供预览网站读取）
    const configOutput = {
      ...config,
      // 不序列化图片 base64 到配置（太大）
      images: config.images || {},
    };
    const configJsonPath = path.join(outputDir, 'config.json');
    fs.writeFileSync(configJsonPath, JSON.stringify(configOutput, null, 2), 'utf-8');

    console.log('');
    console.log(`✅ 完成！生成了 ${result.buffers.length} 张图片 → ${outputDir}`);
    console.log(`   配置文件已保存到 ${configJsonPath}`);
  } catch (error) {
    console.error('渲染失败:', error);
    process.exit(1);
  }
}
