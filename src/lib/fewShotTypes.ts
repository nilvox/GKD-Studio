/** Split from fewShotRetrieval.ts — behavior preserved; public API is re-exported by ./fewShotRetrieval. */
export interface FewShotTarget {
  id: number;
  name: string;
  vid: string | null;
  text: string | null;
  desc: string | null;
  clickable: boolean;
  childCount: number | null;
  depth: number | null;
  bounds: number[];
}

export interface FewShotNodeBrief {
  id: number;
  name: string;
  vid: string | null;
  text: string | null;
  desc: string | null;
  clickable: boolean;
  visible: boolean;
  anchorWords?: string[];
}

export interface FewShotContext {
  ancestors: FewShotNodeBrief[];
  siblings: FewShotNodeBrief[];
  anchors: FewShotNodeBrief[];
  targetPath: string;
}

export interface FewShotRecord {
  id: string;
  appId: string;
  appName: string;
  groupName: string | null;
  selector: string;
  selectorShape: {
    kind: string;
    hasAt: boolean;
    hasUnion: boolean;
    hasHierarchy: boolean;
    hasSibling: boolean;
    attrs: string[];
  };
  target: FewShotTarget;
  context: FewShotContext;
  features: string[];
}

export interface FewShotQuery {
  target: FewShotTarget;
  context: FewShotContext;
  features: string[];
}

export interface FewShotHit {
  record: FewShotRecord;
  score: number;
}

/** 与清洗脚本保持一致的语义锚点词表。 */
export const ANCHOR_WORDS = [
  "广告", "跳过", "关闭", "取消", "跳过广告", "跳过此广告", "关闭广告",
  "下次", "暂不", "以后再说", "稍后", "忽略", "残忍拒绝", "不感兴趣",
  "权限", "通知", "定位", "更新", "升级", "公告", "提示", "评分", "评价",
  "推荐", "反馈", "领取", "打开", "下载", "安装",
];

export const TOKEN_WEIGHTS: Array<[RegExp, number]> = [
  [/^anchor:/, 1.6],
  [/^cls:/, 1.2],
  [/^vid:/, 1.2],
  [/^kind:/, 0.9],
  [/^attr:/, 0.7],
  [/^op:/, 0.6],
  [/^txt:/, 0.5],
  [/^desc:/, 0.5],
  [/^click:/, 0.5],
  [/^cc:/, 0.4],
  [/^depth:/, 0.3],
];

export const SYSTEM_GENERIC_ID_PREFIX = /^android:id\//i;

export const BARE_SINGLE_TEXT_OR_DESC_RE = /^\[(?:text|desc)\s*=\s*"[^"]+"\]$/;

export const RESOURCE_ID_SELECTOR_RE = /\[(?:vid|id)\s*(?:=|\^=|\$=|\*=)/;

export const CONTEXT_RELATION_SELECTOR_RE = /\s(?:>|<|\+|-)\d*|\s(?:<<|>>)\d*/;
