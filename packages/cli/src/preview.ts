// ============================================================
// CLI: preview 命令 — 启动预览网站
// ============================================================

import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import open from 'open';

export interface PreviewOptions {
  config?: string;
  port: number;
  open: boolean;
}

/**
 * MIME 类型映射。
 */
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_TYPES[ext] || 'application/octet-stream';
}

export async function previewCommand(options: PreviewOptions): Promise<void> {
  const port = options.port || 3000;

  // 确定 web 根目录（packages/web/）
  let webRoot = path.resolve(__dirname, '../../web');
  if (!fs.existsSync(path.join(webRoot, 'index.html'))) {
    // 可能是从 monorepo 根目录运行的
    webRoot = path.resolve(process.cwd(), 'packages/web');
  }
  if (!fs.existsSync(path.join(webRoot, 'index.html'))) {
    console.error('找不到预览网站文件。请确保 packages/web/index.html 存在。');
    process.exit(1);
  }

  // 如果指定了 config，复制到 web 目录供加载
  let configData: any = null;
  if (options.config) {
    const configPath = path.resolve(options.config);
    if (fs.existsSync(configPath)) {
      configData = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
      // 将图片 base64 数据也读入（如果有）
      const configDir = path.dirname(configPath);
      if (configData.images) {
        for (const [id, img] of Object.entries(configData.images) as any) {
          const imgAsset = img as any;
          if (imgAsset.src && !imgAsset.src.startsWith('data:') && !imgAsset.src.startsWith('http')) {
            const imgPath = path.resolve(configDir, imgAsset.src);
            if (fs.existsSync(imgPath)) {
              const imgBuffer = fs.readFileSync(imgPath);
              const ext = path.extname(imgPath).toLowerCase();
              const mimeType = MIME_TYPES[ext] || 'image/png';
              imgAsset.src = `data:${mimeType};base64,${imgBuffer.toString('base64')}`;
            }
          }
        }
      }
    }
  }

  const server = http.createServer((req, res) => {
    // API: 获取配置
    if (req.url === '/api/config' && configData) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(configData));
      return;
    }

    // 静态文件服务
    let filePath = path.join(webRoot, req.url === '/' ? 'index.html' : req.url || '');
    filePath = path.normalize(filePath);

    // 安全检查
    if (!filePath.startsWith(webRoot)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(webRoot, 'index.html');
    }

    const mimeType = getMimeType(filePath);
    const content = fs.readFileSync(filePath);

    res.writeHead(200, {
      'Content-Type': mimeType,
      'Cache-Control': 'no-cache',
    });
    res.end(content);
  });

  server.listen(port, () => {
    const previewUrl = `http://localhost:${port}`;
    console.log('');
    console.log('🔍 预览网站已启动');
    console.log(`  地址: ${previewUrl}`);
    if (configData) {
      console.log(`  配置: ${path.resolve(options.config!)}`);
      console.log(`  卡片数: ${configData.content ? '已加载' : '无内容'}`);
    }
    console.log('');
    console.log('  ✏️  可在浏览器中二次编辑文字和样式');
    console.log('  📥  编辑完成后点击"批量下载"重新导出');
    console.log('  ⌨️  按 Ctrl+C 停止服务');
    console.log('');

    if (options.open !== false) {
      open(previewUrl);
    }
  });
}
