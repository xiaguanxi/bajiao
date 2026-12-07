# 设置与配置清单（v0.8.38+）

[返回项目首页](../README.md) · [开发指南](DEVELOPMENT.md) · [更新记录](CHANGELOG.md)

底部「设置」提供分类入口与当前生效配置摘要。十个设置页各自维护隔离草稿，统一显式保存；「帮助」与各页右上角问号共用 `settings-help.js` 中的离线 Markdown；「管理音频」提供存储占比可视化与一键清理操作。

## 配置清单

下表为新安装默认值；升级时保留已有有效配置。

| 分组／页面 | 配置、范围与默认值 |
| --- | --- |
| 模型服务／语言模型 | 顶部横向快捷切换条 + 分组选择器（国内常用 / 国际与聚合 / 自定义服务）。内置 10 家预设（DeepSeek、通义千问/百炼、智谱 GLM、Kimi、MiniMax、MiMo、OpenAI、Anthropic、Google Gemini、OpenRouter），选厂商填 API Key 即用；模型以紧凑胶囊展示并支持手动输入与自动获取；接口地址（含多区域节点快捷切换）、API 格式（OpenAI Chat Completions / OpenAI Responses / Anthropic Messages）与自定义 Headers 收拢在「高级设置」折叠区。支持保存**多套自定义服务**（`other` + `custom_*`）自由切换与删除。 |
| 模型服务／语音引擎 | 内置 **MiMo** 与 **MiniMax（T2A v2）**，按引擎独立加密保存 API Key、自定义 Headers 与配置档案（`ttsProfiles`）。MiniMax 支持切换国内/海外地址与语音模型（默认 `speech-2.8-hd`）；提供图文获取 Key 指引与草稿试听合成。 |
| 制作／制作模式与识别 | 快速／导演，默认导演；不确定说话人使用旁白／人工确认，默认旁白；高级区：置信度 0–1，默认 0.5；角色别名自动合并／人工确认，默认自动。 |
| 制作／音色分配 | 匹配与设计音色自动采用／先确认，默认自动；自动匹配当前引擎预设默认关闭；新书默认旁白／男主／女主按语音引擎独立记录（`defaultVoicesByProvider`），可选当前引擎预设或个人音色，主角可选按通用规则匹配。 |
| 制作／网络与并发 | 仅 Wi-Fi 默认关闭；同时制作 1–3 章，默认 1；全局语音并发 1–4，默认 2。高级区：连接超时 5–120 秒，默认 30；响应超时 30–600 秒，默认 240；仅接受整数。 |
| 制作／失败与重试 | LLM、TTS 各自设置追加重试次数（非负整数，默认 3，0 表示不自动重试）；TTS 句子审核不通过可选直接跳过或用户确认（默认用户确认）。 |
| 阅读与播放／播放设置 | 倍速 0.5–3，默认 1；自动预制作默认开启；提前 1–3 章，默认 2；关闭开关保留章数。 |
| 阅读与播放／阅读显示 | 外观主题（跟随系统 / 浅色 / 夜读，默认跟随系统，同步系统栏与启动窗）；字号 16 / 18 / 20 / 22 / 24 px，默认 16；行距 1.6 / 1.9 / 2.2，默认 1.6；附实时阅读预览。 |
| 导入与存储／新书导入 | 默认自动识别，可选内置切章规则或自定义模板（`*` 代表章号）。 |
| 导入与存储／音频存储 | 完播自动释放默认关闭；保留最近 0–3 章，默认 2；开启或扩大自动释放范围时二次确认；可进入「管理音频」查看占比与手动清理。 |

## 保存、测试与隔离机制

- **草稿隔离与就地反馈**：未修改时保存按钮禁用，改回原值自动恢复干净态；语言模型页将「测试连接」与「保存设置」并排停靠在底栏，保存成功后按钮原地短暂显示 `✓ 已保存`，顶部居中弹出轻量胶囊提示（1.8 秒自动淡出，绝不遮挡操作栏）。
- **按提供商独立加密存储**：
  - LLM 与 TTS 分别在 `SecretStore` 加密 Vault 中以 `llmProviders[id]` 和 `ttsProviders[id]` 按厂商隔离保存 `key`、`headers` 与 `base`，公开配置中以 `llmProfiles` / `ttsProfiles` 保存各厂商模型与地址，切换厂商不会丢失其他厂商密钥或模型列表。
  - 同一提供商修改接口地址时，仍强制要求填写对应密钥或显式清除旧密钥并改用新 Headers，防止旧密钥被误发往新域名。
  - 删除自定义 LLM 服务时，通过 `deleteProviders` 与设置保存原子提交，同步清理 Vault 中的孤儿密钥。
- **凭据安全与脱敏**：API Key 与自定义 Headers 仅存于草稿凭据和 AndroidKeyStore AES-GCM 加密存储，不进入书库快照；`ModelSettings.redact()` 遍历脱敏所有 `llmProviders` 与 `ttsProviders` 的密钥及 Header 值。
- **测试不落盘**：草稿测试（连接测试 / 合成试听 / 自动获取模型）仅使用临时凭据与当前表单配置，不写入磁盘；修改表单后旧测试结果立即失效。

## 实现与兼容迁移

- **`settingsVersion = 5`**：
  - `llm-providers.js` 承担协议适配（`openai` / `responses` / `anthropic`）与 10 家内置厂商声明式注册表及 `quirks` 覆写（如 `deepseek-reasoner` / `o3` 省略 `temperature`、MiMo 使用 `max_completion_tokens` 与 `json_object`）。
  - 老用户从单套 LLM 配置升级时，自动保留原有 `llmProvider: 'other'`、`llmBase`、`llmModel`、顶层 `llmKey` 与 `llmHeaders`（`ModelSettings.llmEntry()` 兼容回退读取并在保存时平滑迁移至 `llmProviders`）。
  - `ModelSettings.java` 解除硬编码 LLM 提供商白名单，改用格式校验 `[a-z0-9][a-z0-9_-]{0,31}`，同时严格维持协议白名单与 HTTPS 无凭据 URL 校验。
  - `saveModelConfiguration` 与章节保存队列串行，原生层用加密事务日志（`_modelSave`）保障失败回滚与崩溃恢复。

## 常用验证命令

```bash
# 运行全部 27 套 Node 单元测试（含 llm-providers / settings-model / tts-adapters）
npm run test:unit

# 运行设置与多提供商 Playwright UI 回归
node tests/llm-provider-presets-ui.cjs
node tests/model-connection-ui.cjs
node tests/settings-redesign-ui.cjs
node tests/settings-scroll-ui.cjs
```
