# 插词

**简体中文** · [English](README.en.md)

把反复用的写作要求存成词条。下次在 ChatGPT、DeepSeek 等已启用的网站写消息时，输入 `/` 找到那句话，按 Enter 填入草稿，改好再发送。查找和插入都在本机完成，无需账号或 API Key。

**[下载桌面 Chrome 安装包（0.18.2 ZIP）](https://github.com/bingomu/chaci/releases/download/v0.18.2-github/chaci-v0.18.2-manual.zip)** · [安装步骤](#安装到-chrome) · [版本说明](https://github.com/bingomu/chaci/releases/tag/v0.18.2-github)

## 在豆包里试一次「摘录要点」

打开豆包的新对话，在消息框输入 `/摘录要点`。插词会列出自带的「摘录三个要点」，点一下就能把整句要求填进草稿。

![豆包消息框中输入了 /摘录要点，左侧弹出插词的「摘录三个要点」候选](docs/assets/demo.zh-menu.png)

选中后，输入框里的命令就变成了「从给定文字摘出三个要点，每点保留一个支撑细节。」接着粘贴你想整理的原文，确认后再发送。

![同一个豆包对话框中，斜杠命令已替换为完整的中文要求，草稿等待编辑](docs/assets/demo.zh-draft.png)

## 安装到 Chrome

1. 在电脑上下载上方的手动安装 ZIP。解压后，把里面的 `chaci` 文件夹放到准备长期保留的位置。打开该文件夹应该能看到 `manifest.json`。
2. 在桌面 Chrome 地址栏输入 `chrome://extensions`，打开右上角的「开发者模式」，点「加载已解压的扩展程序」，选择刚才含有 `manifest.json` 的文件夹。扩展列表会出现「插词」。
3. 打开或刷新豆包、ChatGPT 或 DeepSeek 的对话页，在**消息输入框**试一次上图的 `/摘录要点`。如果没有弹出候选，点工具栏里的插词图标，确认当前站点已启用，然后刷新网页。

## 把自己的常用句存进词库

从 Chrome 工具栏打开「插词 → 管理词条与设置」，就能看到随包的 7 条示例。点「新建词条」，把自己的写作要求存进去，下次写消息时就能用斜杠找回来。

![插词的词库管理界面，显示随包示例和新建词条入口](docs/assets/snippet-library.png)

## 想润色或翻译时，再选 AI 服务

在「管理词条与设置 → AI 配置」点 **获取 API Key**，选你有账号的平台。申请链接会在新标签页打开官网，返回插词时，对应平台的 Key 输入框已经准备好。远程调用的费用记在你选择的服务商账户上。

![插词的获取 API Key 目录，列出各家官方密钥入口，也能找到第三方平台 OpenRouter](docs/assets/key-directory.png)

<details>
<summary>查看七个平台的配置、请求去向和官方指引</summary>

| 想连接的服务 | 在插词选择 | 谁接收请求 |
| --- | --- | --- |
| 豆包 | 豆包 · 火山方舟 | 火山方舟，在同一项目里开通模型  [官方指引](https://docs.volcengine.com/docs/ark/api-key?lang=zh) |
| DeepSeek | DeepSeek | DeepSeek 开放平台  [官方指引](https://api-docs.deepseek.com/zh-cn/quick_start/error_codes/) |
| OpenAI | OpenAI | OpenAI API 项目  [官方指引](https://developers.openai.com/api/docs) |
| Claude | Anthropic Claude | Anthropic 的 Claude API 工作区  [官方指引](https://platform.claude.com/docs/en/get-api-key) |
| Gemini | Google Gemini | Google 的 Gemini API 项目  [官方指引](https://ai.google.dev/gemini-api/docs/api-key) |
| OpenRouter | OpenRouter | 第三方聚合平台，再路由给实际模型提供方。目录里也可以查余额或充值  [官方指引](https://learn.openrouter.ai/courses/first-request/create-an-api-key) |
| 硅基流动（中国站） | 自定义兼容接口 | 硅基流动。空配置会预填 `https://api.siliconflow.cn/v1`，已有配置请先核对地址、Key、模型及附加请求头  [官方指引](https://docs.siliconflow.cn/docs/usercases/use-siliconcloud-in-dify) |

首次使用自定义地址时，Chrome 会请你授权访问该服务。其他自定义接口由运营方提供基础地址并签发专用 Key。请在 Key 输入框旁核对实际请求去向。

</details>

### 以 DeepSeek 为例

1. 打开「管理词条与设置 → AI 配置 → 模型服务」，选 **DeepSeek**。使用预设的官方地址和默认模型即可。
2. 在 API Key 输入框旁点「获取 DeepSeek API Key」。登录官网，创建并复制 Key，回到插词粘贴，点「保存并激活」。这一步会发送一条示例请求，可能产生 API 费用；成功后设置页会显示当前已激活的模型。
3. 如遇 401，请重新复制完整 Key。如遇 402，再点「给 DeepSeek 账户充值」核对余额。开通和充值链接只打开官网，付款由你在官网操作。使用其他模型时，请使用对应提供方的账户。

首次选择 DeepSeek 时，预填模型为 `deepseek-flash`。Key 激活后保存在当前浏览器，扩展未单独加密。远程润色、翻译会把待处理的文本发给所选服务。输入推荐默认关闭。[数据与隐私](public/privacy.html) · [DeepSeek 首次调用](https://api-docs.deepseek.com/zh-cn/) · [官方错误码](https://api-docs.deepseek.com/zh-cn/quick_start/error_codes/)

## 更新、备份与卸载

- **手动更新**。先在「触发与数据 → 导出 JSON 备份」保存词条。解压新版，将新版 `chaci` 内的文件覆盖到原安装文件夹，保留该文件夹的位置和名称。在 `chrome://extensions` 的「插词」卡片点重新加载，然后刷新正在使用的网页。
- **旧词库**。早期试用版中已移除的内置词条及其编辑内容，可能在更新或导入时被过滤。要保留它们，先把这些正文另存为自建词条，保留旧备份；有重要资料的试用版可先在独立的 Chrome 配置中试新版。
- **换电脑或卸载**。JSON 备份包含词条、站点和偏好。导入会替换现有数据，可在「触发与数据」恢复上次替换前的数据。API Key、远程配置和使用次数独立保存，迁移后需重新配置服务。在 Chrome 管理页移除扩展会清除该安装的本地数据。

## 从源码复建

安装 Node.js 24、npm 和 Info-ZIP 的 `zip` 命令，在项目根目录运行以下命令。Windows 可在 WSL 中构建，安装扩展只需桌面 Chrome。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run build
```

`build/` 会生成手动包与 `SHA256SUMS`。将其摘要与[随发行包附带的校验和](https://github.com/bingomu/chaci/releases/download/v0.18.2-github/SHA256SUMS)比对即可。校验已下载的 ZIP 时，将 ZIP 与校验和放在同一文件夹，在该目录运行 `shasum -a 256 -c SHA256SUMS`（macOS）或 `sha256sum -c SHA256SUMS`（Linux）。

## 署名与许可

安装或使用中遇到问题，可以到[问题反馈](https://github.com/bingomu/chaci/issues)说明使用的 Chrome 版本和卡住的步骤。公开反馈时请隐去密钥与私人词条。

本项目采用 [MIT 许可证](LICENSE)，手动安装包内附有完整许可文本。构建工具 esbuild 使用 MIT 许可，原版权声明收录于[第三方许可](third-party/esbuild-LICENSE.md)。

© 2026  Made by Genzo · [X](https://x.com/robinham) · [GitHub](https://github.com/bingomu)
