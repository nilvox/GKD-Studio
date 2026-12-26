/** Split from gkdRuleValidation.ts — behavior preserved; public API is re-exported by ./gkdRuleValidation. */
export type GkdRuleValidationCode =
  | "missing"
  | "type"
  | "value"
  | "selector-syntax"
  | "unknown-field";

export interface GkdRuleValidationIssue {
  path: string;
  message: string;
  code: GkdRuleValidationCode;
}

export interface GkdRuleValidationOptions {
  /** AI 输出使用严格模式：未知字段直接拒绝。导入外部订阅时允许保留未知字段。 */
  strict?: boolean;
  /** 是否调用本地 selector 解析器检查语法。 */
  validateSelectors?: boolean;
  /** 订阅级校验时传入全局规则组 key 集合，用于检查 scopeKeys 引用。 */
  groupKeys?: ReadonlySet<number>;
  /** 订阅级校验时传入组 key -> 组内规则 key，用于检查 preKeys/共享 key 引用。 */
  ruleKeysByGroup?: ReadonlyMap<number, ReadonlySet<number>>;
  /** 组 key -> scopeKeys 列表，用于按 scopeKeys 闭包检查跨组引用与成环。 */
  scopeKeysByGroup?: ReadonlyMap<number, readonly number[]>;
  /** 组 key -> (规则 key -> preKeys)，用于跨组 preKeys 成环检测。 */
  preKeysByGroup?: ReadonlyMap<number, ReadonlyMap<number, readonly number[]>>;
  /** 订阅库解析阶段允许引用当前组之外的规则 key（仍检查自引用/环）。 */
  allowExternalReferences?: boolean;
}

export interface GkdRuleValidationResult {
  valid: boolean;
  issues: GkdRuleValidationIssue[];
}

export interface ValidationContext {
  strict: boolean;
  validateSelectors: boolean;
  issues: GkdRuleValidationIssue[];
  groupKeys?: ReadonlySet<number>;
  ruleKeysByGroup?: ReadonlyMap<number, ReadonlySet<number>>;
  scopeKeysByGroup?: ReadonlyMap<number, readonly number[]>;
  preKeysByGroup?: ReadonlyMap<number, ReadonlyMap<number, readonly number[]>>;
  allowExternalReferences?: boolean;
}

export interface GroupInheritedFields {
  action?: string;
  swipeArg?: unknown;
  position?: unknown;
}
