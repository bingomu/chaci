# 插词 0.18.2

**简体中文** · [English release notes](README.en.md)

[下载手动安装 ZIP](https://github.com/bingomu/chaci/releases/download/v0.18.2-github/chaci-v0.18.2-manual.zip) · [校验和](https://github.com/bingomu/chaci/releases/download/v0.18.2-github/SHA256SUMS) · [图文安装与使用说明](../../README.md)

在豆包的新对话里输入 `/摘录要点`，插词就会列出自带的「摘录三个要点」。

![豆包的中文输入框旁显示「摘录三个要点」候选](../../docs/assets/demo.zh-menu.png)

点选词条后，草稿变成「从给定文字摘出三个要点，每点保留一个支撑细节。」你可以接着粘贴原文。

![点选后，同一豆包输入框中出现完整的中文指令](../../docs/assets/demo.zh-draft.png)

## 本版功能

- **基础插词**。新装有 7 条通用示例。刷新已启用的对话网页，输入 `/摘录要点` 并按 Enter 即可试用。查找和回填无需模型或 Key。
- **各平台获取 Key**。AI 配置新增本机目录，收录火山方舟、DeepSeek、OpenAI、Anthropic、Google Gemini、OpenRouter 和硅基流动中国站。访问官网后回到扩展即可填写对应配置。OpenRouter 有余额入口，硅基流动通过自定义接口连接。
- **DeepSeek 自助开通**。选择官方 DeepSeek 方案后，可在 Key 输入框旁进入创建 Key 或充值页面。401、402、429 分别提示检查密钥、核对余额、稍后重试。
- **模型兼容性**。首次选择 DeepSeek 时预填 `deepseek-flash`。已保存且服务商仍提供的模型可继续使用。思考强度按官方 Chat Completions 格式传入。[模型说明](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/) · [思考模式](https://api-docs.deepseek.com/zh-cn/guides/thinking_mode/)
- **交付内容**。手动包解压后选择 `chaci` 文件夹。源码包含图标绘制脚本、固定版本的构建依赖和离线配置测试。扩展权限与上一版一致。源码和手动包按 [MIT 许可证](https://github.com/bingomu/chaci/blob/v0.18.2-github/LICENSE) 分发，包内附有完整项目许可及 esbuild 原始许可声明。
- **验证范围**。用本版安装包在豆包和 ChatGPT 的访客对话框点选词条，核对回填草稿，全程未发送消息。首发测试也覆盖了七家平台的密钥入口及两个账户余额入口，以合成 Key 和模拟响应核验保存及错误提示。部分控制台跳转登录页。OpenAI 的密钥地址与官方文档一致，首发时匿名访问返回 HTTP 403。真实账号登录、模型生成效果、充值和各站点的登录后界面尚未验证。

另在空白配置中从 0.18.1 精简版原目录更新并点击重新加载，扩展 ID 与自建词条均保留。

已安装的用户请先导出备份，在原安装文件夹内更新后重新加载扩展并刷新网页。
