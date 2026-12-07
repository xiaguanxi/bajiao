<p align="center">
  <img src="docs/images/banner.png" alt="芭蕉 Bajiao · 把故事，读给你听。" width="100%" />
</p>

<h1 align="center">芭蕉 · Bajiao</h1>

<p align="center">
  <strong>LLM + TTS 驱动的 Android AI 有声书制作与听书应用</strong><br />
  在 Android 上导入小说，识别旁白与对白，为角色选择音色，制作并收听自己的有声书。
</p>

<p align="center">
  <a href="https://github.com/xiaguanxi/bajiao/actions/workflows/ci.yml"><img src="https://github.com/xiaguanxi/bajiao/actions/workflows/ci.yml/badge.svg" alt="CI 状态" /></a>
  <img src="https://img.shields.io/badge/Android-8.0%2B-315C49?style=flat-square&amp;logo=android&amp;logoColor=white" alt="Android 8.0 及以上" />
  <img src="https://img.shields.io/badge/LLM-10%E5%AE%B6%E9%A2%84%E8%AE%BE%20%2B%20%E5%A4%9A%E8%87%AA%E5%AE%9A%E4%B9%89-4F6D5A?style=flat-square" alt="内置 10 家常用 LLM 提供商及多套自定义服务" />
  <img src="https://img.shields.io/badge/TTS-MiMo%20%2F%20MiniMax-936F42?style=flat-square" alt="支持 MiMo 与 MiniMax 语音合成" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-PolyForm%20Noncommercial%201.0.0-516C72?style=flat-square" alt="非商业开源协议" /></a>
</p>

<p align="center">
  <a href="#界面预览">界面预览</a> ·
  <a href="#功能亮点">功能亮点</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#本地构建">本地构建</a> ·
  <a href="docs/CHANGELOG.md">更新记录</a> ·
  <a href="https://github.com/xiaguanxi/bajiao/issues">反馈问题</a>
</p>

芭蕉（Bajiao）用大语言模型（LLM）识别小说中的旁白、对白与角色，再通过可插拔的文本转语音引擎（内置 **MiMo** 与 **MiniMax T2A v2**）制作多角色有声书。支持 TXT / EPUB 导入、角色配音、声音克隆与音色设计；你可以逐句校对、试听和调整，再接着听下去。

Bajiao is an Android AI audiobook creator and player. It uses large language models (with 10 built-in provider presets plus multi-custom gateways) for character & dialogue annotation, and pluggable multi-speaker TTS engines (MiMo / MiniMax) for narration.

**需要自行配置语言模型和语音引擎的 API Key。** 内置 10 家常用 LLM 提供商，选好厂商直接填 API Key 即可使用；所有密钥按提供商独立加密保存在本机 AndroidKeyStore 中，切换厂商不丢密钥。

默认使用导演模式，为对白生成场景与演绎指导；也可在设置中切换到更省用量的快速模式。

## 界面预览

<p align="center">
  <img src="docs/images/screenshots/library.png" alt="芭蕉书架：纸墨封面、管理导入的小说并继续上次收听" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/player.png" alt="芭蕉听书页：贴底播放器、逐句滑动高亮、后续章节状态与倍速定时" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/player-dark.png" alt="芭蕉夜读主题：深色听书页与柔和暖墨绿配色" width="30%" />
</p>

<p align="center"><sub>从书架出发，日间「纸墨」与深色「夜读」自由切换，把故事听下去。</sub></p>

<details>
<summary><strong>更多界面：标注校对、接下来队列、夜读书架、角色与音色、音色库、制作队列</strong></summary>
<br />
<p align="center">
  <img src="docs/images/screenshots/annotation.png" alt="芭蕉标注页：纸墨剧本卡片，逐句查看旁白、角色与演绎指导" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/queue-sheet.png" alt="接下来面板：在听书页直接查看与调度后续章节制作" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/library-dark.png" alt="夜读书架：深色主题下的书架与继续收听卡片" width="30%" />
</p>
<p align="center">
  <img src="docs/images/screenshots/roles.png" alt="角色与音色：本章与全书角色分组、快速搜索与展开配音" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/voices.png" alt="个人音色库：管理导入或设计的音色，筛选、批量编辑与试听" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/queue.png" alt="制作队列：查看章节制作进度，调整优先级与暂停任务" width="30%" />
</p>
</details>

<p align="center"><sub>截图取自当前应用界面，使用原创演示书籍与演示制作状态。</sub></p>

## 功能亮点

| 你想做的事 | 芭蕉提供的能力 |
| --- | --- |
| **把小说放进书架** | 导入 TXT / EPUB，自动识别章节目录，支持 UTF-8、GB18030、UTF-16 编码与批量选章。 |
| **开箱即用接入多款 LLM** | 内置 DeepSeek、通义千问（百炼）、智谱 GLM、Kimi、MiniMax、MiMo、OpenAI、Anthropic、Google Gemini、OpenRouter 共 10 家预设，选厂商填 API Key 即用；同时支持保存**多套自定义中转站/私有网关**，按厂商独立加密保存密钥与模型列表。 |
| **多语音引擎与个人音色库** | 内置 **MiMo** 与 **MiniMax（T2A v2）** 语音引擎，独立保存密钥与默认音色；支持引擎预设、WAV / MP3 参考音频克隆（MiniMax 自动云端上传与缓存）以及文本描述设计新音色。 |
| **精细掌控角色与演绎** | 纸墨剧本卡片式标注页，逐句修正说话人、情绪与朗读提示词并单独重做；角色页支持「本章角色 / 全书角色」切换、别名搜索、龙套筛选与快速试听。 |
| **灵活调度制作与空间** | 批量制作一屏确认配置并入队；队列支持拖动排序、暂停/断点续做与自动重试；内置存储占用可视化与一键清理已听完/冗余/孤儿音频。 |
| **沉浸流畅的听书体验** | 原文、标注、听书三态切换；贴底播放器与「接下来」面板随时调度后续章节，支持边做边听、平滑滑动句级高亮、±15 秒快进退、断点续播、倍速、睡眠定时、后台播放与 WAV 导出。 |
| **日间「纸墨」与深色「夜读」** | 内置思源宋体排版与「跟随系统 / 浅色 / 夜读」外观切换，同步系统状态栏、启动窗口与顶部轻量胶囊提示。 |

## 从文字到声音

1. **导入小说**：把 TXT 或 EPUB 加入书架，检查章节划分。
2. **识别与校对**：让语言模型标注旁白、对白和角色，需要时在剧本卡片页手动修正。
3. **选择角色声音**：使用当前引擎内置预设，或导入、设计个人音色；可先试听确认再采用。
4. **制作并收听**：按章制作或边做边听，内容就绪后畅快收听，也可以随时导出 WAV。

## 快速开始

### 1. 准备应用

需要 **Android 8.0 / API 26 或更高版本**。从 [GitHub Releases](https://github.com/xiaguanxi/bajiao/releases) 下载正式版 APK（或从 [GitHub Actions](https://github.com/xiaguanxi/bajiao/actions/workflows/ci.yml) 下载最新 CI Debug 构建），按系统提示安装；也可以按[本地构建](#本地构建)自行生成。

安装后可在「设置 → 关于」手动检查更新，或开启启动时自动检查。

### 2. 配置服务

在应用的「设置」中分别配置：

| 配置项 | 用途 | 配置方式 |
| --- | --- | --- |
| **语言模型** | 理解原文、识别角色、匹配音色与生成演绎指导 | 顶部快捷栏直接选择 10 家常用内置提供商之一，填入 **API Key** 即可使用（官方地址、协议与推荐模型已预填；国内/海外节点、代理地址与自定义 Headers 在「高级设置」中可调）。也可点击「全部 → 新增自定义服务」保存多套 OpenAI Chat / OpenAI Responses / Anthropic Messages 兼容网关。 |
| **语音引擎** | 语音合成、音色设计与参考音频克隆 | 选择 **MiMo** 或 **MiniMax**，填入对应 API Key 即可（MiniMax 支持切换国内/海外接口与 `speech-2.8-hd` 等模型）。按引擎独立加密存储，互不覆盖。 |

先点击**测试连接 / 测试合成**验证，再点击**保存设置**（测试会产生少量服务用量，保存后才会用于正式制作）。

### 3. 做好第一章

回到「书架」导入一本小说，选择一章开始制作（或直接点击听书进入「边做边听」）。根据提示确认角色和音色；内容就绪后即可连续收听。

制作模式、音色分配、网络并发与失败重试等选项均可在「设置」中调整，各页面右上角的问号提供离线帮助。

## 本地构建

准备 **JDK 17**、**Android SDK Platform 35**、**Build Tools 35.0.0** 与 **Node.js 20+**，配置 `JAVA_HOME` 与 `ANDROID_HOME`。

```bash
git clone https://github.com/xiaguanxi/bajiao.git
cd bajiao
npm run test:unit
```

Windows / PowerShell：

```powershell
.\gradlew.bat :app:assembleDebug
```

macOS / Linux：

```bash
sh ./gradlew :app:assembleDebug
```

APK 输出到 `app/build/outputs/apk/debug/app-debug.apk`。构建产物不包含任何 API Key，安装后在应用中配置。

完整构建、测试套件、CI/发版流程与架构说明见[开发指南](docs/DEVELOPMENT.md)。

## 常见问题

<details>
<summary><strong>制作有声书需要联网吗？</strong></summary>

需要。文字分析与语音合成会调用你配置的在线服务。书库、角色资料和已生成音频保存在设备本地，章节音频可以导出为 WAV。

</details>

<details>
<summary><strong>使用过程中会产生哪些费用？</strong></summary>

语言模型和语音服务按各自服务商账户与计费规则产生用量。连接测试、测试合成、音色设计、克隆和单句重做也会产生对应服务用量。

</details>

<details>
<summary><strong>切换语言模型或语音引擎会丢失原来的密钥吗？</strong></summary>

不会。每个内置提供商与每套自定义服务的 API Key、自定义 Headers 及模型列表均按提供商独立加密保存在本机 AndroidKeyStore 中，切回旧提供商无需重新填写。

</details>

<details>
<summary><strong>AI 认错说话人，或某一句读得不合适怎么办？</strong></summary>

在标注页修改对应句子的说话人、情绪或朗读提示词，再单独重做这一句。替换音频失败时，会保留已有可播放的音频。

</details>

<details>
<summary><strong>为什么源码里还保留旧项目名称？</strong></summary>

显示名称统一为「芭蕉」，英文标识为 `Bajiao` / `bajiao`。安装 ID（`com.vocast.app`）、原生组件包名与旧密钥别名（`vocast-config`）继续保留，以支持覆盖升级及已有数据读取。具体说明见[工程命名与兼容](docs/DEVELOPMENT.md#工程命名与兼容)。

</details>

## 文档与参与

- [开发指南](docs/DEVELOPMENT.md)：构建、测试、可插拔提供商扩展、CI/发版与工程结构。
- [设置与配置说明](docs/settings-redesign.md)：配置项、独立凭据存储、保存机制与升级迁移。
- [更新记录](docs/CHANGELOG.md)：版本变化与历史验收记录。
- [反馈问题](https://github.com/xiaguanxi/bajiao/issues)：请使用模板并附应用版本、Android 版本与复现步骤。

欢迎通过 Issue 交流使用体验、报告问题和提出功能建议，也欢迎提交文档修正与代码改进。

## 开源协议

本项目基于 [PolyForm Noncommercial License 1.0.0](LICENSE) 发布：允许个人学习、研究与非商业用途的使用、修改与分发；**禁止任何形式的商业用途**（如需商业授权，请联系作者另行获取许可）。

> Required Notice: Copyright (c) 2026 Bajiao Contributors (https://github.com/xiaguanxi/bajiao)
