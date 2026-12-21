# chat-demo

[English](README.md) | 简体中文

基于 DeepSeek API 的静态聊天示例。无需应用后端，浏览器直接请求配置的 API 服务。

> 本仓库 fork 自 [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo)，并通过 GitHub Pages 发布到 [jidanbings.github.io/chat-demo](https://jidanbings.github.io/chat-demo/)。

点击 [在线体验](https://jidanbings.github.io/chat-demo/) 即可使用，也可以前往 [Releases](https://github.com/deepseek-ai/deepseek-chat-demo/releases) 下载压缩包，解压后双击 `index.html` 在本地使用，无需安装或构建。首次使用时，请在设置中填写 API Key。

## 运行

准备 Node.js 22.12+ 和 pnpm：

```sh
git clone https://github.com/jidanbings/chat-demo.git
cd chat-demo
pnpm install
pnpm dev
```

打开 http://localhost:8090 。

生成静态产物：

```sh
pnpm build
```

产物位于 `dist/`，可部署到静态服务器，也可直接打开 `dist/index.html`。直接打开时，浏览器和 API 服务需允许 `file://` 页面的存储与跨域请求。

## 功能

- 多会话、自动标题、重命名与删除；编辑提问、重新生成和切换消息分支。
- 流式回答、深度思考、智能搜索、链接阅读与来源引用；支持停止和符合条件的继续生成。
- 附件上传、粘贴与拖拽，语音输入和回复朗读；移动端录音时输入框首行显示实时频谱。
- Markdown、代码高亮、KaTeX 公式和 Mermaid 图表。
- 简体中文与英文、浅色与深色主题、移动端布局、位置设置、历史导入导出。

## 数据

API Key 和设置保存在浏览器 localStorage，会话及附件原件保存在 IndexedDB，本地数据按浏览器用户配置和站点源（origin）隔离。发送对话、上传附件和使用语音功能时，相应内容会提交给配置的 API 服务。

设置中的历史导入导出使用 ZIP 格式。导入会在确认并校验成功后替换全部本地会话和附件；导出包含会话与本地可用的图片原件，不包含 API Key、设置或非图片附件原件。格式与保留范围见[历史导入导出](src/services/chat/history/README.md)。

设置 → 数据管理 → 删除所有对话，会在确认后清空全部本地会话、附件原件和未发送的草稿，停止正在生成的回复并回到新对话。API Key 和其他设置保留，已上传到 API 服务的文件不受影响。

## 接入自己的第三方 API

访客无需重新构建站点，可以在 **设置 → 数据管理 → API 设置** 中填写自己的 **API 地址、接口类型、模型和 API Key**，点击 **验证并保存** 后使用。

| 接口类型      | 请求端点                           | 说明                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------- | ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DeepSeek 兼容 | `<API 地址>/anthropic/v1/messages` | 服务商实现相应扩展时，支持附件、语音、联网搜索、自动标题等完整能力。地址可填 `https://api.deepseek.com` 或兼容中转站根地址；粘贴完整端点会自动归一化。                                                                                                                                                                                                                                                                       |
| OpenAI 兼容   | `<API 地址>/chat/completions`      | 支持图片对话（需选择支持视觉的模型）和语音输入（调用 `<API 地址>/audio/transcriptions`，语音识别模型默认为 `whisper-1`，可在 API 设置中修改）。图片会先缩小压缩，再以内嵌 `image_url` data URL 发送，服务商需接受图片内容块。非图片附件、语音朗读、智能搜索和自动标题不可用。服务商返回的 `reasoning_content` / `reasoning` 会显示为思考内容。地址应包含版本路径（如 `https://api.openai.com/v1`）；只填域名会自动补 `/v1`。 |

API 地址、模型、接口类型和 Key 只保存在当前浏览器 localStorage。浏览器会把请求（包含 Key 和对话内容）直接发往你填写的地址，本项目静态站点不代理也不存储这些数据。服务商需允许来自当前页面域名的跨域请求（CORS）。「验证并保存」会调用 `GET /models`；服务商未实现该接口时，可用「仍然保存」跳过验证。默认仍是 DeepSeek 官方接口（`https://api.deepseek.com`）和 `deepseek-flash` 模型。Anthropic 原生 `/v1/messages` + `x-api-key` 接口不在支持范围内。

## 开发

| 命令          | 用途                |
| ------------- | ------------------- |
| `pnpm dev`    | 启动开发服务器      |
| `pnpm build`  | 构建到 `dist/`      |
| `pnpm type`   | TypeScript 类型检查 |
| `pnpm lint`   | oxlint 检查         |
| `pnpm format` | oxfmt 格式化        |

[rspack.config.ts](rspack.config.ts) 以 `https://api.deepseek.com` 作为构建期默认地址。`createConfig({ apiOrigin, devServer })` 可修改该默认值和开发服务器代理；访客也可以在运行时于设置中覆盖 API 地址、接口类型和模型。

聊天默认使用 `deepseek-flash`，通过 Anthropic 兼容的 Messages / Files API 通信；语音使用 ASR / TTS 接口。请求使用搜索、链接阅读、标题和 `latest_reminder` 等扩展，接入服务需支持相应能力。附件实际支持的格式以服务端校验为准。

```text
src/
  app/                 应用布局、主题与全局样式
  components/          聊天、设置、Markdown 等界面组件
  i18n/                中英文文案
  services/
    api/               API 请求、SSE 与协议类型
    chat/              会话、消息分支、本地存储与历史导入导出
    markdown/          Markdown 解析、代码高亮与图表
    speech/            录音与朗读
  utils/               通用工具
```

## 许可证

[MIT](LICENSE)。构建会将许可证复制到 `dist/LICENSE`，分发时请一并保留；第三方依赖遵循各自的许可证。
