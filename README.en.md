# Chaci (插词)

[简体中文](README.md) · **English**

Save the instructions you keep typing into ChatGPT or DeepSeek. In a chat, type `/` to find a saved snippet and press **Enter** to insert it into your draft. You can edit the text and send it when you're ready. Finding and inserting snippets is free and runs locally in Chrome, without an account or API key.

**[Download Chaci 0.18.2 for desktop Chrome (ZIP)](https://github.com/bingomu/chaci/releases/download/v0.18.2-github/chaci-v0.18.2-manual.zip)** · [Installation](#install-in-chrome) · [Release notes](https://github.com/bingomu/chaci/releases/tag/v0.18.2-github)

## Try a snippet in ChatGPT

If you often ask for a three-point summary, [save the instruction under the shortcut `brief`](#create-the-english-example). In a new ChatGPT conversation, type `/brief`. Chaci shows your **Three key points** snippet beside the message box. The snippet is in English and Chaci’s menu controls are in Chinese.

![In ChatGPT’s English interface, typing /brief opens Chaci’s menu with the Three key points snippet.](docs/assets/demo.en-menu.png)

Click the snippet or press **Enter**. The shortcut expands to “Summarize the text in three key points, with one supporting detail for each.” Paste your source text below it and send the message when you're ready.

![The same ChatGPT message box now contains the full English instruction, ready to edit.](docs/assets/demo.en-draft.png)

## Install in Chrome

1. Download the ZIP above and extract it. Move the `chaci` folder to a location you plan to keep. It should contain `manifest.json`.
2. Open `chrome://extensions` in desktop Chrome. Turn on **Developer mode**, click **Load unpacked**, and choose the folder containing `manifest.json`. The extension appears as **插词**.
3. Open or refresh ChatGPT or DeepSeek, click the message box, and type `/`. A fresh install includes seven Chinese snippets. Try `/摘录要点` to find the built-in three-point summary. If the menu doesn't appear, open Chaci from the Chrome toolbar, check that the current site is enabled, and refresh the page.

## Create the English example

The extension's controls are in Chinese. The English shortcut in the screenshots is a custom snippet you can create yourself.

1. Open **插词** from the Chrome toolbar and choose **管理词条与设置** (Manage snippets and settings). In **词库** (Library), click **新建词条** (New snippet).
2. In **命令（无需 /）** (Command), enter `brief`. In **显示标题** (Display title), give it a name, such as `Three key points`.
3. In **插入正文** (Text to insert), enter `Summarize the text in three key points, with one supporting detail for each.` Click **保存** (Save). Return to the chat and try `/brief`.

## Connect an AI service for rewriting or translation

Open **管理词条与设置 → AI 配置 → 获取 API Key** (Manage snippets and settings → AI settings → Get an API key). The directory links to Volcengine Ark (Doubao), DeepSeek, OpenAI, Anthropic Claude, Google Gemini, OpenRouter and SiliconFlow China. Each link opens the provider's own site in a new tab. Return to Chaci to paste the key into the corresponding field.

- **DeepSeek** has links to create a key and add credit. Select DeepSeek under **模型服务** (Model service), paste your key, and click **保存并激活** (Save and activate). Activation sends a sample request and may incur a charge. A 401 means you should check the key, a 402 means you should check your balance, and a 429 means you should try again later.
- **OpenRouter** routes requests to model providers. The directory includes a link to your OpenRouter balance. **SiliconFlow China** uses **自定义兼容接口** (Custom compatible endpoint). Check the destination, key, model and any extra headers before activating an existing custom configuration. Chrome asks for permission to access a new custom service.
- **Data and costs**. Your chosen service bills your account. Chaci stores the API key in the current browser profile without separate encryption. Remote rewriting and translation send the text being processed to the service. Input suggestions are off by default. If you enable them, draft text and relevant snippets may also be sent. [Privacy details (Chinese)](public/privacy.html)

## Back up, update or uninstall

- **Back up**. Open **触发与数据 → 导出 JSON 备份** (Triggers and data → Export JSON backup). The backup contains snippets, site settings and preferences. Keys, remote service settings and usage counts are stored separately. Configure your provider again when moving to another browser profile.
- **Update**. After backing up, extract the new ZIP and copy the contents of its `chaci` folder over the files in your existing installation folder. Keep the same folder name and location. Click **Reload** on the 插词 card at `chrome://extensions`, then refresh your chat tabs. If you edited built-in snippets in an early preview, save those as new custom snippets first. Updating or importing may discard entries based on retired defaults.
- **Import or uninstall**. Importing a backup replaces your current library, site settings and backed-up preferences. To undo the last replacement, choose **恢复上次替换前数据** (Restore data from before the last replacement) under **触发与数据**. Removing the extension from Chrome clears its local data, so export anything you want to keep first.

## Build from source

Install Node.js 24, npm and the Info-ZIP `zip` command, then run these commands in the repository root. On Windows, you can build in WSL.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
```

The ZIP and its SHA-256 checksum are written to `build/`. To verify a downloaded release, put its ZIP and [published checksum file](https://github.com/bingomu/chaci/releases/download/v0.18.2-github/SHA256SUMS) in the same folder. Run `shasum -a 256 -c SHA256SUMS` on macOS or `sha256sum -c SHA256SUMS` on Linux.

## Feedback and license

If something goes wrong, include your Chrome version, the site and the step where you got stuck. Remove any API keys and personal snippets before posting. [Report an issue](https://github.com/bingomu/chaci/issues)

Chaci is available under the [MIT License](LICENSE). The manual installation package includes the license and the [original esbuild notice](third-party/esbuild-LICENSE.md).

© 2026  Made by Genzo · [X](https://x.com/robinham) · [GitHub](https://github.com/bingomu)
