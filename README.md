# GKD 规则工作室（GKD-Studio）

> 可视化制作、测试并导入 GKD 规则的 Android 工具。  
> 当前版本：**v0.2.9** · 应用包名：`com.gkdstudio.rulestudio72` · 最低支持 Android 7.0（API 23）

[![Version](https://img.shields.io/badge/version-v0.2.9-4f6bff?style=flat-square)](https://github.com/1414230610/GKD-Studio/releases)
[![License](https://img.shields.io/badge/license-SATA--2.0-22a06b?style=flat-square)](LICENSE)
[![Build](https://img.shields.io/github/actions/workflow/status/1414230610/GKD-Studio/release.yml?style=flat-square&label=build)](https://github.com/1414230610/GKD-Studio/actions)

---

## 上游来源

> ### 原作者：**[jjjj31](https://github.com/jjjj31)**
>
> ### 上游仓库：**[jjjj31/gkd-rule-studio](https://github.com/jjjj31/gkd-rule-studio)**
>
> ### 上游版本：**v0.2.9**
>
> ### 许可证：**SATA-2.0（Star And Thank Author License）**
>
> 本项目参考并基于原作者的开源项目进行独立维护，在此向原作者 **jjjj31** 致以感谢。上游的版权声明、许可证和项目地址完整保留在 [LICENSE](LICENSE) 中。  
> 本项目是独立维护的衍生版本，不是原作者官方版本；后续功能、界面、发布节奏和问题反馈由本项目自行负责。

## 支持这个项目

如果这个工具帮到了你，欢迎 **[去 GitHub 点个 Star](https://github.com/1414230610/GKD-Studio)**。
Star 是对维护者最直接的支持，也能让更多需要制作 GKD 规则的用户看到这个项目。

App 内同样提供「支持作者」入口，点击后会直接调用系统浏览器打开本仓库，不会在 App 内部网页里卡住。

---

## 这个软件是做什么的？

简单说：**GKD 负责在手机上自动点掉广告、弹窗和重复操作；GKD 规则工作室负责帮你把这些规则做出来、改好并测试。**

你不需要会写代码，也不需要手写复杂的 GKD 选择器。这个软件把规则制作过程变成了可视化操作：

1. 读取手机里某个 App 的界面快照；
2. 在快照上点选你想点击的按钮或想滑动的区域；
3. 软件自动分析节点，生成可用的 GKD 规则；
4. 你可以继续修改选择器、动作、触发条件；
5. 测试通过后，一键导入 GKD。

它适合：

- 想自己写规则，但不懂选择器语法的小白；
- 想快速定位广告关闭按钮、弹窗按钮的进阶用户；
- 想用 AI 辅助生成并验证规则的 GKD 用户；
- 想维护自己的本地规则库、订阅库和测试记录的人。

---

## 本软件亮点

下面全部是本软件的界面截图，展示的是本软件自己的功能和使用流程。

### 1. 快照首页：连接 GKD、导入快照，一步到位

![快照首页](docs/images/01-snapshot.jpg)

- 直接填写 GKD 设备 HTTP 地址；
- 连接后读取设备上的快照；
- 不连接设备时，也可以直接粘贴分享链接或导入本地 `snapshot.zip`；
- 本地快照会保留在列表中，方便反复打开。

### 2. 规则库：订阅源、应用、规则集中管理

![规则库](docs/images/02-library.jpg)

- 可按软件名或包名搜索；
- 支持添加订阅 JSON / JSON5 链接；
- 支持管理多个订阅来源；
- 应用和规则分层展示，找到规则后可以直接复制或加入测试。

### 3. 测试管理：把规则先验证，再交给 GKD

![测试管理](docs/images/03-test.jpg)

- 记录正在测试、已完成、可导入的规则；
- 可以标记规则有效或无效；
- 支持把验证通过的规则直接导入 GKD；
- 测试记录不会和规则编辑混在一起，流程更清楚。

### 4. 设置中心：主题、字号、AI、连接、检查更新

![设置](docs/images/04-settings.jpg)

- 极光、Workspace、AI Studio、Material You、赛博朋克等主题；
- 标准 / 大号两档界面字号；
- 内置 AI 模型配置，支持 OpenAI 兼容接口；
- GKD HTTP 连接设置；
- 支持能力速查、软件公告、更新日志和检查更新。

---

## 第一次使用：小白一步一步跟着做

### 第一步：安装 GKD 和本软件

1. 先在手机上安装官方 GKD（包名 `li.songe.gkd`），版本需要 **1.13.0 或更高**。
   - **[GKD 官方仓库](https://github.com/gkd-kit/gkd)**
   - **[GKD 官方下载页（GitHub Releases）](https://github.com/gkd-kit/gkd/releases)**
2. 打开 GKD，完成它的基础授权和启用。
3. 下载本软件的 APK，并安装到同一个手机：
   - 最新版下载页：**[本仓库下载地址](https://github.com/1414230610/GKD-Studio/releases)**
   - APK 文件名：`GKD-Studio-0.2.9.apk`
4. 打开「GKD 规则工作室」。

> 如果手机提示“未知来源安装”，请在系统设置里允许当前文件管理器或浏览器安装应用。安装完成后即可关闭该权限。

### 第二步：让 GKD 打开 HTTP 服务

1. 打开 GKD。
2. 打开左侧菜单（侧边栏）。
3. 找到 **HTTP 服务**。
4. 点击 **启动服务**。
5. 记下界面上的地址，通常是：

```text
http://127.0.0.1:8888
```

6. 回到「GKD 规则工作室」的快照首页。
7. 在「连接 GKD 服务」里填入这个地址，点击「连接」。

连接成功后，顶部的状态会从「未连接」变成已连接状态。

> 如果连接失败，请确认 GKD 的 HTTP 服务仍在运行，并确认地址和端口完全一致。

### 第三步：导入或读取一个快照

有两种方式，任选一种：

#### 方式 A：从 GKD 直接读取设备快照

1. 在快照首页点击「连接」。
2. 连接成功后，选择需要分析的 App 或当前页面快照。
3. 打开快照后进入工作区。

#### 方式 B：导入本地快照或分享链接

1. 在快照首页找到「导入快照」。
2. 点击「链接 / ZIP 导入」。
3. 粘贴 GKD 分享链接，或者选择手机里的 `snapshot.zip`。
4. 导入完成后，在本地导入列表中点击「打开」。

> 不连接 GKD 也能导入本地快照，只是不能直接把规则下发给 GKD。

### 第四步：在工作区生成一条规则

1. 打开快照后，页面会显示当前 App 的界面结构。
2. 左侧或画面中选择你想处理的节点，例如广告右上角的关闭按钮。
3. 查看软件给出的候选选择器，选择最稳定、最贴近目标的方案。
4. 设置动作：
   - 普通点击：`clickNode`、`clickCenter`、`click`；
   - 滑动：`swipe`，需要填写起止位置和时长；
   - 其他动作：`back`、`longClick`、`none` 等。
5. 填写规则名称、触发条件、冷却时间等参数。
6. 点击组装 / 保存规则，规则会进入当前工作区和测试列表。

如果你不知道从哪里开始，可以直接使用软件内置的 AI 助手：

1. 进入设置 → 内置 AI 模型配置；
2. 填入支持 OpenAI 兼容协议的 Base URL、API Key 和模型名；
3. 回到工作区，用自然语言描述“我要点击哪个按钮/广告”；
4. 让 AI 生成候选规则，再由你确认并测试。

> AI 生成的内容只作为候选，必须经过本地验证和真机测试后再导入 GKD。

### 第五步：测试规则

1. 在工作区或规则库里，把规则加入「测试」。
2. 打开「测试」页面，可以看到：
   - 正在测试；
   - 已完成；
   - 可导入。
3. 回到目标 App，实际触发广告或弹窗，观察规则是否生效。
4. 在测试页把规则标记为有效或无效。
5. 对有效的规则选择导入 GKD。

### 第六步：在 GKD 里启用规则

1. 打开 GKD。
2. 进入规则 / 订阅管理。
3. 找到从本软件导入的规则。
4. 确认规则已启用，并检查它所属的应用和触发条件。
5. 回到目标 App 测试最终效果。

---

## 规则库怎么用？

### 添加订阅来源

1. 打开「规则库」。
2. 展开「管理订阅来源」。
3. 粘贴一个 JSON / JSON5 订阅文件链接。
4. 点击「添加」。
5. 等待列表加载完成。

### 搜索规则

1. 在搜索框输入软件名或包名，例如「微信」「com.tencent.mm」。
2. 列表会按来源、应用、规则分层展示。
3. 找到规则后，可以复制规则到工作区，或加入测试。

### 使用本地的规则源

如果你有自己的规则 JSON 或订阅文件，可以把它托管在任意可访问的 HTTP 地址，然后把地址添加到「管理订阅来源」。软件只读取你添加的地址。

---

## 规则工作区怎么用？

### 选择节点

- 直接点界面上的元素，软件会读取它的文本、资源名、类名、层级关系；
- 也可以用界面提供的节点列表精确选择；
- 候选选择器会按稳定性给出多个方案，优先选择带文本或资源名、层级较短的方案。

### 编辑选择器

- 支持 GKD 常用选择器语法；
- 可以添加多个匹配片段，组成联合特征；
- 支持文本匹配、资源名匹配、类名匹配、层级关系、兄弟节点关系；
- 复杂规则建议先在测试页验证，再导入 GKD。

### 滑动规则

1. 把动作切换为「滑动」；
2. 在截图上拖动起点和终点；
3. 选择按屏幕还是按节点计算坐标；
4. 设置滑动时长；
5. 检查软件给出的越界和边缘手势警告；
6. 保存并测试。

### AI 辅助生成规则

- 在设置里配置 OpenAI 兼容的模型接口；
- 支持填写 Base URL、API Key、模型名；
- 在工作区描述你的需求，例如「点击这个广告右上角的关闭按钮」；
- AI 会给出候选规则和说明；
- 你可以继续手工修改，不要直接跳过测试。

---

## 设置项说明

| 设置项 | 作用 |
| --- | --- |
| 主题外观 | 切换极光、Workspace、AI Studio、Material You、赛博朋克主题 |
| 界面字号 | 标准 / 大号，影响全局字体显示 |
| 内置 AI 模型配置 | 配置 OpenAI 兼容接口，用于规则生成和修复 |
| GKD HTTP 服务连接 | 设置 GKD 设备 HTTP 地址，用于读取快照和导入规则 |
| GKD 支持能力速查 | 查看动作、匹配形式、属性操作符等支持范围 |
| 软件公告 | 查看版本更新和重要说明 |
| 检查更新 | 从本项目 GitHub Releases 检查并下载新版本 |

---

## 常见问题

### 1. 连接 GKD 失败怎么办？

- 确认 GKD 侧边栏的 HTTP 服务已经启动；
- 确认地址端口正确，常见地址是 `http://127.0.0.1:8888`；
- 不要同时打开系统代理或 VPN 影响本机回环地址；
- 关闭 GKD 的 HTTP 服务后重新启动，再回本软件点击连接。

### 2. 为什么导入规则后 GKD 没反应？

- 确认 GKD 版本不低于 **1.13.0**；
- 确认规则已经导入并启用；
- 确认当前 App 版本和快照版本接近；
- 规则可能需要更具体的触发条件，回到测试页检查匹配结果。

### 3. 不连接 GKD 可以使用吗？

可以。你可以导入本地 `snapshot.zip`、浏览规则库、编辑规则和做静态测试。只有“从 GKD 读取快照”和“把规则导入 GKD”需要连接 GKD。

### 4. AI 配置里的 API Key 会被上传吗？

API Key 只保存在本机应用数据里，用于请求你自己填写的模型接口。请使用自己的接口和密钥，不要把密钥写进规则文件或截图里。

### 5. 检查更新失败怎么办？

软件会优先访问 **[本仓库更新清单地址](https://github.com/1414230610/GKD-Studio/releases/latest/download/update.json)**。

如果 GitHub 直连较慢，软件会自动尝试配置好的国内镜像地址。也可以直接打开 **[本仓库下载地址](https://github.com/1414230610/GKD-Studio/releases)** 手动下载 APK。

### 6. 安装时提示签名不一致怎么办？

如果你之前安装的是其他来源的 GKD 规则工作室，而签名与本项目不同，系统会拒绝覆盖安装。请先备份本地规则，再卸载旧版本，最后安装本项目的 APK。之后从本项目 Releases 下载的版本都可以直接覆盖更新。

### 7. 规则导入 GKD 失败怎么办？

- 检查规则 JSON 是否为合法 GKD 规则；
- 检查 GKD 版本和软件版本；
- 回到测试页确认规则本身能匹配；
- 换用更短的节点选择器，避免依赖容易变化的资源 ID。

---

## 仓库与版本说明

- 主仓库：**[本仓库 GitHub 主页](https://github.com/1414230610/GKD-Studio)**
- 最新下载：**[本仓库最新版下载页](https://github.com/1414230610/GKD-Studio/releases/latest)**
- 版本号：`0.2.9`
- Android versionCode：`302`
- 应用包名：`com.gkdstudio.rulestudio72`
- 更新清单固定地址：`https://github.com/1414230610/GKD-Studio/releases/latest/download/update.json`
- 公告地址：`https://raw.githubusercontent.com/1414230610/GKD-Studio/main/announcement.json`

每个版本都会通过 GitHub Actions 自动构建，并在 GitHub Releases 中发布以下文件：

```text
GKD-Studio-0.2.9.apk
update.json
```

后续版本只需要推送新的 `v*` 标签，就会自动完成测试、构建、签名和 Release 发布。

---

## 本地开发与构建

### 环境要求

- Node.js 22 或更高版本，推荐 Node 24
- pnpm 9
- JDK 21
- Android SDK：`platforms;android-35`、`build-tools;35.0.0`
- Python 3.12（仅运行部分布局回归脚本时需要）

### 安装依赖

```bash
pnpm install
```

### 类型检查、测试和 UI 护栏

```bash
pnpm exec tsc -b --pretty false
pnpm exec vitest run
node scripts/check-ui-guardrails.mjs
```

### 构建 Android Web 资源

```bash
pnpm exec vite build --base ./ --outDir android/app/src/main/assets --emptyOutDir
```

### 构建 APK

```bash
cd android
./gradlew :app:assembleDebug --no-daemon
```

正式发布构建在 GitHub Actions 的 `release.yml` 中执行，使用 Actions Secrets 提供的签名材料：

| Secret | 说明 |
| --- | --- |
| `GKD_KEYSTORE_BASE64` | keystore 文件的 Base64 内容 |
| `GKD_STORE_PASSWORD` | keystore 密码 |
| `GKD_KEY_PASSWORD` | key 密码 |
| `GKD_KEY_ALIAS` | key 别名 |

**签名密钥、密码、keystore 文件不会进入公开仓库。** 本地如果没有提供这些环境变量，只能构建 debug APK；正式 APK 由 GitHub Actions 使用 Secrets 构建并签名。

---

## 上游来源与许可证

- 原作者：**jjjj31**
- 上游仓库：**[上游仓库：jjjj31/gkd-rule-studio](https://github.com/jjjj31/gkd-rule-studio)**
- 上游版本：**v0.2.9**
- 本项目继续沿用 **SATA-2.0** 许可证，完整文本见 [LICENSE](LICENSE)。

按 SATA 许可证要求，转载或分发本项目时请保留上游版权声明、许可证文本和上游项目地址，并感谢原作者 **jjjj31** 的开源工作。
