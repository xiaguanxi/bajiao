<p align="center">
  <img src="docs/images/banner.png" alt="芭蕉 Bajiao · 把故事，读给你听。" width="100%" />
</p>

<h1 align="center">芭蕉 · Bajiao</h1>

<p align="center">
  <strong>LLM + TTS 驱动的 Android AI 有声书制作与听书应用</strong><br />
  在 Android 上导入小说，识别旁白与对白，为角色选择音色，制作并收听自己的有声书。
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Android-8.0%2B-315C49?style=flat-square&amp;logo=android&amp;logoColor=white" alt="Android 8.0 及以上" />
  <img src="https://img.shields.io/badge/导入-TXT%20%2F%20EPUB-65735B?style=flat-square" alt="支持 TXT 和 EPUB 导入" />
  <img src="https://img.shields.io/badge/语音-MiMo%20TTS-936F42?style=flat-square" alt="MiMo 语音合成" />
  <img src="https://img.shields.io/badge/状态-开发预览-516C72?style=flat-square" alt="开发预览版本" />
</p>

<p align="center">
  <a href="#界面预览">界面预览</a> ·
  <a href="#功能亮点">功能亮点</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#本地构建">本地构建</a> ·
  <a href="docs/CHANGELOG.md">更新记录</a> ·
  <a href="https://github.com/xiaguanxi/bajiao/issues">反馈问题</a>
</p>

芭蕉（Bajiao）用大语言模型（LLM）识别小说中的旁白、对白与角色，再通过 MiMo 文本转语音（TTS / text-to-speech）制作多角色有声书。支持 TXT / EPUB 导入、角色配音、声音克隆与音色设计；你可以逐句校对、试听和调整，再接着听下去。

Bajiao is an Android AI audiobook creator and player. It uses large language models (LLM) for character recognition and MiMo text-to-speech (TTS) for multi-speaker narration.

**需要自行配置语言模型和 MiMo API Key。** 文字分析与语音合成由你选择的在线服务完成，按服务商规则计费。

默认使用导演模式，为对白生成场景与演绎指导；也可在设置中切换到更省用量的快速模式。

## 界面预览

<p align="center">
  <img src="docs/images/screenshots/library.png" alt="芭蕉书架：纸墨封面、管理导入的小说并继续上次收听" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/player.png" alt="芭蕉听书页：贴底播放器、逐句字幕、后续章节状态与倍速定时" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/player-dark.png" alt="芭蕉夜读主题：深色听书页与柔和暖墨绿配色" width="30%" />
</p>

<p align="center"><sub>从书架出发，日间浅色与夜读深色自由切换，把故事听下去。</sub></p>

<details>
<summary><strong>更多界面：标注校对、接下来队列、夜读书架、角色与音色、音色库、制作队列</strong></summary>
<br />
<p align="center">
  <img src="docs/images/screenshots/annotation.png" alt="芭蕉标注页：逐句查看旁白、角色与朗读内容" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/queue-sheet.png" alt="接下来面板：在听书页直接查看与调度后续章节制作" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/library-dark.png" alt="夜读书架：深色主题下的书架与继续收听卡片" width="30%" />
</p>
<p align="center">
  <img src="docs/images/screenshots/roles.png" alt="角色与音色：查看角色背景并为角色绑定声音" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/voices.png" alt="个人音色库：管理导入或设计的音色，筛选与试听" width="30%" />
  &nbsp;
  <img src="docs/images/screenshots/queue.png" alt="制作队列：查看章节制作进度，调整优先级与暂停任务" width="30%" />
</p>
</details>

<p align="center"><sub>截图取自当前应用界面，使用原创演示书籍与演示制作状态。</sub></p>

## 功能亮点

| 你想做的事 | 芭蕉提供的能力 |
| --- | --- |
| **把小说放进书架** | 导入 TXT / EPUB，识别章节目录，支持 UTF-8、GB18030 文本与批量选章。 |
| **让角色拥有自己的声音** | 区分旁白与对白，识别角色和别名；绑定角色音色，在全书中沿用。 |
| **建立自己的音色库** | 使用 MiMo 预设、导入 WAV / MP3 参考音频，或描述你想要的声音来设计音色。支持筛选与试听。 |
| **决定故事怎么演绎** | 选择快速或导演模式，逐句修正说话人、情绪与朗读提示词；需要时单独重做一句。 |
| **安排章节制作** | 查看进度，暂停、继续与重试，拖动调整优先级；恢复时复用已经完成的片段。 |
| **随时接着听** | 原文、标注、听书三种模式；贴底播放器与「接下来」面板随时查看和调度后续章节，支持边做边听、逐句字幕、断点续播、倍速、睡眠定时、后台播放与 WAV 导出。 |
| **日间浅色与夜读模式** | 内置思源宋体排版与「跟随系统 / 浅色 / 夜读」外观切换，同步系统状态栏与启动窗口，夜间阅读与收听更柔和。 |

## 从文字到声音

1. **导入小说**：把 TXT 或 EPUB 加入书架，检查章节划分。
2. **识别与校对**：让语言模型标注旁白、对白和角色，需要时手动修正。
3. **选择角色声音**：使用已有音色，或导入、设计新音色；可先试听确认再采用。
4. **制作并收听**：按章制作，在已有内容就绪后开始听书，也可以导出 WAV。

## 快速开始

### 1. 准备应用

需要 **Android 8.0 / API 26 或更高版本**。从 [GitHub Releases](https://github.com/xiaguanxi/bajiao/releases) 下载 APK，按系统提示安装；也可以按[本地构建](#本地构建)自行生成。

安装后可在「设置 → 关于」手动检查更新，或开启启动时自动检查。发现新版本后，点击下载并按系统提示安装。

### 2. 配置服务

在应用的「设置」中分别设置：

| 配置项 | 用途 | 需要填写 |
| --- | --- | --- |
| **语言模型** | 理解原文、识别角色、匹配音色与生成演绎指导 | 提供商、API 格式、接口地址、API Key 与自定义 Headers；支持 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages，模型可手动添加或自动获取。 |
| **语音引擎** | 语音合成、音色设计与参考音频克隆 | MiMo API Key。 |

先测试连接或合成，再点击**保存设置**。测试会产生服务用量，测试成功后仍需保存。

### 3. 做好第一章

回到「书架」导入一本小说，选择一章开始制作。根据提示确认角色和音色；内容就绪后，进入听书页收听。

制作模式、音色分配、失败重试等选项，可以在「设置」中调整；各设置页右上角的问号提供对应帮助。

## 本地构建

准备 **JDK 17**、**Android SDK Platform 35** 和 **Build Tools 35.0.0**，配置 `JAVA_HOME` 与 `ANDROID_HOME`。

```bash
git clone https://github.com/xiaguanxi/bajiao.git
cd bajiao
```

Windows / PowerShell：

```powershell
.\gradlew.bat assembleDebug
```

macOS / Linux：

```bash
sh ./gradlew assembleDebug
```

APK 输出到 `app/build/outputs/apk/debug/app-debug.apk`。构建产物不包含 API Key，安装后在应用中配置。

完整构建、测试、目录结构与截图生成方法见[开发指南](docs/DEVELOPMENT.md)。

## 常见问题

<details>
<summary><strong>制作有声书需要联网吗？</strong></summary>

需要。文字分析与语音合成会调用配置的在线服务。书库、角色资料和已生成音频保存在设备上，章节音频可以导出为 WAV。

</details>

<details>
<summary><strong>使用过程中会产生哪些费用？</strong></summary>

语言模型和语音服务按各自的账户与计费规则产生用量。连接测试、测试合成、音色设计、克隆和重做也可能产生对应服务用量。

</details>

<details>
<summary><strong>AI 认错说话人，或某一句读得不合适怎么办？</strong></summary>

在标注页修改对应句子的说话人、情绪或朗读提示词，再单独重做这一句。替换音频失败时，会保留已有可播放的音频。

</details>

<details>
<summary><strong>为什么源码里还保留旧项目名称？</strong></summary>

显示名称统一为「芭蕉」，英文标识为 `Bajiao` / `bajiao`。安装 ID、原生组件包名与旧密钥别名继续保留，以支持覆盖升级及已有数据读取。具体说明见[工程命名与兼容](docs/DEVELOPMENT.md#工程命名与兼容)。

</details>

## 文档与参与

- [开发指南](docs/DEVELOPMENT.md)：构建、测试、工程结构与界面素材生成。
- [设置与配置说明](docs/settings-redesign.md)：配置项、保存方式与升级迁移。
- [更新记录](docs/CHANGELOG.md)：版本变化与历史验证记录。
- [反馈问题](https://github.com/xiaguanxi/bajiao/issues)：请附应用版本、Android 版本与复现步骤。

欢迎通过 Issue 交流使用体验、报告问题和提出功能建议，也欢迎提交文档修正与代码改进。

## 开源协议

本项目基于 [PolyForm Noncommercial License 1.0.0](LICENSE) 发布：允许个人学习、研究与非商业用途的使用、修改与分发；**禁止任何形式的商业用途**（如需商业授权，请联系作者另行获取许可）。

> Required Notice: Copyright (c) 2026 Bajiao Contributors (https://github.com/xiaguanxi/bajiao)
