# chat-demo

English | [简体中文](README.zh-CN.md)

A static chat demo powered by the DeepSeek API. No application backend is required: the browser connects directly to the configured API service.

> This fork is published with GitHub Pages at [jidanbings.github.io/chat-demo](https://jidanbings.github.io/chat-demo/). It is based on [deepseek-ai/chat-demo](https://github.com/deepseek-ai/chat-demo).

You can [try the app online](https://jidanbings.github.io/chat-demo/) or download the archive from [Releases](https://github.com/deepseek-ai/deepseek-chat-demo/releases), extract it, and double-click `index.html` to use it locally without installation or a build. Enter your API key in Settings before your first chat.

## Getting started

Install Node.js 22.12+ and pnpm, then run:

```sh
git clone https://github.com/jidanbings/chat-demo.git
cd chat-demo
pnpm install
pnpm dev
```

Open http://localhost:8090.

To build the static site:

```sh
pnpm build
```

The output is written to `dist/`. Deploy it to a static web server or open `dist/index.html` directly. Opening the file directly requires browser support for storage on `file://` pages and an API service that permits their cross-origin requests.

## Features

- Multiple conversations with automatic titles, renaming, and deletion; edit prompts, regenerate replies, and switch between message branches.
- Streaming replies, deep thinking, smart search, link reading, and source citations; stop generation or continue eligible replies.
- Upload, paste, or drag and drop attachments; use voice input and read replies aloud. A live audio spectrum appears in the first row of the input area while recording on mobile.
- Markdown, syntax highlighting, KaTeX math, and Mermaid diagrams.
- Simplified Chinese and English, light and dark themes, mobile layouts, location settings, and chat history import and export.

## Data and storage

Your API key and settings are stored in the browser's localStorage. Conversations and original attachments are stored in IndexedDB. Local data is isolated by browser profile and site origin. Sending messages, uploading attachments, and using speech features sends the relevant content to the configured API service.

History import and export in Settings use ZIP archives. After confirmation and successful validation, importing replaces all local conversations and attachments. Exports include conversations and locally available original images, but exclude API keys, settings, and original non-image attachments. See the [history import/export documentation (Chinese)](src/services/chat/history/README.md) for the archive format and preservation details.

Settings → Data → Delete all chats clears all local conversations, original attachments, and unsent drafts after confirmation. It stops ongoing replies and returns to a new chat. Your API key and settings are preserved; files already uploaded to the API service are not deleted.

## Bring your own API

Visitors can use a third-party API without rebuilding the site. Open **Settings → Data → API settings**, choose an **API format**, enter the **API URL**, **Model**, and your own **API key**, then select **Verify and save**.

| API format          | Request endpoint                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| DeepSeek compatible | `<API URL>/anthropic/v1/messages` | Supports the full DeepSeek extension set when the provider implements it (files, speech, search, titles). The URL can be `https://api.deepseek.com` or a compatible relay root; a pasted full endpoint is normalized.                                                                                                                                                                                                                                                                                                                                                         |
| OpenAI compatible   | `<API URL>/chat/completions`      | Streaming image chat with a vision-capable model, plus voice input through `<API URL>/audio/transcriptions` (the speech-recognition model defaults to `whisper-1` and is configurable in API settings). Images are resized, compressed, and sent inline as `image_url` data URLs, so the provider must accept image content parts. Non-image attachments, read-aloud, smart search, and automatic titles are unavailable. `reasoning_content` / `reasoning` is shown as thinking. Include the version path, e.g. `https://api.openai.com/v1`; a bare domain gets `/v1` added. |

The URL, model, format, and key are saved only in this browser's localStorage. The browser sends requests (including the key and message content) directly to the URL you enter; this static site does not proxy or store them. The provider must allow cross-origin requests (CORS) from the page's origin. **Verify and save** calls `GET /models`; if a provider does not implement it, use **Save anyway**. The default remains the official DeepSeek API (`https://api.deepseek.com`) with the `deepseek-flash` model. An Anthropic-native `/v1/messages` endpoint using `x-api-key` is not directly supported.

## Development

| Command       | Description                  |
| ------------- | ---------------------------- |
| `pnpm dev`    | Start the development server |
| `pnpm build`  | Build into `dist/`           |
| `pnpm type`   | Run TypeScript type checks   |
| `pnpm lint`   | Lint with oxlint             |
| `pnpm format` | Format with oxfmt            |

[rspack.config.ts](rspack.config.ts) uses `https://api.deepseek.com` as the build-time default. Use `createConfig({ apiOrigin, devServer })` to customize that default and the development server proxy; visitors can override the API URL, format, and model at runtime in Settings.

Chat uses `deepseek-flash` by default through Anthropic-compatible Messages / Files APIs. Speech features use ASR / TTS endpoints. Requests include extensions for search, link reading, titles, and `latest_reminder`, so the configured service must support the corresponding capabilities. Supported attachment formats are determined by server-side validation.

```text
src/
  app/                 Application layout, themes, and global styles
  components/          Chat, settings, Markdown, and other UI components
  i18n/                English and Chinese translations
  services/
    api/               API requests, SSE, and protocol types
    chat/              Conversations, message branches, storage, and history import/export
    markdown/          Markdown parsing, syntax highlighting, and diagrams
    speech/            Audio recording and read-aloud playback
  utils/               Shared utilities
```

## License

[MIT](LICENSE). The build copies the license to `dist/LICENSE`; include it when distributing the app. Third-party dependencies are subject to their own licenses.
