# 开发指南

[返回项目首页](../README.md) · [更新记录](CHANGELOG.md) · [设置说明](settings-redesign.md)

## 开发环境

| 工具 | 版本或要求 |
| --- | --- |
| JDK | 17 |
| Android SDK Platform | 35 |
| Android SDK Build Tools | 35.0.0 |
| Gradle | 8.11.1（通过仓库自带 Wrapper 使用） |
| Android Gradle Plugin | 8.9.2 |
| Node.js | 20+（用于运行单元测试、Playwright UI 回归与素材脚本） |

将 `JAVA_HOME` 指向 JDK，`ANDROID_HOME` 指向 Android SDK。也可以在工程根目录的 `local.properties` 中填写本机 SDK 路径：

```properties
sdk.dir=C:/Android/Sdk
```

`local.properties`、本地工具链、构建产物和密钥文件已由 `.gitignore` 排除。仓库通过 `.gitattributes` 与 `.editorconfig` 统一 UTF-8 编码与 LF 换行（仅 `.bat` / `.ps1` 保持 CRLF）。

## 构建与检查

Windows / PowerShell：

```powershell
.\gradlew.bat :app:assembleDebug :app:lintDebug
```

macOS / Linux：

```bash
./gradlew :app:assembleDebug :app:lintDebug
```

默认产物为 `app/build/outputs/apk/debug/app-debug.apk`。如需构建带签名的 Release 包，可配置环境变量 `ANDROID_KEYSTORE_PATH`、`KEYSTORE_PASSWORD`、`KEY_ALIAS`、`KEY_PASSWORD` 后执行 `:app:assembleRelease`（支持 `-PbajiaoVersionName=X.Y.Z -PbajiaoVersionCode=N` 覆盖版本）。

## 目录结构

```text
.github/
├── workflows/            CI（单测 + Debug APK）与 Tag 自动签名发版流水线
├── ISSUE_TEMPLATE/       Bug 反馈与功能建议表单
└── dependabot.yml        GitHub Actions 与 Gradle 依赖更新检查
app/src/main/
├── java/com/vocast/app/  Android 桥接、加密存储、导入、音频处理与前台播放服务
├── assets/               WebView 界面、制作引擎、可插拔 LLM/TTS 注册表与离线帮助
└── res/                  Android 资源、夜间窗口主题与启动器图标
assets/branding/          品牌源图、图标与导出说明
docs/                     项目文档与 README 展示素材
scripts/                  测试入口、构建、图标子集与截图维护脚本
tests/                    Node 单元测试、Playwright 界面回归与 Java/设备校验脚本
```

### 核心前端资产模块（`app/src/main/assets/`）

- `theme.css` / `app.css` / `settings-ui.css`：合并后的 3 份样式表，所有色板变量集中定义于 `theme.css`（纸墨浅色与夜读深色）。
- `llm-providers.js`：正交拆分的 **协议适配器（OpenAI Chat / Responses / Anthropic） × 声明式 LLM 提供商注册表**（10 家内置预设 + 多套自定义服务 ID 管理）。
- `tts-adapters.js`：可插拔 TTS 引擎注册表与协议适配（MiMo、MiniMax T2A v2）。
- `settings-model.js` / `settings-ui.js` / `settings-help.js`：隔离草稿模型、分层设置界面与离线 Markdown 帮助。
- `text-utils.js` / `voice-matching.js` / `core.js`：文本切章与停顿算法、音色画像匹配及制作主引擎。

### 扩展新的内置 LLM 提供商

得益于 `llm-providers.js` 的声明式注册表与 `ModelSettings.java` 的通用 ID 校验，接入新的 OpenAI / Anthropic 兼容提供商通常只需：

1. 在 `app/src/main/assets/llm-providers.js` 的 `PROVIDERS` 数组中追加一条配置对象（填写 `id`、`name`、`group`、`protocol`、`base`、`defaultModel`、`models` 及可选的 `endpoints`、`quirks`、`help`）。
2. 如需提供官方获取 Key 外链，在 `app/src/main/assets/settings-help.js` 的 `LLM_LINKS` 与 `app/src/main/java/com/vocast/app/HelpLinks.java` 白名单中同步登记该 `linkId`。
3. 运行 `npm run test:unit` 验证注册表与协议适配测试通过即可，**无需改动 `core.js`、`settings-ui.js` 或 Java 提供商白名单**。

## 测试

仓库通过 `package.json` 和 `scripts/run-tests.cjs` 提供统一测试入口：

```bash
# 运行全部 27 套核心单元测试（零外部网络请求，约 5 秒）
npm run test:unit

# 运行核心 Playwright UI 端到端回归（覆盖设置、多 LLM/自定义、二级页、听书与角色页）
npm run test:ui
```

在 Windows PowerShell 中如未开启脚本执行策略，可使用 `npm.cmd run test:unit`。Playwright UI 测试可通过环境变量指定浏览器：

- `PLAYWRIGHT_MODULE`：指定本机已安装的 Playwright 模块路径。
- `PLAYWRIGHT_BROWSER_CHANNEL`：指定浏览器通道（如 `msedge` 或 `chromium`）。

单独运行某项测试：

```bash
node tests/llm-providers.test.cjs
node tests/llm-provider-presets-ui.cjs
```

> 注：文件名含 `live` 的脚本会连接真实模型并产生 API 费用，不会包含在 `npm run test:unit` 或 CI 中。

## CI 与自动发版

- **CI（`.github/workflows/ci.yml`）**：每次推送或向 `main` 提交 PR 时自动并行执行：
  1. `npm run test:unit`
  2. `./gradlew :app:assembleDebug` 并上传 `bajiao-debug-<sha>.apk` 及 SHA-256 校验文件为 Artifact（保留 14 天）。
- **Release（`.github/workflows/release.yml`）**：推送 `v*` 标签（如 `git tag v0.8.39 && git push origin v0.8.39`）自动执行单测门禁、签名打包 `bajiao-<tag>-universal.apk`（满足 `AppUpdates.java` 自动更新命名规范）并创建 GitHub Release。
  - 需提前在 GitHub 仓库 `Settings → Secrets and variables → Actions` 中配置 4 个 Secrets：`ANDROID_KEYSTORE_BASE64`、`KEYSTORE_PASSWORD`、`KEY_ALIAS`、`KEY_PASSWORD`。

## 更新 README 与界面素材

- 重建 Lucide 图标子集（`< 32 KB`）：`npm run build:icons`
- 重建品牌图标资源：`npm run build:brand`
- 刷新 README 展示截图与横幅（仅使用原创演示文本与内存桥接，不接触真实书库或在线 API）：

```bash
node scripts/capture-readme.cjs
```

图片写入 `docs/images/`，校验报告输出至本地被忽略的 `artifacts/readme-showcase/`。

## 工程命名与兼容

- 仓库与目录使用 `bajiao`，Gradle 工程名为 `Bajiao`，应用显示名称为「芭蕉」。
- 安装 ID、原生包名 `com.vocast.app` 与 Android Keystore 别名 `vocast-config` 永久保留，确保覆盖升级时已有书库、音频与加密凭据平滑迁移。
- 临时截图、测试报告与本地安装包统一放入被忽略的 `artifacts/` 目录，不随 Git 仓库分发。
