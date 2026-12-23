<div align="center">

<img src="android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_round.png" width="92" alt="GKD 规则工作室图标" />

# GKD 规则工作室（GKD-Studio）

**在手机上可视化制作、验证并导入 GKD 规则的 Android 工具**

连接 GKD 服务读取界面快照，在画布或节点树中选择目标，离线生成候选选择器，编辑触发条件与动作，完成测试后导入 GKD。基础流程在手机本地运行，无需登录账号。

[![Android](https://img.shields.io/badge/Android-7.0%2B%20(API%2023)-3ddc84?style=flat-square)](android/README.md)
[![GKD](https://img.shields.io/badge/GKD-1.13%2B-00a6a6?style=flat-square)](https://github.com/gkd-kit/gkd)
[![License](https://img.shields.io/badge/license-SATA--2.0-22a06b?style=flat-square)](LICENSE)
[![Build](https://img.shields.io/github/actions/workflow/status/nilvox/GKD-Studio/release.yml?style=flat-square&label=build)](https://github.com/nilvox/GKD-Studio/actions)

[下载安装包](https://github.com/nilvox/GKD-Studio/releases) · [实机界面](#实机界面) · [功能清单](#完整功能清单) · [快速上手](#快速上手) · [工作区说明](#规则工作区详解) · [命令行接口](#app-命令行接口) · [本地开发](#本地开发与构建) · [更新日志](CHANGELOG.md)

</div>

> 基于 GKD Rule Studio 上游开源项目独立维护，非上游官方版本。  
> 支持平台：Android 7.0+（API 23） · 配套 GKD：1.13.0+（包名 `li.songe.gkd`）

---

## 目录

- [实机界面](#实机界面)
- [项目定位](#项目定位)
- [与上游的关系](#与上游的关系)
- [为什么比手搓或直接问 AI 省心](#为什么比手搓或直接问-ai-省心)
- [规则制作路线图](#规则制作路线图)
- [核心亮点](#核心亮点)
- [快速上手](#快速上手)
- [完整功能清单](#完整功能清单)
- [规则工作区详解](#规则工作区详解)
- [规则库详解](#规则库详解)
- [设置项说明](#设置项说明)
- [GKD 兼容性与离线能力](#gkd-兼容性与离线能力)
- [隐私、存储与联网范围](#隐私存储与联网范围)
- [App 命令行接口](#app-命令行接口)
- [本地开发与构建](#本地开发与构建)
- [项目结构](#项目结构)
- [发布流程](#发布流程)
- [版本记录](#版本记录)
- [常见问题](#常见问题)
- [已知限制与验证状态](#已知限制与验证状态)
- [参与贡献与相关链接](#参与贡献与相关链接)
- [开源协议与致谢](#开源协议与致谢)

---

## 实机界面

<table align="center">
  <tr>
    <td align="center" width="50%">
      <img src="docs/images/01-snapshot.jpg" width="260" alt="快照首页：连接 GKD、导入本地快照" />
      <br />
      <strong>01 快照首页</strong>
      <br />
      <sub>连接 GKD HTTP 服务 · 读取设备快照 · 导入本地 ZIP 或分享链接</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/images/02-library.jpg" width="260" alt="规则库：订阅源、应用与规则分层展示" />
      <br />
      <strong>02 规则库</strong>
      <br />
      <sub>多来源订阅 · 按应用/包名搜索 · 复制与导入固定副本</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/images/03-test.jpg" width="260" alt="测试管理：跟踪规则测试结果与导入状态" />
      <br />
      <strong>03 测试管理</strong>
      <br />
      <sub>测试中 / 已完成 / 可导入 · 标记有效/无效 · 推送 GKD 实测</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/images/04-settings.jpg" width="260" alt="设置中心：主题、字号、AI 与连接配置" />
      <br />
      <strong>04 设置中心</strong>
      <br />
      <sub>五套主题 · 明暗模式 · AI 模型配置 · 更新与公告</sub>
    </td>
  </tr>
</table>

> 截图展示的是本仓库当前 Android 版本的主要界面。界面实现以源码和实际构建产物为准。

### 工作区与规则创作

<table align="center">
  <tr>
    <td align="center" width="50%">
      <img src="docs/images/06-candidate-workspace.jpg" width="260" alt="工作区候选：画布选点与候选列表" />
      <br />
      <strong>05 工作区候选</strong>
      <br />
      <sub>画布选点 · 命中节点 · 场景/候选/Prompt/AI 四个视图</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/images/07-candidate-detail.jpg" width="260" alt="候选详情：本地评分、风险等级与规则 JSON5" />
      <br />
      <strong>06 候选详情</strong>
      <br />
      <sub>本地评分 · 风险等级 · 收窄理由 · JSON5 规则预览</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/images/08-all-candidates.jpg" width="260" alt="全部规则候选：分类筛选与一键选用" />
      <br />
      <strong>07 全部规则候选</strong>
      <br />
      <sub>文本/资源 ID/写法变体分类 · 预览命中 · 选用候选</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/images/09-compose-rule.jpg" width="260" alt="组装并复制规则：规则组信息与套用场景" />
      <br />
      <strong>08 组装并复制规则</strong>
      <br />
      <sub>规则组信息 · 套用场景 · 动作与字段 · 复制完整规则</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/images/10-compose-advanced.jpg" width="260" alt="高级触发字段：activityIds、fastQuery 与 matchRoot" />
      <br />
      <strong>09 高级触发字段</strong>
      <br />
      <sub>activityIds · excludeActivityIds · fastQuery · matchRoot</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/images/11-global-group-scope.jpg" width="260" alt="全局规则组作用域：应用、桌面与系统应用匹配" />
      <br />
      <strong>10 全局规则组作用域</strong>
      <br />
      <sub>matchAnyApp · matchLauncher · matchSystemApp · apps</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/images/12-global-rule-scope.jpg" width="260" alt="全局规则级作用域：留空继承全局组" />
      <br />
      <strong>11 全局规则级作用域</strong>
      <br />
      <sub>留空继承全局组 · 规则级 apps 与匹配开关</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/images/05-capability-sheet.jpg" width="260" alt="GKD 支持能力速查：动作、文本匹配与属性运算符" />
      <br />
      <strong>12 支持能力速查</strong>
      <br />
      <sub>9 种动作 · 6 种文本匹配 · 14 个属性运算符</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/images/13-settings-capability.jpg" width="260" alt="设置入口中的 GKD 支持能力速查" />
      <br />
      <strong>13 设置入口速查</strong>
      <br />
      <sub>帮助与反馈 · GKD 支持能力速查入口</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/images/14-test-management.jpg" width="260" alt="测试管理：跟踪测试结果、导入与反馈" />
      <br />
      <strong>14 测试管理</strong>
      <br />
      <sub>测试中/已完成/可导入 · 标记有效/无效 · 导入与反馈</sub>
    </td>
  </tr>
</table>

---

## 项目定位

简单说：**GKD 负责在手机上执行规则，GKD 规则工作室负责把规则做出来、改好、验证并交付给 GKD。**

它把原本需要反复切换应用、翻节点树、写选择器的流程集中到一个工作区：

1. 读取手机里某个 App 的界面快照；
2. 在画布或节点树中选择目标节点；
3. 由本地候选引擎或 AI 生成可编辑的规则草稿；
4. 用统一校验与静态验靶检查规则合法性和目标命中情况；
5. 通过 GKD 内存订阅在真机上测试；
6. 测试有效后追加到 GKD 本地规则，或复制完整 JSON5 留存。

### 适合谁

- 想给常用 App 写规则，但不熟悉 GKD selector 语法的用户；
- 已经使用 GKD 订阅，但订阅没有覆盖某个 App 或某个页面的用户；
- 需要快速定位开屏广告、弹窗关闭按钮、局部广告与滑动目标的用户；
- 想用 AI 辅助生成规则，同时保留本地校验和真机测试环节的用户；
- 需要管理多个订阅源、复用现成规则并维护测试记录的用户；
- 需要在手机上通过命令行接口做回归验证的开发者。

### 它的边界

- 这是 Android 规则创作工具，不是 GKD 本体，也不替代 GKD 的规则执行和授权流程；
- 规则最终效果仍取决于 GKD 版本、目标 App 版本、快照时间和页面结构；
- 多步流程可以编排和测试，但复杂连续动作的自动生成能力有限，建议拆成单步验证或通过 AI 多轮迭代；
- 当前发行分支聚焦 Android，不包含桌面端、ADB 与 MCP 功能。

---

## 与上游的关系

- 原作者：**[jjjj31](https://github.com/jjjj31)**
- 上游仓库：**[jjjj31/gkd-rule-studio](https://github.com/jjjj31/gkd-rule-studio)**
- 上游基准版本：**v0.2.9**
- 本项目：**[nilvox/GKD-Studio](https://github.com/nilvox/GKD-Studio)**
- 许可证：**SATA-2.0（Star And Thank Author License）**

本项目参考并基于上游开源项目进行独立维护，保留上游版权声明、许可证与项目地址。后续能力补齐、审计修复、界面调整和发布节奏由本项目自行维护；上游与本项目为不同发布渠道。

**基于 GKD Rule Studio 上游开源项目独立维护，非上游官方版本。**

---

## 为什么比手搓或直接问 AI 省心

| 环节 | 传统手搓 / 直接把快照发给聊天 AI | 使用 GKD 规则工作室 |
| --- | --- | --- |
| **拿快照** | 导出 ZIP，在文件管理器里翻找并上传 | 直连 GKD HTTP 服务读取快照列表；也可导入本地 ZIP 或分享链接 |
| **指明位置** | 自己翻节点树，或用文字解释“右上角那个小叉号” | 在快照画布或节点树中选择目标，读取文本、资源名、类名、层级与可点击祖先 |
| **生成规则** | 手写 selector，容易踩语法、转义、关系符号的坑 | 本地候选引擎给出多个可编辑方案；支持完整选择器编辑器和 AI 候选 |
| **复杂条件** | 不知道官方字段含义，容易写出 GKD 不接受的 JSON | 统一校验入口、字段说明、能力速查和静态验靶；明确区分 `partial` 结果 |
| **滑动坐标** | 手算屏幕坐标或节点相对坐标，分辨率变化后失效 | 可视化位置与轨迹编辑，按屏幕或节点计算坐标并给出边界风险提示 |
| **真机测试** | 复制规则 → 切回 GKD → 粘贴 → 试完再删 | 加入测试集合，通过 GKD 内存订阅下发；支持测试状态和结果记录 |
| **没有生效** | 重新截图、解释症状、反复复制粘贴 | 记录未触发、触发未关闭、误触等反馈，结合候选检查与诊断信息继续修复 |
| **规则复用** | 每次从头写 | 多订阅源本地缓存，按应用/包名搜索，复制规则或导入固定副本 |

---

## 规则制作路线图

```mermaid
flowchart TD
    A["1. 在 GKD 生成并保存当前页面快照"] --> B["2. 规则工作室连接 GKD，或导入本地快照"]
    B --> C["3. 在画布/节点树选择目标，查看候选选择器"]
    C --> D{"选择合适的制作路径"}

    D -- "常规页面" --> E["本地候选生成 + 场景预设 + 统一校验"]
    D -- "复杂页面" --> F["内置 AI 生成/修复候选"]
    D -- "已有规则" --> G["从订阅库复制或导入固定副本"]

    E --> H["4. 编辑选择器、位置、动作和触发条件"]
    F --> H
    G --> H

    H --> I["5. 静态验靶，确认命中目标与点击对象"]
    I --> J["6. 推入 GKD 内存订阅，在目标 App 实测"]
    J --> K{"测试结果"}
    K -- "有效" --> L["追加到 GKD 本地规则，或复制 JSON5"]
    K -- "未触发 / 未关闭 / 误触" --> M["记录反馈，修改条件或请求 AI 修复"]
    M --> H
```

---

## 核心亮点

### 1. 连接 GKD 或离线导入快照

- 支持 `127.0.0.1:8888`、局域网地址和完整 `http://` 地址；
- 连接时识别 GKD 服务状态与版本信息；
- 读取设备快照，支持快照命名、打开、删除和导出；
- 不连接 GKD 时，可以导入本地 `snapshot.zip` 或 GKD 分享链接；
- 快照导出为 Markdown 节点树和原格式截图（PNG/WebP），方便留存和离线分析。

### 2. 画布选点与节点树定位

- 在截图画布上显示节点选中框和实际命中框；
- 读取节点的 `text`、`id`、`vid`、`name`、`desc`、`className`、层级、可点击状态和屏幕区域；
- 支持通过可点击祖先定位，避免只选中文字层或子节点；
- 节点树支持筛选、展开和精确选择，同时限制全屏节点数量，避免大页面卡顿。

### 3. 本地候选引擎与场景预设

内置多类选择器候选策略，围绕文本、资源 ID、类名、可点击祖先、兄弟关系、上下文关系和广告跳过语义生成候选，并附带匹配数量与风险提示。

- **9 种点击/确认场景预设**：开屏广告、进入页面弹窗、视频播放中周期弹窗、随机插屏广告、后台返回广告、局部/信息流广告、更新提示、权限/通知/评价提示、功能类自动确认；
- **3 种滑动场景预设**：短视频/信息流自动划走、卡片/横幅侧滑关闭、开屏/引导页单次滑动；
- 支持通过自然语言生成并保存自定义场景；
- 场景预设会填入合理的 `activityIds`、`matchTime`、`actionMaximum`、`actionCd`、`resetMatch` 等参数，仍可逐项修改。

### 4. 完整的规则编辑与统一校验

v0.3.1 重点补齐了规则创作链路的编辑能力：

- **完整选择器编辑器（FullSelectorEditor）**：基于 `selectorAst` 解析与序列化，支持关系选择器、属性表达式和空白祖先简写；
- **位置编辑器（PositionEditor）**：支持坐标、百分比与选择器组合，覆盖滑动起止位置；
- **全局规则作用域（GlobalScopeFields）**：支持 `apps`、`matchAnyApp`、`matchLauncher`、`matchSystemApp`、`disableIfAppGroupMatch`；
- **统一校验**：应用规则组、全局规则组和订阅草稿共用校验入口，检查重复 key、`preKeys` 存在性、自引用和循环依赖；
- **静态验靶**：检查选择器能否命中目标节点；无法静态确认的全局作用域返回 `partial`，避免误判为完全通过；
- **官方动作覆盖**：`click`、`clickNode`、`clickCenter`、`back`、`longClick`、`longClickNode`、`longClickCenter`、`swipe`、`none`。

### 5. 单步与多步工作区

- 单步模式聚焦一个快照、一个目标节点和一条规则；
- 多步模式支持步骤排序、改名、改绑快照、独立场景和前置依赖；
- 支持整套流程预览、复制和推入测试集合；
- 流程草稿过滤后会重建旧索引到新 key 的映射，保持 `preKeys` 引用正确；
- 修改条件或候选后，旧测试记录会被隔离，减少旧结果误判。

### 6. 测试管理与 GKD 交付

- 统一管理测试中、已完成、有效、无效和已结束状态；
- 支持重测、结束、删除和结果备注；
- 通过 GKD 内存订阅下发候选规则，避免先写入正式规则；
- 测试有效后，可通过 `/api/appendRules` 追加到 GKD 本地规则；
- 也可复制完整 JSON5、规则摘要或单条规则，便于手动留存和分享。

### 7. 订阅规则库

- 添加多个 JSON / JSON5 订阅来源；
- 订阅内容缓存在本地，断网时仍可浏览和搜索已缓存内容；
- 按应用名称、包名或规则文本搜索；
- 按来源、应用、规则分层展示，保留默认启用状态、说明和规则原文；
- 不擅自合并不同来源的规则组；复制或导入时生成固定副本；
- 规则组/分类 key 会进行自引用、外部依赖和重复 key 检查。

### 8. AI 规则生成、校验与修复

- 支持 OpenAI 兼容接口；同时实现 Anthropic 原生 `/messages` 协议适配；
- 支持多个模型配置档案、Base URL 规范化、模型列表拉取和连接诊断；
- 支持文本与图片多模态候选；模型不支持图片时自动回退纯文本；
- 按模型家族适配思考档位、输出上限字段和自动调节参数；
- 对 AI 返回的候选执行本地 schema、选择器、动作、滑动参数和唯一命中检查；
- 候选上限 8 个、自动返修轮数上限 3，并显示返修错误；
- 内置 AI 生成和外置 AI 复制 Prompt 两条路径，所有候选都必须人工确认和测试。

### 9. 隐私、反馈、更新与诊断

- AI API Key 和本地配置保存在 App 本机存储中，不进入源码仓库；
- 提供反馈面板与截图打码能力，提交前可预览、检查并移除敏感信息；
- 用户反馈和诊断信息有字段长度、总字符和扫描预算限制；
- 更新清单仅接受 HTTPS 地址和 64 位 SHA-256；下载 APK 后执行校验再安装；
- 公告与更新支持多镜像回退；GitHub 直连异常时可从配置的镜像获取；
- 提供最近调试日志，日志和反馈中的密钥会脱敏。

### 10. 外观与交互

- 5 套主题：极光、Google Workspace、Google AI Studio、Material You 动态色、经典赛博；
- 支持亮色、暗色与跟随系统；
- 标准与大号两档字号；
- 使用统一的 `--gkd-*` 语义令牌管理颜色、圆角、间距、阴影和动效；
- v0.3.1 增加按钮、输入框、选择器、文本域、分段控件和主题预设卡的统一禁用态；
- 输入框使用更清晰的表面层级和聚焦外环；次级按钮边框与主题阴影令牌保持一致。

---

## 快速上手

### 第一步：安装 GKD 与本软件

1. 安装官方 GKD **1.13.0 或更高版本**（包名 `li.songe.gkd`）：
   - [GKD 官方仓库](https://github.com/gkd-kit/gkd)
   - [GKD 官方下载页](https://github.com/gkd-kit/gkd/releases)
2. 按 GKD 的引导完成无障碍、悬浮窗等基础授权并启用服务。
3. 下载并安装本软件：
   - [最新 Release](https://github.com/nilvox/GKD-Studio/releases)
   - 当前版本 APK 文件名：`GKD-Studio-0.3.3.apk`
   - 若从其他签名来源安装过同名 App，先备份规则，再处理签名差异。
4. 打开 **GKD 规则工作室**，进入快照首页。

### 第二步：启动 GKD HTTP 服务

1. 打开 GKD；
2. 打开左侧菜单；
3. 找到 **HTTP 服务**；
4. 点击 **启动服务**；
5. 记下显示的地址，常见为：

```text
http://127.0.0.1:8888
```

6. 回到规则工作室，在“连接 GKD 服务”中填入地址并点击连接。

连接失败时，依次检查：GKD 服务是否仍在运行、端口是否一致、系统代理或 VPN 是否拦截了本机回环地址。

### 第三步：读取或导入快照

任选一种方式：

**A. 从 GKD 读取设备快照**

1. 在快照首页点击“连接”；
2. 连接成功后，从设备快照列表选择目标 App 或页面；
3. 打开快照，进入工作区。

**B. 导入本地快照或分享链接**

1. 在快照首页找到“导入快照”；
2. 点击“链接 / ZIP 导入”；
3. 粘贴 GKD 分享链接，或选择手机里的 `snapshot.zip`；
4. 导入完成后，在本地列表打开。

> 不连接 GKD 也能导入本地快照、编辑规则和做静态检查；设备快照读取、内存测试和直接追加到 GKD 本地规则需要连接 GKD。

### 第四步：在工作区制作规则

1. 打开快照后，在画布或节点树中选择目标节点，例如“跳过”“关闭”或广告容器；
2. 查看候选选择器，优先选择文本/描述稳定、层级较短、命中范围清楚的方案；
3. 按需编辑选择器、位置、动作和触发条件；
4. 选择最接近的场景预设，或使用自定义场景；
5. 组装并保存规则，将候选加入测试集合。

如果使用 AI：

1. 进入设置 → 内置 AI 模型配置；
2. 填写协议、Base URL、API Key、模型名及其他参数；
3. 回到工作区，用自然语言描述目标；
4. 查看 AI 候选，逐项检查选择器、动作、坐标和命中结果；
5. 不跳过本地校验和真机测试。

### 第五步：测试

1. 在工作区或规则库里把规则加入“测试”；
2. 打开“测试”页面，查看测试中、已完成和可导入的规则；
3. 切回目标 App，实际触发广告或弹窗；
4. 根据结果标记有效/无效，或记录未触发、未关闭、误触；
5. 有效规则选择导入 GKD，或先复制 JSON5 留存。

### 第六步：在 GKD 中确认

1. 打开 GKD；
2. 进入规则/订阅管理；
3. 找到本软件追加的规则组；
4. 核对所属应用、触发条件、动作和启用状态；
5. 回到目标 App 再验证一次。

---

## 完整功能清单

<details>
<summary><strong>点击展开：10 个模块的完整能力明细</strong></summary>

1. **连接与快照**
   - GKD HTTP 地址连接、状态识别、版本信息读取；
   - 设备快照列表、快照命名、打开与删除；
   - 本地 `snapshot.zip`、分享链接导入；
   - 快照导出 Markdown 节点树与 PNG/WebP 截图；
   - 快照加载使用请求代次，避免旧响应覆盖新画面；
   - ZIP 导入限制条目数、单文件大小、总解压大小和 JSON 大小。

2. **节点读取与定位**
   - 读取文本、描述、资源 ID、类名、层级、坐标、尺寸、可点击状态等节点属性；
   - 支持节点树筛选与画布选中框；
   - 可点击祖先回溯与候选目标区分；
   - 查询节点数量和深度时有预算限制，避免超大页面卡顿。

3. **候选引擎**
   - 多策略选择器候选生成；
   - 文本、资源名、类名、可见性、层级与兄弟关系组合；
   - 广告跳过语义与风险提示；
   - 多命中、广告容器、倒计时文本等风险检查；
   - 候选筛选、去重、排序与静态验靶。

4. **规则编辑**
   - 完整选择器 AST 解析、序列化与可视化编辑；
   - 属性、关系、逻辑组合与空白祖先简写；
   - 位置编辑器：坐标、百分比与选择器组合；
   - 全局规则作用域字段；
   - 动作、延迟、冷却、次数、匹配时间、重置策略等字段；
   - 应用规则组、全局规则组与订阅草稿统一校验。

5. **场景与流程**
   - 9 种点击/确认场景预设；
   - 3 种滑动场景预设；
   - 自定义场景；
   - 单步与多步流程；
   - 步骤排序、改名、快照绑定、前置依赖、流程预览和批量下发。

6. **测试与交付**
   - 测试中、已完成、有效、无效、已结束状态；
   - 内存订阅实测；
   - 重新测试、结束、删除、备注；
   - `/api/appendRules` 追加到本地规则；
   - JSON5/规则摘要复制；
   - 修改规则后旧测试记录隔离。

7. **订阅规则库**
   - 多订阅源管理；
   - 本地缓存与断网搜索；
   - 应用/包名/规则文本检索；
   - 跨来源分层展示；
   - 先测试再复制或导入固定副本；
   - 订阅组 key 和引用合法性检查。

8. **AI**
   - OpenAI 兼容与 Anthropic 原生协议；
   - 多配置档案、连接诊断、模型列表；
   - 图片多模态与纯文本回退；
   - 思考档位和输出上限自动适配；
   - 结构化 Prompt、候选解析、静态校验和自动返修；
   - 候选/返修数量上限和错误可见性。

9. **隐私与反馈**
   - 截图框选打码；
   - 反馈字段长度、总预算和扫描预算；
   - 反馈草稿保留与失败恢复；
   - 敏感词与已知 API Key 脱敏；
   - 提交前预览和人工复核。

10. **更新、公告与诊断**
    - GitHub Release 更新清单；
    - HTTPS 与 SHA-256 校验；
    - 镜像回退与下载失败状态；
    - 公告字段校验；
    - 调试日志与诊断信息收集；
    - 外部链接在系统浏览器打开。

</details>

---

## 规则工作区详解

### 选择节点

- 直接点击画布元素，读取其文本、资源名、类名、层级与可点击状态；
- 也可以使用节点树精确选择；
- 候选会区分“选中节点”和“实际点击对象”；
- 优先选择带稳定文本或资源名、层级较短、不会随页面内容变化的节点；
- 对于只有图片、没有文本的关闭按钮，可使用图标/图片特征、父容器或结构关系策略。

### 编辑选择器

- 支持 GKD selector 的属性、关系、逻辑组合和 `@` 目标节点语法；
- 支持新增、删除、调整匹配片段；
- 完整选择器编辑器会解析为 AST，并在编辑时提示非法表达式；
- 多个匹配片段必须全部命中，点击目标由最后的目标选择器决定；
- 复杂选择器先在静态验靶中检查命中数，再进入真机测试。

### 动作与字段

- **点击类**：`click`、`clickNode`、`clickCenter`；
- **返回/等待类**：`back`、`none`；
- **长按类**：`longClick`、`longClickNode`、`longClickCenter`；
- **滑动类**：`swipe`，必须提供 `swipeArg`；
- 通用规则字段包括 `matches`、`anyMatches`、`excludeMatches`、`excludeAllMatches`、`activityIds`、`matchTime`、`actionDelay`、`actionCd`、`actionMaximum`、`resetMatch` 等；
- 应用规则组支持组级 key、名称、规则数组及 `preKeys` 等字段；
- 全局规则组支持应用作用域相关字段，具体以编辑器能力速查和 GKD 文档为准。

### 滑动规则

1. 把动作切换为“滑动”；
2. 在画布上设置起点和终点，或使用位置编辑器输入坐标/百分比；
3. 选择坐标基准：屏幕或节点；
4. 设置滑动时长；
5. 检查越界、边缘手势和误滑风险；
6. 选择滑动场景预设；
7. 静态验靶后加入测试。

滑动坐标会同时保存文本表达式与精确滑动参数。切换坐标基准或方向时，失败的转换会保留原草稿，并支持一步撤销。

### 全局规则与作用域

- 为全局规则组配置应用列表和匹配模式；
- 支持 `matchAnyApp`、`matchLauncher`、`matchSystemApp`；
- 支持 `disableIfAppGroupMatch`，避免全局规则影响指定应用组；
- 静态验靶无法确认应用作用域时，结果标记为 `partial`，不把它当成完全通过。

### AI 使用建议

- 给 AI 的目标描述要包含“在哪个页面、点哪个元素、希望发生什么”；
- 优先让 AI 使用你选中的节点上下文，而不是只给整张截图；
- 收到候选后检查：选择器语法、目标节点、动作类型、滑动坐标、活动 ID 和冷却参数；
- 需要通过真机验证，AI 输出不直接视为结果。

### 多步流程

- 可在工作区切换单步/多步模式；
- 多步模式支持步骤排序、步骤名称、绑定快照、独立场景和前置步骤依赖；
- 适合“先验证页面 A，再验证页面 B”或“连续关闭多个弹窗”的流程；
- 流程可整体预览、复制或推入测试集合；
- 复杂多步规则仍建议拆解为可验证的单步，再逐步组合。

---

## 规则库详解

### 添加订阅来源

1. 打开“规则库”；
2. 展开“管理订阅来源”；
3. 粘贴 JSON / JSON5 订阅链接；
4. 点击“添加”；
5. 等待校验和缓存完成。

### 搜索与查看

- 搜索应用名或包名，例如“微信”“com.tencent.mm”；
- 列表按来源、应用和规则组分层；
- 保留订阅中的说明、默认启用状态和完整规则原文；
- 订阅内容会缓存在本地，断网时可以继续搜索已缓存内容。

### 复制、导入与测试

- 可以把规则复制到工作区，作为草稿继续修改；
- 可以把规则加入测试；
- 导入到本地规则或 GKD 时生成固定副本，不依赖原订阅源；
- 不同来源的规则组不会自动合并，避免同名规则相互覆盖。

### 订阅合法性

v0.3.1 的校验补充了重复 key、`preKeys` 存在性、自引用/循环引用检查；订阅库会拒绝自引用、外部依赖和重复组/分类 key。

---

## 设置项说明

| 设置项 | 作用 | 说明 |
| --- | --- | --- |
| 主题外观 | 切换极光、Google Workspace、Google AI Studio、Material You、经典赛博 | 主题令牌统一由 `src/styles/tokens.css` 管理 |
| 明暗模式 | 亮色 / 暗色 / 跟随系统 | 赛博主题固定深色 |
| 界面字号 | 标准 / 大号 | 影响全局字号缩放，不改变布局结构 |
| 内置 AI 模型配置 | 配置 OpenAI 兼容或 Anthropic 协议接口 | 支持多档案、模型列表、连接诊断、思考档位和输出上限 |
| GKD HTTP 服务连接 | 设置 GKD 服务地址 | 常见地址 `http://127.0.0.1:8888` |
| GKD 支持能力速查 | 查看动作、匹配形式、属性操作符和字段说明 | 编辑时作为本地参考 |
| 软件公告 | 查看版本更新和重要说明 | 公告字段会进行校验 |
| 检查更新 | 读取 GitHub Release 更新清单 | HTTPS、SHA-256、镜像回退 |
| 支持项目 | 在系统浏览器打开本仓库 | 不使用内嵌 WebView 拦截 |
| AI 反馈/诊断 | 整理反馈内容、截图打码和调试信息 | 提交前预览并人工复核 |

---

## GKD 兼容性与离线能力

### 版本要求

- **Android**：7.0+（API 23）
- **GKD**：1.13.0+，正式版与测试版均可
- **GKD 包名**：`li.songe.gkd`
- **选择器引擎**：`@gkd-kit/selector` `0.6.1`
- **WebView 目标**：Chromium 74 兼容构建（包含 Blob/FileReader 回退）

### 哪些功能需要连接 GKD

| 功能 | 未连接 GKD | 已连接 GKD 1.13+ |
| --- | --- | --- |
| 浏览、搜索、复制已缓存订阅 | 可用 | 可用 |
| 导入本地 `snapshot.zip` / 分享链接 | 可用 | 可用 |
| 在本地快照上选点、编辑规则、静态验靶 | 可用 | 可用 |
| 读取设备快照、重命名、导出设备快照 | 需要设备连接 | 可用 |
| 使用 AI 生成规则 | 需要快照上下文与模型接口 | 可用 |
| 推送 GKD 内存订阅测试 | 需要 GKD 连接 | 可用 |
| 追加到 GKD 本地规则 | 需要 GKD 连接 | 可用 |
| 复制规则 JSON5 | 本地快照可用 | 可用 |
| 检查更新、公告、反馈 | 按网络状态可用 | 可用 |

### 联网范围

- 选点、候选生成、静态校验、测试记录和规则编辑在手机本地完成；
- 连接 GKD 使用本机或局域网 HTTP，不对公网暴露 GKD 服务；
- AI 请求直连用户配置的模型接口；
- 订阅刷新、公告、更新检查和反馈按用户操作联网；
- 更新包同时校验 HTTPS 来源与 64 位 SHA-256。

---

## 隐私、存储与联网范围

- AI API Key 保存在 App 本机存储中，不在仓库中出现；
- 使用 WebView 本地存储时，原生层会镜像部分配置，并在禁用/配额耗尽时回退；
- 反馈内容默认不附带规则文件、截图和节点树；需要提交时由用户明确选择；
- 截图打码会隐藏选中区域内的文字，并替换已知 API Key 与自定义敏感词；
- 脱敏工具不是通用 PII 识别器，公开提交前仍需人工检查；
- 调试日志和反馈信息有字符/扫描预算，避免一次性导出过多页面结构；
- 本软件不要求登录账号，基础规则制作流程不依赖云端服务；
- 不要将 GKD HTTP 服务暴露到不可信网络。

---

## App 命令行接口

App 内置 `GkdCliReceiver`，用于命令行抓取 WebView 页面文本、模拟点击和运行调试脚本，便于自动化回归。命令通过广播发送，要求 App 的 `MainActivity` 正在运行。

### 读取页面文本

```bash
adb shell am broadcast -a com.gkdstudio.rulestudio72.CLI \
  -p com.gkdstudio.rulestudio72 --es cmd dom
```

### 按文本点击控件

```bash
adb shell am broadcast -a com.gkdstudio.rulestudio72.CLI \
  -p com.gkdstudio.rulestudio72 --es cmd click --es text "保存"
```

### 执行 JavaScript

```bash
adb shell am broadcast -a com.gkdstudio.rulestudio72.CLI \
  -p com.gkdstudio.rulestudio72 --es cmd eval \
  --es js "document.title" --es id "check-title"
```

### 读取输出

执行结果写入 logcat，并保存到应用私有目录：

```bash
adb logcat -s GkdCli
adb shell run-as com.gkdstudio.rulestudio72 cat files/cli/last_result.txt
```

支持的 `cmd`：

| cmd | 行为 |
| --- | --- |
| `status`（默认） | 返回当前页面标题、URL 和截断后的 body 文本 |
| `dom` | 返回 `document.body.innerText` |
| `click` | 在 `button`、`[role=button]`、`a`、`input`、`select` 中查找包含 `text` 的控件并点击 |
| `eval` | 执行 `js` 参数，结果写入 logcat 和私有文件 |

> `eval` 会在当前 WebView 页面执行 JavaScript，仅供本地调试和回归脚本使用；不要在不可信环境或公网暴露调试入口。

---

## 本地开发与构建

### 环境要求

- Node.js 22+（CI 使用 Node 24）
- pnpm 9
- JDK 17+（推荐 21）
- Android SDK：`platforms;android-35`、`build-tools;35.0.0`
- Python 3.12（仅运行部分布局/设备回归脚本时需要）

### 安装与开发

```bash
pnpm install
pnpm dev
```

开发服务默认监听 `http://127.0.0.1:5174`。

### 校验命令

```bash
pnpm typecheck
pnpm test
pnpm check:architecture
pnpm check:ui
pnpm check:compat
bash verify-adaptation.sh
```

各命令说明：

| 命令 | 检查内容 |
| --- | --- |
| `pnpm typecheck` | TypeScript 类型检查 |
| `pnpm test` | Vitest 单元与组件测试 |
| `pnpm check:architecture` | 分层边界、生产模块依赖和循环依赖 |
| `pnpm check:ui` | UI 静态护栏、样式与主题约束 |
| `pnpm check:compat` | Chromium 74 兼容性、字面语法和构建产物检查 |
| `bash verify-adaptation.sh` | 项目适配验收测试入口 |

### 构建 Android Web 资源

```bash
pnpm run build:android-assets
# 等价于：
pnpm exec vite build --base ./ --outDir android/app/src/main/assets --emptyOutDir
```

### 构建 APK

```bash
cd android
./gradlew :app:assembleDebug --no-daemon
```

Linux/macOS 环境可直接运行 Gradle；Windows 环境可使用仓库自带脚本：

```powershell
pnpm run check:android-env
pnpm run test:android
pnpm run package:full
```

产物位于：

```text
android/app/build/outputs/apk/debug/app-debug.apk
android/app/build/outputs/apk/release/app-release.apk
```

### 发布签名

正式发布由 `.github/workflows/release.yml` 构建和签名，签名材料通过 GitHub Actions Secrets 提供：

| Secret | 说明 |
| --- | --- |
| `GKD_KEYSTORE_BASE64` | keystore 文件的 Base64 内容 |
| `GKD_STORE_PASSWORD` | keystore 密码 |
| `GKD_KEY_PASSWORD` | key 密码 |
| `GKD_KEY_ALIAS` | key 别名 |

签名密钥、密码和 keystore 文件不进入公开仓库。发布资产包括：

```text
GKD-Studio-<version>.apk
update.json
```

本地没有签名材料时，构建 debug APK；正式 APK 以 GitHub Actions 构建并签名的 Release 资产为准。

---

## 项目结构

```text
src/
  components/       Android 界面、画布、节点树、抽屉、弹窗、AI 面板与测试面板
  lib/              纯函数、选择器、候选生成、校验、AI、快照、订阅与更新逻辑
  data/             场景预设、能力清单、广告特征与规则数据
  types/            快照、规则、AI 等共享类型
  styles/           主题令牌、Google 风格壳层、组件样式与精修层
  build/            构建与兼容性守卫测试
android/
  app/src/main/     WebView 壳、Java Bridge、CLI Receiver、原生资源
  app/build.gradle  versionName / versionCode 与打包配置
.github/workflows/  CI 与 Release 工作流
scripts/            构建、发布、架构/UI/兼容性检查脚本
bench/              启发式、检索、跨版本与 AI 评测用例
docs/               规格、架构、审计、验收记录与截图
admin/              公告与发布辅助工具
server/             反馈/公告服务端代码
site/               静态展示与下载页面
```

入口组件为 `src/components/AndroidLiteApp.tsx`，Android 原生入口为 `android/app/src/main/java/com/gkdrulebuilder/android/MainActivity.java`。

### 架构约定

- `types/` 不导入 `components/`、`lib/` 业务实现；
- `lib/` 不导入 `components/`，纯解析逻辑放在 `lib/`；
- 架构检查会检测 React/ReactDOM 进入 `lib/` 以及领域边界反向依赖；
- 主题样式统一消费 `--gkd-*` 语义令牌；
- 公共组件保持现有 DOM/类名结构，细节优化以布局、间距、交互状态为主。

---

## 发布流程

1. 更新 `package.json`、`android/app/build.gradle`、`src/data/appMeta.ts` 中的版本信息；
2. 更新 `announcement.json`、`CHANGELOG.md` 和必要文档；
3. 运行类型检查、测试、架构检查、UI 护栏、兼容检查和 `verify-adaptation.sh`；
4. 构建 Web 资源并确认 Android 构建通过；
5. 提交代码并推送 `vX.Y.Z` 标签，触发 `.github/workflows/release.yml`；
6. 工作流自动运行测试、构建签名 APK、生成 `update.json` 并发布 GitHub Release；
7. 下载 Release APK 与 `update.json`，核对包名、版本号、签名和 SHA-256。

当前发布版本：

```text
v0.3.3
GKD-Studio-0.3.3.apk
update.json
```

---

## 版本记录

### v0.3.3（当前 README 对应版本）

范围：v0.3.2 之后的剩余大文件拆分与状态域 hooks 迁移。完整逐项记录见 [CHANGELOG.md](CHANGELOG.md) 和 [0.3.3 模块化审计报告](docs/audits/2026-12-23-0.3.3-modularization.md)。

- **AI 动作拆分**：`createAiActions.ts` 从 1,834 行降至 21 行组合根，拆成 Testing / Config / Session / Candidate / Run 五个动作模块，最大 452 行。
- **Workspace 动作拆分**：`createWorkspaceActions.ts` 从 1,605 行降至 19 行组合根，拆成 Snapshot / Candidate / Swipe / Flow 四个动作模块，最大 510 行。
- **Shell 视图拆分**：`AndroidShellView.tsx` 从 1,642 行降至 494 行，拆成 Home / Workspace / Overlays 三个视图组件与独立 Props 模块；各组件只声明自己使用的 Props 子集。
- **状态域 hooks**：`AndroidLiteApp.tsx` 从 1,432 行降至 1,214 行，状态迁入 Shell / Connection / AI / Workspace 四个独立 hooks。
- **验证**：TypeScript、76 个测试文件/768 项 Vitest、架构检查（171 个生产模块、717 条内部依赖、无循环依赖）、UI 静态护栏、Chromium 74 兼容检查、Vite 构建、Android Release 构建与 APK 签名校验通过。

### v0.3.2

范围：v0.3.1 之后的工程质量加固、类型化分层、主组件拆分、选择器修复、密钥存储改进与文档同步。本次不改变主要用户界面，完整逐项记录见 [CHANGELOG.md](CHANGELOG.md) 和 [0.3.2 工程审计报告](docs/audits/2026-12-23-0.3.2-engineering-audit.md)。

- **主组件拆分**：`AndroidLiteApp.tsx` 从 7,384 行降至 1,432 行；抽出 9 个独立面板、`AndroidShellView` 与 3 个 action 工厂。
- **类型化动作边界**：122 个动作建立明确契约，动作边界中的 `Record<string, any>` 与 `any` Props 清零；`ShellView` Props 从 247 个合并至 162 个，86 个动作合并为单一类型化 `actions`。
- **作用域解耦**：`ActionScope` 拆为 `WorkspaceScope`、`AiScope`、`ShellScope`；动作工厂不再接收无类型字典。
- **缺陷修复**：修复选择器解析器中 `text$="x"` 的 `$=` 运算符被误识别为标识符尾部的问题。
- **测试加固**：选择器 AST 测试扩充至 8 项；新增候选文本纯函数测试、动作完整组合测试与主壳模块加载冒烟测试。
- **密钥存储**：Android 原生桥可用时 AI 配置与 API Key 优先写入 SharedPreferences，不再镜像到 WebView `localStorage`；调试日志同步使用原生优先读取。
- **架构护栏**：动作边界禁止 `any` 纳入检查；当前 154 个生产模块、628 条内部依赖，无循环依赖。
- **文档同步**：README、CHANGELOG、架构文档新增 0.3.2 的改动范围、验证结果与已知限制。
- **验证**：TypeScript、76 个测试文件/768 项 Vitest、架构检查、UI 静态护栏、Chromium 74 兼容检查、Vite 生产构建、Android Release 构建与 APK v1/v2 签名校验通过。

### v0.3.1

范围：v0.3.0 以来的能力补齐、分层解耦、审计修复与 UI 细节优化。完整逐项记录见 [CHANGELOG.md](CHANGELOG.md) 和 [0.3.1 审计修复记录](docs/audits/2026-12-23-0.3.1-remediation.md)。

- **能力补齐**：统一校验、点击坐标画布、全局规则作用域、完整选择器编辑；
- **分层解耦**：提取 `activityIds`、`rulePrimarySelectors`、`selectorAst`、`gkdGlobalScope`、`composePanelText`、`blobBytes` 等纯模块；类型与 hooks 归位；
- **架构护栏**：`lib` 禁止 React/ReactDOM，新增 7 条领域边界规则；136 个生产模块、459 条内部依赖，无循环依赖；
- **缺陷修复 F1–F28**：覆盖快照加载竞态、存储失败回退、导入取消、URL 回收、AI POST 重试、ZIP 限额、`preKeys` 映射、选择器 AST、activityIds 前缀匹配、剪贴板回退、反馈预算、更新清单校验、外部链接回退等；
- **遗留风险修复 R1–R12**：覆盖滑动草稿保留/撤销、倒计时显式确认、全局作用域 `partial` 验靶、抽屉把手键盘操作、截图选点幂等提交、日志单调序号、旧 WebView 正则、SSE/content parts、AI 候选与返修上限、原生存储镜像、公告校验、诊断采集预算；
- **UI 细节优化**：统一禁用态、输入框表面层级与聚焦环、次级按钮边框、分段激活项阴影；
- **验证**：TypeScript、74 个测试文件/757 项 Vitest、架构检查、UI 静态护栏、Chromium 74 兼容检查、Vite 构建、Android Release 构建与 APK v1/v2 签名校验通过。

### v0.3.0

- 建立统一校验、点击坐标画布、全局规则组创作、完整选择器可视化编辑能力；
- 引入 Google 风格多预设界面与原生主题/Insets 桥接；
- 补充能力清单、架构约束与审计文档。

### 上游 v0.2.9 / 本项目早期版本

- 项目基于上游 GKD Rule Studio v0.2.9；
- 早期 README 保留快照首页、规则库、测试管理、设置中心、基础 AI 配置和 Android 构建说明；
- 本项目从 v0.3.0 开始独立维护版本线与发布说明。

---

## 常见问题

### 1. 连接 GKD 失败怎么办？

- 确认 GKD 侧边栏的 HTTP 服务已经启动；
- 确认地址和端口正确，常见为 `http://127.0.0.1:8888`；
- 检查系统代理、VPN 或网络切换是否影响本机回环地址；
- 关闭 GKD HTTP 服务后重新启动，再在规则工作室点击连接；
- 确认 GKD 版本不低于 1.13.0。

### 2. 为什么导入规则后 GKD 没反应？

- 确认 GKD 版本不低于 1.13.0；
- 确认规则组已经导入并启用；
- 确认当前 App 版本和快照版本接近；
- 回到规则工作室的静态验靶和测试页查看是否命中；
- 检查活动 ID、类名、文本或资源 ID 是否因 App 更新发生变化。

### 3. 不连接 GKD 可以使用吗？

可以。本地 `snapshot.zip` 或分享链接导入、节点编辑、规则编辑、静态校验、规则库和 AI 候选（需要已配置模型接口）都可以使用。设备快照读取、GKD 内存订阅测试和直接追加到 GKD 本地规则需要连接 GKD 1.13+。

### 4. 支持哪些 GKD 版本？

支持官方 GKD **1.13.0 及以上**。安装包与规则字段以该版本线为基准；更低版本可能不接受 `swipe`、全局规则组或本软件生成的字段组合。

### 5. AI 配置里的 API Key 会去哪里？

API Key 保存在 App 本机存储中，用于向你配置的模型接口发请求。它不会作为规则字段导出，也不应写进规则文件、截图或公开 Issue；使用公共设备时建议使用临时 Key 并定期清理。

### 6. 为什么 AI 生成的规则还要测试？

AI 只能基于当前快照和上下文推断，页面结构、弹窗层级、倒计时和广告容器都可能变化。软件会对候选做 schema、选择器和静态命中检查，但真机触发、活动 ID、点击时机和实际动作仍需要在目标 App 中验证。

### 7. 检查更新失败怎么办？

软件优先读取 GitHub Release 的 `update.json`，直连较慢时尝试配置的镜像地址。也可以直接打开 [GitHub Releases](https://github.com/nilvox/GKD-Studio/releases) 手动下载 APK。更新清单要求 HTTPS 和 64 位 SHA-256 校验。

### 8. 安装时提示签名不一致怎么办？

如果之前安装的是其他来源的 GKD 规则工作室，而签名与本项目不同，Android 会拒绝覆盖安装。请先备份本地规则与配置，再卸载旧版本，最后安装本项目的 APK。之后从本项目 Releases 下载的版本通常可以直接覆盖更新。

### 9. 规则导入 GKD 失败怎么办？

- 检查规则 JSON 是否合法；
- 检查 GKD 版本是否满足 1.13+；
- 检查规则组 key、规则 key、`preKeys` 引用和选择器表达式；
- 回到静态验靶确认规则能命中目标；
- 尽量避免依赖会变化的混淆资源 ID，改用稳定文本、描述或结构关系。

### 10. 滑动规则为什么没有生效？

- 确认动作是 `swipe` 且提供了合法的 `swipeArg`；
- 确认坐标基准和屏幕方向与目标设备一致；
- 检查起止点是否越界、落在系统手势区或不可交互区域；
- 先用静态验靶确认目标节点，再回到真机测试；
- 目标 App 更新后重新截图检查节点变化。

### 11. 为什么复杂多步流程效果不稳定？

多步流程涉及多个页面状态和前置依赖，自动生成能力对连续操作的覆盖有限。建议先拆成单步规则分别验证，再组合成流程；流程草稿过滤后，软件会重建 `preKeys` 索引，仍需人工确认引用顺序。

### 12. 如何做命令行回归验证？

使用 [App 命令行接口](#app-命令行接口) 中的广播命令，例如 `cmd=dom`、`cmd=click` 和 `cmd=eval`；执行结果同时输出到 `logcat` 与 App 私有目录 `files/cli/last_result.txt`。`eval` 仅用于本地调试。

---

## 已知限制与验证状态

- **真机交互未在构建环境中实测**：当前构建环境没有连接真机，自动验证覆盖类型检查、单元/组件测试、架构、UI 护栏、兼容性和构建签名；安装后请人工验证连接 GKD、快照、测试和更新链路；
- **D5 巨型组件拆分仍为技术债**：`AndroidLiteApp.tsx` 仍然较大，已在后端完成部分纯函数和 hooks 解耦，整组件拆分留待后续结构性重构；
- **自动更新下载链路依赖网络**：更新清单和镜像回退逻辑已做校验，实际 GitHub 网络环境仍需用户侧验证；
- **多步复杂流程的自动生成覆盖有限**：建议单步验证后组合；
- **不扫描已安装应用 SDK**：候选引擎基于当前快照节点分析，不枚举设备上的全部应用；
- **规则效果依赖 GKD 和目标 App**：本软件负责制作、验证和交付，不替代 GKD 运行环境。

---

## 参与贡献与相关链接

欢迎提交选择器策略、GKD 兼容修复、真实 App 案例和文档改进。提交公开 Issue 或 PR 前，请移除 API Key、账号信息、未打码截图、个人包名和无关设备信息。

- **本仓库**：[nilvox/GKD-Studio](https://github.com/nilvox/GKD-Studio)
- **下载与发布**：[GitHub Releases](https://github.com/nilvox/GKD-Studio/releases)
- **更新日志**：[CHANGELOG.md](CHANGELOG.md)
- **GKD 官方**：[GKD 搞快点](https://github.com/gkd-kit/gkd)
- **GKD 订阅模板**：[gkd-kit/subscription](https://github.com/gkd-kit/subscription)
- **GKD Discussions**：[gkd-kit discussions](https://github.com/orgs/gkd-kit/discussions)

---

## 开源协议与致谢

本项目采用 [SATA-2.0（Star And Thank Author License）](LICENSE)。你可以使用、修改和分发本项目；按照许可证约定，如果这个工具帮到了你，欢迎给项目点一个 Star，并感谢原作者的开源工作。

- 上游原作者：**[jjjj31](https://github.com/jjjj31)**
- 上游仓库：**[jjjj31/gkd-rule-studio](https://github.com/jjjj31/gkd-rule-studio)**
- 上游版本：**v0.2.9**
- 本项目许可证：**SATA-2.0**，完整文本见 [LICENSE](LICENSE)

感谢上游项目为 GKD 规则可视化创作提供的设计与实现基础；本项目在上游基础上继续独立维护，并将后续改动、问题反馈和发布记录保留在本仓库中。
