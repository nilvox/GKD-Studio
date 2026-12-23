/** Split from helpPrompt.ts — behavior preserved; public API is re-exported by ./helpPrompt. */
export const HOT_AREA_OR_MASK_RE =
  /(?:shade|mask|hot_?area|click_?area|ad_?click|splash_?click|click_?group)/i;

export const FULLSCREEN_MASK_AREA_THRESHOLD = 0.85;

export const GKD_RULE_HARD_RULES = [
  "硬规则（违反任一条都视为无效输出）：",
  "- 第一条候选（candidate-a）必须命中 pickedNode 本身、与它矩形重合的视觉摞，或它的安全 clickable 父容器；禁止用同屏标题、兄弟 CTA、无关关闭图标代替目标。",
  "- 属性名和值必须原样照抄节点树：树里写 id=... 就用 [id=\"...\"]；树里写 vid=... 才用 [vid=\"...\"]。不要把 id 的包名前缀去掉改成 vid。",
  "- 本任务只允许使用材料中出现的 selector 属性：id、vid、text、desc、clickable、visibleToUser、childCount、index、depth、width、height（width/height 仅作次级尺寸过滤）。禁止 [bounds=...]、[class=...] 以及 [left=...]/[top=...]/[right=...]/[bottom=...] 固定像素坐标；控件类名只能作为类型前缀。",
  "- 点击目标：如果文字节点的 clickable=false，而父/祖先有安全 clickable=true 容器（面积占比 <= 15% 且非遮罩/热区/正向 CTA），优先写 @[clickable=true] > [text=\"...\"]，或直接选安全可点击父容器；若外层仅是大面积容器或广告热区，严禁 @ 抬升，必须改用 action: \"clickCenter\"。",
  "- 如果写成 Parent > Child，且 Parent 是安全 clickable=true、Child 是 clickable=false，必须在 Parent 前加 @；没有 @ 时点击目标是 Child。",
  "- > 只匹配直接子节点；文字在孙节点时，用 @[clickable=true] > * > [text=\"...\"] 或 @[clickable=true] [text=\"...\"]（空格后代），不要盲写 > 导致 0 命中。",
  "- 同框挂多个文本/描述锚点时，禁止把两个 [text=...]/[desc=...] 用连续空格写进同一条 selector（例如 A [text=\"文案1\"] [text=\"文案2\"] 表示后者是前者的子孙，几乎必 0 命中）；请拆成 matches 多段数组（前几条写上下文锚点如 [\"[text=\\\"...\\\"]\", ...]，最后一条写点击目标如 \"@ImageView[width<120 && height<120]\"），或用兄弟关系 +。",
  "- 正向 CTA（下载/安装/打开/查看详情/立即购买等）只能作为上下文锚点，不能作为点击目标；如果 selector 的唯一命中是正向 CTA，action 必须是 back 或 none，不能 click/clickCenter。",
  "- 禁止用 [left=...]/[top=...]/[right=...]/[bottom=...] 等固定屏幕像素坐标定位控件（不同设备分辨率会失效）；当控件无 id/vid/text/desc 时，必须用弹窗内的稳定业务文案做前置锚点，若 clickable=false 则配 action: \"clickCenter\"。",
  "- 几何属性（width/height）只能作为已有 text/id/vid/desc 锚点之后的次级过滤；不要单独用 [clickable=true][width=...][height=...] 作为主选择器。",
  "- fastQuery: true 严苛约束：仅当规则中每条 selector 最右侧匹配单元都包含精确 id/vid 或非正则 text，且 id/vid/text 必须位于最右侧节点首个独立 [...] 中，不与其它属性用 && 混写（如 [vid=\"x\"][clickable=true] 支持，但 [clickable=true][vid=\"x\"] 和 [vid=\"x\" && clickable=true] 均不支持 fastQuery），且目标不在 WebView 内时才开启；纯 desc、无字图标、纯类名/宽高结构、或最右侧节点无 id/vid/text（如 [text=\"广告\"] + @ImageView）必须省略 fastQuery 或设为 false。",
  "- 严禁默认添加 actionDelay；测试版 A/B 默认立即点击，仅在倒计时刚出现不可点或已触发未关闭时，才在测试版 C 按需测试 actionDelay。",
  "- 多分支请用 anyMatches 数组；不要把顶层逗号写进单条 selector。",
  "- 输出要短：summary 和 risk 各不超过 1 句话；默认 3 个候选，不要为了凑数输出第 4 个；接近长度限制时优先保证 JSON 完整闭合。",
];

export const GKD_RULE_DIAGNOSIS_STEPS = [
  "5 步规则排查思路（按顺序完成后再落笔）：",
  "1. 查 clickable 与安全可点击父容器：锁定 pickedNode/视觉摞；不可点击时向上找安全 clickable=true 父容器（过滤面积 > 15%、shade/mask/hotArea/click_area/ad_click/splash_click/click_group 及正向 CTA），用 @ 抬升；若外层仅为大面积容器或广告热区，严禁 @ 抬升，改用 action: \"clickCenter\"。",
  "2. 查同屏冲突与全屏遮罩：核对是否存在同屏同名 text / 同 desc / 同 vid / 同 id 冲突节点及面积 > 85% 的全屏遮罩层；若有冲突必须补充兄弟/祖先/弹窗业务文案锚点收窄，禁止裸写冲突属性。",
  "3. 选稳定锚点并避坑：严禁写死倒计时数字（改用 text^=/text$=）、严禁写死 left/top/right/bottom 坐标、严禁写死带动态数字/匿名后缀的 activityId、严禁点击正向 CTA。",
  "4. 决策 action / fastQuery / actionDelay：严禁默认加 actionDelay；严禁对纯 desc、无字图标、WebView 或最右侧节点无 id/vid/text 的规则开 fastQuery: true；仅不可点且无安全父容器/WebView 自绘时设 action: \"clickCenter\"。",
  "5. 对照真实节点树自检：逐条确认 id/vid 真实存在且未混用、父子 > 与后代层级准确、@ 指向安全可点击节点、JSON5 字段类型合法完整。",
];

export const GKD_RULE_CONTRAST_EXAMPLES = [
  "高频错误对照（只学写法，不要照抄示例里的值）：",
  "- 树里是 #8 Button id=com.demo:id/tv_cancel text=\"取消\"：写 [id=\"com.demo:id/tv_cancel\"]，不要写 [vid=\"tv_cancel\"]。",
  "- 目标是 #13 LinearLayout clickable=true，文字在 #15 TextView clickable=false：写 @[clickable=true] > [text=\"不感兴趣\"]，不要只写 [text=\"不感兴趣\"]。",
  "- 弹窗右上角无字无 ID 关闭图标：写 matches: ['[text=\"跳转微信\"]', 'FrameLayout > @ImageView[width<120 && height<120]'] 并设 action: \"clickCenter\"（且不开 fastQuery）；不要写 [left=...][top=...] 像素坐标，也不要用连续空格串联两个平行 [text=...] 节点。",
  "- 树里只给 bounds=...：不要写 [bounds=...]；用 text/id/vid/desc，几何属性（width/height）只做次级过滤。",
];

export const GKD_RULE_SELF_CHECK = [
  "输出前自检（在内部完成，不要输出自检过程）：",
  "1. 每个 [vid=...] 对应的节点行真的有 vid= 吗？只有 id= 的必须写 [id=...]。",
  "2. selector 里有没有 bounds/class 或硬编码 left=/top=/right=/bottom= 像素坐标？有没有把两个平行 [text=...] 用空格串联？",
  "3. 第一条候选是否命中 pickedNode 本身、视觉摞或安全 clickable 父容器？有没有误抬升到大面积/热区遮罩，或跳到同屏标题、兄弟 CTA、无关关闭图标？",
  "4. 如果用了 Parent > Child，Parent 安全 clickable 且 Child 不可点击，Parent 前有没有 @？",
  "5. > 是否只用于直接子节点？文字在孙节点时有没有用 > * > 或空格后代？",
  "6. 最终点击节点是安全 clickable=true 吗？不可点且无安全父容器时是否设置了 action: \"clickCenter\"？",
  "7. 纯 desc / 无字图标 / WebView / 最右侧无 id/vid/text 的规则是否已关闭或省略 fastQuery？是否避免了无故默认加 actionDelay？",
  "8. 有没有把正向 CTA 当成点击目标？多分支是否放进了 anyMatches，而不是单条 selector 的顶层逗号？",
  "9. 只输出一个 json5 代码块，candidates 2-4 个。",
];

/** 滑动模式下替代点击专属硬规则/排查的滑动专属提示（避免 clickCenter / @ 抬升污染）。 */
export const SWIPE_RULE_HARD_RULES = [
  "滑动规则硬规则（GKD v1.13+）：",
  '- 必须显式写 action: "swipe" 且不混带 position；swipeArg 必须提供 start/end 与正整数 duration（翻页 180~350ms、卡片侧滑 120~250ms）。',
  "- swipeArg.start/end 横轴（left/right/x）与纵轴（top/bottom/y）各至少填 1 个，严禁任何 null 键；坐标表达式仅允许 left/top/right/bottom/width/height/screenWidth/screenHeight/random 这 9 个变量 + 四则运算 + 圆括号 + 单前缀。",
  "- 严禁使用 ^ / **、任何函数（min/max/clamp/round）、.5 / 2. 残缺小数、隐式乘法与写死的绝对像素常量。",
  "- 触发节点只用于识别何时触发，不需要 clickable=true；不要为了可点击强行用 @ 抬升至外层容器，也不要把动作改写为 clickCenter。",
  "- 选择器必须带 [visibleToUser=true]，并设 actionDelay + actionCd 防连滑（信息流 actionDelay: 200、actionCd: 1200，且不设 actionMaximum: 1）。",
];

export const SWIPE_RULE_SELF_CHECK = [
  "输出前自检（在内部完成，不要输出自检过程）：",
  '1. 每条滑动规则是否显式 action: "swipe"、带 swipeArg，且不含 position？',
  "2. swipeArg.start/end 是否横纵轴齐全、没有 null 键、duration 为正整数？",
  "3. 坐标表达式是否只用了 9 个变量与四则运算，没有 ^、函数或写死像素？",
  "4. 选择器是否带 [visibleToUser=true]，并设置了 actionCd/actionDelay 防狂滑？",
  "5. 只输出一个 json5 代码块，candidates 2-4 个。",
];

export const SWIPE_FEW_SHOT_LINES = [
  "滑动历史范例（只学习滑动字段结构与防连滑思路，appId/selector 不可照抄）：",
  '- 短视频按屏幕中轴上滑：matches: ["[text=\\"广告\\"][visibleToUser=true]"]；action: "swipe"；swipeArg: { start: { x: "screenWidth * 0.5", y: "screenHeight * 0.72" }, end: { x: "screenWidth * 0.5", y: "screenHeight * 0.28" }, duration: 280 }；actionDelay: 200；actionCd: 1200。',
  '- 广告卡片按节点右滑关闭：matches: ["[text=\\"广告\\"][visibleToUser=true]"]；action: "swipe"；swipeArg: { start: { left: "width * 0.18", top: "height * 0.5" }, end: { left: "width * 0.82", top: "height * 0.5" }, duration: 200 }；actionDelay: 300；actionCd: 1200。',
];
