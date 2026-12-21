import { useEffect, useMemo, useState } from "react";
import { Check, ChevronUp, Copy, Eye, X } from "lucide-react";
import { ModalLayer } from "./ModalLayer";
import {
  CANDIDATE_FILTER_OPTIONS,
  countCandidateFilters,
  filterCandidates,
  type CandidateFilterCategory,
} from "../lib/candidateFilter";
import { RULE_ACTION_NAMES } from "../data/ruleSettings";
import { formatSwipeSummary } from "../lib/swipeGuardrails";
import type { SelectorCandidate } from "../types/ruleDraft";
import "../styles/workspace-google.css";
import { useSheetResize } from "../lib/useSheetResize";

export interface CandidateDrawerProps {
  open: boolean;
  candidates: SelectorCandidate[];
  selectedId: string | null;
  onSelect: (candidate: SelectorCandidate) => void;
  onPreview?: (candidate: SelectorCandidate) => void;
  onCompose?: (candidate: SelectorCandidate) => void;
  onClose: () => void;
}

const STRATEGY_LABELS: Record<SelectorCandidate["strategyName"], string> = {
  stableResourceSemantic: "稳定资源 + 跳过语义",
  exactVid: "控件 vid 定位",
  exactId: "完整 id 定位",
  exactDesc: "无障碍描述定位",
  typePlusExactAttr: "控件类型收窄",
  exactTextWithContext: "上下文保护短文本",
  textSkipGuarded: "开屏跳过按钮",
  clickableAncestorText: "角标改点可点容器",
  clickParentDirectChildText: "点击可点父节点",
  clickParentByChildIdVid: "子控件定位父点击",
  simpleSiblingCancelVsCTA: "旁边按钮确认位置",
  simpleContextRelation: "同层提示确认位置",
  ambiguousTargetNarrowing: "多命中自动收窄",
  imageCloseButton: "图片关闭按钮",
  structuralTargetFallback: "匿名控件结构定位",
  adContainerSkipFallback: "广告容器内跳过兜底",
  clickableAncestorFallback: "可点击父区域兜底",
  visibleNodeFallback: "可见节点兜底",
  negativeActionVariantUnion: "否定动作变体合并",
};

function formatRiskBadge(level: SelectorCandidate["risk"]["level"]): {
  label: string;
  tone: "tone-primary" | "tone-warn" | "tone-bad";
} {
  if (level === "low") return { label: "低风险", tone: "tone-primary" };
  if (level === "medium") return { label: "中风险", tone: "tone-warn" };
  return { label: "高风险", tone: "tone-bad" };
}

export function formatActionLabel(candidate: SelectorCandidate): string {
  const action = candidate.actionPlan.action ?? candidate.rule.action;
  const swipeArg = candidate.actionPlan.swipeArg ?? candidate.rule.swipeArg;
  if (action === "swipe" || swipeArg) {
    return `滑动（${swipeArg ? formatSwipeSummary(swipeArg) : "缺少轨迹"}）`;
  }
  if (!action) return "默认点击";
  return RULE_ACTION_NAMES[action] ?? action;
}

export function CandidateDrawer({
  open,
  candidates,
  selectedId,
  onSelect,
  onPreview,
  onCompose,
  onClose,
}: CandidateDrawerProps) {
  const [filter, setFilter] = useState<CandidateFilterCategory>("all");
  const [collapsed, setCollapsed] = useState(false);
  const { panelRef, panelStyle, handleProps, dragging } = useSheetResize(open);

  useEffect(() => {
    if (!open) return;
    setCollapsed(false);
    setFilter("all");
  }, [open]);

  useEffect(() => {
    // 用户把把手拖高时恢复正常抽屉高度并交还给 useSheetResize。
    if (dragging && collapsed) setCollapsed(false);
  }, [dragging, collapsed]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (collapsed) {
          setCollapsed(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose, collapsed]);

  const counts = useMemo(() => countCandidateFilters(candidates), [candidates]);
  const filteredCandidates = useMemo(
    () => filterCandidates(candidates, filter),
    [candidates, filter],
  );
  const indexMap = useMemo(() => {
    const map = new Map<string, number>();
    candidates.forEach((item, idx) => {
      map.set(item.id, idx + 1);
    });
    return map;
  }, [candidates]);

  if (!open) return null;

  const collapsedHeight =
    typeof window === "undefined"
      ? undefined
      : Math.round(window.innerHeight * 0.36);
  const resolvedPanelStyle = {
    ...panelStyle,
    ...(collapsed && collapsedHeight ? { height: collapsedHeight } : {}),
    transition: dragging ? "none" : "height 180ms ease",
  };

  return (
    <ModalLayer>
    <div
      className={`gkd-sheet-backdrop${collapsed ? " is-preview-collapsed" : ""}`}
      role="presentation"
      onClick={onClose}
    >
      <section
        ref={panelRef}
        style={resolvedPanelStyle}
        aria-label="全部规则候选"
        aria-modal="true"
        className={`gkd-sheet-panel gkd-candidate-drawer${collapsed ? " is-preview-collapsed" : ""}`}
        role="dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="gkd-sheet-handle sheet-resize-handle"
          aria-hidden="true"
          {...handleProps}
        />
        <div
          className="gkd-sheet-head gkd-candidate-drawer-head"
          onClick={collapsed ? () => setCollapsed(false) : undefined}
        >
          <h2>全部规则候选（{candidates.length}）</h2>
          <div className="gkd-candidate-drawer-head-actions">
            {collapsed && (
              <button
                aria-label="展开全部候选"
                className="android-button gkd-candidate-drawer-expand"
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setCollapsed(false);
                }}
              >
                <ChevronUp size={15} />
                <span>展开</span>
              </button>
            )}
            <button
              aria-label="关闭全部候选"
              className="android-icon-button"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onClose();
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div
          aria-label="候选筛选分类"
          className="gkd-filter-tabs"
          role="tablist"
        >
          {CANDIDATE_FILTER_OPTIONS.map((option) => {
            const active = filter === option.id;
            const count = counts[option.id];
            return (
              <button
                key={option.id}
                aria-selected={active}
                className={`gkd-filter-pill${active ? " active" : ""}`}
                role="tab"
                type="button"
                onClick={() => setFilter(option.id)}
              >
                {option.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="gkd-drawer-cand-list">
          {filteredCandidates.length === 0 ? (
            <div className="gkd-drawer-empty">
              当前分类暂无候选规则，可切换「全部」查看全部 {candidates.length} 条候选
            </div>
          ) : (
            filteredCandidates.map((candidate) => {
              const originalIndex = indexMap.get(candidate.id) ?? 1;
              const isSelected = candidate.id === selectedId;
              const risk = formatRiskBadge(candidate.risk.level);
              const strategyLabel =
                STRATEGY_LABELS[candidate.strategyName] ?? candidate.title;
              const selectorCode = candidate.rule.matches.join("\n&& ");
              const hasFastQuery = Boolean(candidate.rule.fastQuery);
              const hitCount = candidate.validation.hitCount;

              return (
                <article
                  key={candidate.id}
                  className={`gkd-drawer-cand-item${isSelected ? " active" : ""}`}
                >
                  <div className="gkd-drawer-cand-head">
                    <div className="gkd-drawer-cand-title">
                      <span className="gkd-drawer-cand-idx">#{originalIndex}</span>
                      <strong>{strategyLabel}</strong>
                    </div>
                    {isSelected && (
                      <span className="gkd-drawer-chip tone-primary">
                        <Check size={12} />
                        当前已选
                      </span>
                    )}
                  </div>

                  <div className="gkd-drawer-chips">
                    <span
                      className={`gkd-drawer-chip ${
                        hitCount === 1 ? "tone-good" : "tone-warn"
                      }`}
                    >
                      {hitCount === 1 ? "唯一命中 1" : `命中 ${hitCount}`}
                    </span>
                    <span className={`gkd-drawer-chip ${risk.tone}`}>
                      {risk.label} · {candidate.risk.finalScore}
                    </span>
                    <span className="gkd-drawer-chip">
                      {formatActionLabel(candidate)}
                    </span>
                    {hasFastQuery && (
                      <span className="gkd-drawer-chip">fastQuery</span>
                    )}
                  </div>

                  <pre className="gkd-drawer-selector-box">
                    <code>{selectorCode || "(空选择器)"}</code>
                  </pre>

                  <div className="gkd-drawer-cand-actions">
                    {onPreview && (
                      <button
                        className="android-button"
                        type="button"
                        onClick={() => {
                          onPreview(candidate);
                          setCollapsed(true);
                        }}
                      >
                        <Eye size={14} />
                        <span>预览命中</span>
                      </button>
                    )}
                    {onCompose && (
                      <button
                        className="android-button"
                        type="button"
                        onClick={() => onCompose(candidate)}
                      >
                        <Copy size={14} />
                        <span>组装并复制</span>
                      </button>
                    )}
                    <button
                      className="android-button android-button-primary"
                      type="button"
                      onClick={() => onSelect(candidate)}
                    >
                      <Check size={14} />
                      <span>选用此候选</span>
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
    </ModalLayer>
  );
}
