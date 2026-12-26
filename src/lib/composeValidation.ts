import type { SelectorValidation } from "../types/ruleDraft";

/** 只在当前快照明确不满足或非法时阻止复制；partial 仅表示部分条件无法确认。 */
export function blocksRuleCopy(status: SelectorValidation["status"] | undefined): boolean {
  return status === "unsatisfied" || status === "invalid";
}

export function isPartialValidation(status: SelectorValidation["status"] | undefined): boolean {
  return status === "partial";
}
