/** Split from selectorStrategies.ts — behavior preserved; public API is re-exported by ./selectorStrategies. */

export { narrowingTargetSelectors, relaxedUpperBound, structuralTargetSelectorWithoutSize, structuralTargetSelector, narrowingContextSelector, narrowScore, selectorHitCount, planHitsExactly, isWholeScreenAncestor, singleSeed, addVisibleToUser, ensureSwipeVisibleToUser, findContextTextNode } from "./selectorStrategyNarrowingShared";
export { ambiguousTargetNarrowing, narrowByDescendant, collectVisibleDescendants, narrowByAncestor, narrowBySibling, narrowByParent } from "./selectorStrategyNarrowingFlow";
export { imageCloseButton, structuralTargetFallback } from "./selectorStrategyImageFallback";
