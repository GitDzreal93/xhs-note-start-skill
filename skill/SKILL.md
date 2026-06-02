---
name: xhs-note-start-skill
description: 自动生成小红书图文卡片。AI Agent 从零开始规划内容、编写 DSL、渲染图片、启动预览网站。用户只需提供主题，即可获得可编辑的图文卡片组。Use when the user asks for 小红书图文, 图文卡片, 小红书封面, 卡片生成, XHS images.
---

# XHS Note Start Skill

自动生成小红书风格的图文卡片。AI Agent 负责内容创作和排版，用户可在预览网站中二次编辑。

## 产物

1. **PNG 图片** — 864×1152 像素的图文卡片（默认 4-7 张）
2. **预览网站** — 可二次编辑文字、样式、图片，然后重新导出
3. **config.json** — 完整的卡片配置，可在后续重新加载

## 工作流

### Step 1: 理解需求

从用户输入中提取：

- 主题是什么？（一句话描述）
- 目标受众是谁？
- 有没有参考风格？（默认小红书经典白底黑字风格）
- 用户有无图片素材？（没有则用纯文字卡片）
- 发表平台？（小红书 3:4 是默认比例）

### Step 2: 内容规划

规划卡片结构，每张卡片一个核心观点：

```
卡片 01 / 封面钩子 / 大标题 + 副标题
卡片 02 / 核心观点 1 / 正文 + 插图（可选）
卡片 03 / 核心观点 2 / 正文
...
卡片 N / 总结 / 行动号召
```

建议 4-7 张卡片。如果内容较短，可以 2-3 张。

### Step 3: 生成 DSL 内容

使用 DSL 格式编写内容文本。语法参考 `references/dsl-format.md`。

快速参考：
- `# 标题` → 大标题
- `## 标题` → 小标题
- `**文字**` → 加粗
- `> 引用` → 引用块（左侧竖线标记）
- `{{color:#hex|文字}}` → 彩色文字
- `{{bg:#hex|文字}}` → 背景色文字
- `[[image:id]]` → 图片（需在配置中定义）

**编写技巧：**
- 普通段落不需要任何标记
- 不要所有内容都是标题
- 适当使用 `**加粗**` 突出关键词
- 每张卡片的文字量控制在 50-200 字
- 在 DSL 文本中不需要标注"第几张卡片"——系统会自动分页

### Step 4: 组装配置

创建 `config.json` 或直接传参给 CLI。关键字段：

```json
{
  "content": "DSL 格式的文本内容",
  "displayName": "作者名",
  "handle": "@username",
  "textColor": "#202938",
  "accentColor": "#2563eb",
  "bgColor": "#ffffff",
  "fontSize": 31,
  "lineHeight": 1.85,
  "zhFont": "zh-system",
  "enFont": "en-system",
  "imageHeight": 520,
  "mode": "auto",
  "images": {}
}
```

完整字段说明见 `references/style-guide.md`。

### Step 5: 生成图片

使用 CLI 生成：

```bash
# 方式 1: 从 config.json 生成
npx xhs-card generate --config config.json -o outputs/

# 方式 2: 直接传入内容
npx xhs-card generate --content "# 标题\n正文内容..." --display-name "作者" -o outputs/
```

CLI 会在 `outputs/` 下生成：
- `page-01.png`, `page-02.png`, ... （每张卡片）
- `config.json` （供预览网站加载）

### Step 6: 启动预览网站

```bash
npx xhs-card preview --config outputs/config.json --port 3000
```

或者一键生成+预览：

```bash
npx xhs-card run --config config.json -o outputs/ --port 3000
```

预览网站会：
1. 加载 AI 生成的内容
2. 显示所有卡片预览
3. 允许用户修改文字、样式、图片
4. 支持单张下载和批量打包下载

### Step 7: 交付

向用户展示：
- 生成了几张卡片
- 预览网站地址
- 输出目录路径
- 一张代表性的卡片截图

告知用户可以在预览网站中：
- ✏️ 修改文字内容
- 🎨 调整颜色、字体、字号
- 🖼️ 插入/裁剪图片
- 📥 重新下载单张或打包

## 注意事项

- **不要虚构用户信息** — 作者名和头像使用用户提供的，未提供则用默认值
- **文字可读性** — 确保文字不过小，颜色对比度足够
- **分页合理** — 不要在一张卡片上挤太多内容
- **图片版权** — 如果用户没有图片，用纯文字卡片，不要随机下载网络图片
- **不要写 HTML** — 这个 skill 通过 DSL + CLI 工作，不需要直接写 HTML
