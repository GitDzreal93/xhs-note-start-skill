#!/usr/bin/env node
// ============================================================
// @xhs-card/cli — 命令行入口
// ============================================================

import { Command } from 'commander';
import { generateCommand } from './generate';
import { previewCommand } from './preview';

const program = new Command();

program
  .name('xhs-card')
  .description('小红书图文卡片生成工具 — CLI')
  .version('1.0.0');

// ============================================================
// generate 命令
// ============================================================
program
  .command('generate')
  .description('批量生成小红书图文卡片 PNG 图片')
  .option('-c, --config <path>', '配置文件路径 (JSON)')
  .option('--content <text>', '直接传入内容文本（DSL 格式）')
  .option('--title <text>', '卡片标题')
  .option('-o, --output <path>', '输出目录', './outputs')
  .option('--display-name <name>', '作者显示名称')
  .option('--handle <handle>', '作者 @昵称')
  .option('--bg-color <hex>', '卡片背景色', '#ffffff')
  .option('--text-color <hex>', '文字颜色', '#202938')
  .option('--accent-color <hex>', '强调色', '#2563eb')
  .option('--font-size <number>', '正文字号 (24-40)', '31')
  .option('--mode <mode>', '生成模式: auto | scroll', 'auto')
  .action(async (options) => {
    await generateCommand({
      config: options.config,
      content: options.content,
      title: options.title,
      output: options.output,
      displayName: options.displayName,
      handle: options.handle,
      bgColor: options.bgColor,
      textColor: options.textColor,
      accentColor: options.accentColor,
      fontSize: options.fontSize ? Number(options.fontSize) : undefined,
      mode: options.mode as any,
    });
  });

// ============================================================
// preview 命令
// ============================================================
program
  .command('preview')
  .description('启动预览网站，允许二次编辑和重新导出')
  .option('-c, --config <path>', '配置文件路径（JSON），自动加载')
  .option('-p, --port <number>', 'HTTP 服务端口', '3000')
  .option('--no-open', '不自动打开浏览器')
  .action(async (options) => {
    await previewCommand({
      config: options.config,
      port: Number(options.port),
      open: options.open,
    });
  });

// ============================================================
// run 命令 (generate + preview 一键执行)
// ============================================================
program
  .command('run')
  .description('一键生成卡 片图片并启动预览网站')
  .option('-c, --config <path>', '配置文件路径 (JSON)')
  .option('--content <text>', '直接传入内容文本')
  .option('-o, --output <path>', '输出目录', './outputs')
  .option('-p, --port <number>', '预览服务端口', '3000')
  .option('--display-name <name>', '作者显示名称')
  .option('--handle <handle>', '作者 @昵称')
  .option('--mode <mode>', '生成模式: auto | scroll', 'auto')
  .action(async (options) => {
    // 先生成
    await generateCommand({
      config: options.config,
      content: options.content,
      output: options.output,
      displayName: options.displayName,
      handle: options.handle,
      mode: options.mode as any,
    });

    // 再启动预览
    const configPath = options.config
      ? options.config
      : `${options.output}/config.json`;
    await previewCommand({
      config: configPath,
      port: Number(options.port),
      open: true,
    });
  });

// ============================================================
program.parse();
