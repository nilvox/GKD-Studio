import {
  ChevronLeft,
  ChevronRight,
  Plus,
  } from "lucide-react";
import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
  type Modifier,
} from "@dnd-kit/core";
import {
  SortableContext,
  horizontalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  forwardRef,
  useEffect,
  useState,
  type ButtonHTMLAttributes,
  } from "react";


















import {
  formatSwipeSummary,
  resolveSwipeDraftToArg,
} from "../../lib/swipeGuardrails";



















import type { FlowRuleStep } from "../../types/flowDraft";





































export function AndroidFlowStepRail({
  steps,
  activeStepId,
  onSelectStep,
  onAddCurrentStep,
  onReorderStep,
}: {
  steps: FlowRuleStep[];
  activeStepId: string | null;
  onSelectStep: (stepId: string) => void;
  onAddCurrentStep: () => void;
  onReorderStep: (sourceStepId: string, targetStepId: string) => void;
}) {
  const [draggingStepId, setDraggingStepId] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 650,
        tolerance: 14,
      },
    }),
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
  );
  const stepIds = steps.map((step) => step.id);
  const draggingStepIndex = steps.findIndex((step) => step.id === draggingStepId);
  const draggingStep =
    draggingStepIndex >= 0 ? steps[draggingStepIndex] ?? null : null;

  function handleDragStart(event: DragStartEvent): void {
    setDraggingStepId(String(event.active.id));
  }

  function handleDragOver(event: DragOverEvent): void {
    const sourceStepId = String(event.active.id);
    const targetStepId = event.over?.id ? String(event.over.id) : null;
    if (!targetStepId || sourceStepId === targetStepId) return;
    onReorderStep(sourceStepId, targetStepId);
  }

  function handleDragEnd(event: DragEndEvent): void {
    void event;
    setDraggingStepId(null);
  }

  function releaseDragState(): void {
    setDraggingStepId(null);
  }

  useEffect(() => {
    if (!draggingStepId) return;

    const release = () => releaseDragState();
    const releaseTimer = window.setTimeout(release, 8000);
    window.addEventListener("pointerup", release);
    window.addEventListener("touchend", release);
    window.addEventListener("touchcancel", release);
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      window.clearTimeout(releaseTimer);
      window.removeEventListener("pointerup", release);
      window.removeEventListener("touchend", release);
      window.removeEventListener("touchcancel", release);
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", release);
    };
  }, [draggingStepId]);

  useEffect(() => {
    if (draggingStepId && !steps.some((step) => step.id === draggingStepId)) {
      setDraggingStepId(null);
    }
  }, [draggingStepId, steps]);

  const hasSwipeThenClick = steps.some((step, index) => {
    const next = steps[index + 1];
    return Boolean(
      next &&
        step.ruleSettings.action === "swipe" &&
        next.ruleSettings.action !== "swipe",
    );
  });

  return (
    <section className="android-flow-rail" aria-label="流程步骤">
      <DndContext
        collisionDetection={closestCenter}
        modifiers={[restrictDragToHorizontalAxis]}
        sensors={sensors}
        onDragCancel={releaseDragState}
        onDragEnd={handleDragEnd}
        onDragOver={handleDragOver}
        onDragStart={handleDragStart}
      >
        <SortableContext items={stepIds} strategy={horizontalListSortingStrategy}>
          <div className="android-flow-rail-body">
            <div className="android-flow-rail-scroll">
              {steps.map((step, index) => (
                <AndroidSortableFlowChip
                  key={step.id}
                  dragging={step.id === draggingStepId}
                  index={index}
                  selected={step.id === activeStepId}
                  step={step}
                  onSelect={onSelectStep}
                />
              ))}
            </div>
            <button
              aria-label="添加当前快照为步骤"
              className="android-flow-chip android-flow-chip-add"
              type="button"
              onClick={onAddCurrentStep}
            >
              <Plus size={16} />
            </button>
          </div>
        </SortableContext>
        <DragOverlay
          className="android-drag-overlay"
          dropAnimation={null}
          modifiers={[restrictDragToHorizontalAxis]}
        >
          {draggingStep ? (
            <FlowStepChipContent
              className="android-flow-chip android-flow-chip-dragging"
              index={draggingStepIndex}
              step={draggingStep}
            />
          ) : null}
        </DragOverlay>
      </DndContext>
      {hasSwipeThenClick && (
        <p className="gkd-flow-delay-hint">
          前一步为滑动动作，若动画切换较慢建议给后一步设置适当 actionDelay
        </p>
      )}
    </section>
  );
}

function AndroidSortableFlowChip({
  step,
  index,
  selected,
  dragging,
  onSelect,
}: {
  step: FlowRuleStep;
  index: number;
  selected: boolean;
  dragging: boolean;
  onSelect: (stepId: string) => void;
}) {
    const {
      attributes,
      listeners,
      setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: step.id,
    transition: {
      duration: 170,
      easing: "cubic-bezier(0.16, 1, 0.3, 1)",
    },
  });
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <FlowStepChipContent
      ref={setNodeRef}
      className={[
        "android-flow-chip",
        selected ? "android-flow-chip-active" : "",
        isDragging || dragging ? "android-flow-chip-source-dragging" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      index={index}
      dragAttributes={attributes}
      dragListeners={listeners}
      step={step}
      style={style}
      onClick={() => onSelect(step.id)}
    />
  );
}

const FlowStepChipContent = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    step: FlowRuleStep;
    index: number;
    dragAttributes?: DraggableAttributes;
    dragListeners?: DraggableSyntheticListeners;
  }
>(function FlowStepChipContent(
  { step, index, className, dragAttributes, dragListeners, ...props },
  ref,
) {
  const actionBadge = formatFlowStepActionBadge(step);
  return (
    <button
      ref={ref}
      className={className}
      type="button"
      {...dragAttributes}
      {...dragListeners}
      {...props}
    >
      <strong className="android-flow-chip-handle">
        {index + 1}
      </strong>
      <span>{flowStepDisplayTitle(step, index)}</span>
      <span
        className={`gkd-action-badge${
          actionBadge.isSwipe ? " is-swipe" : ""
        }`}
      >
        {actionBadge.label}
      </span>
      {step.preKeys && step.preKeys.length > 0 && (
        <span className="status-badge neutral">{step.preKeys.length}前</span>
      )}
      {step.selectedCandidate ? (
        <>
          <span className="status-badge success">已选</span>
          <em>{step.selectedCandidate.risk.finalScore}</em>
        </>
      ) : (
        <span className="status-badge muted">待选</span>
      )}
    </button>
  );
});

function formatFlowStepActionBadge(step: FlowRuleStep): {
  label: string;
  isSwipe: boolean;
} {
  if (step.ruleSettings.action !== "swipe") {
    return { label: "点击", isSwipe: false };
  }
  const resolved = resolveSwipeDraftToArg(step.ruleSettings.swipeDraft);
  if (!resolved.ok) {
    return { label: "滑动 · 轨迹待修正", isSwipe: true };
  }
  return {
    label: `滑动 · ${formatSwipeSummary(resolved.swipeArg)}`,
    isSwipe: true,
  };
}

const restrictDragToHorizontalAxis: Modifier = ({ transform }) => ({
  ...transform,
  y: 0,
});

export function AndroidFlowCanvasNav({
  activeSnapshotIndex,
  snapshotCount,
  onPrevious,
  onNext,
}: {
  activeSnapshotIndex: number;
  snapshotCount: number;
  onPrevious: () => void;
  onNext: () => void;
}) {
  const index = activeSnapshotIndex >= 0 ? activeSnapshotIndex : 0;

  return (
    <div className="android-flow-canvas-nav" aria-label="流程快照切换">
      <button
        aria-label="上一张快照"
        disabled={snapshotCount <= 1 || activeSnapshotIndex <= 0}
        type="button"
        onClick={onPrevious}
      >
        <ChevronLeft size={18} />
      </button>
      <span>
        {snapshotCount > 0 ? `${index + 1}/${snapshotCount}` : "0/0"}
      </span>
      <button
        aria-label="下一张快照"
        disabled={
          snapshotCount <= 1 ||
          activeSnapshotIndex < 0 ||
          activeSnapshotIndex >= snapshotCount - 1
        }
        type="button"
        onClick={onNext}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}

export function flowStepDisplayTitle(step: FlowRuleStep, index: number): string {
  return step.title.trim() || `步骤 ${index + 1}`;
}

export function FlowProgress({ steps }: { steps: FlowRuleStep[] }) {
  if (steps.length === 0) return null;
  const doneCount = steps.filter((step) => step.selectedCandidate).length;
  const missing = steps
    .map((step, index) => (step.selectedCandidate ? null : index + 1))
    .filter((index): index is number => index !== null);
  return (
    <div className="android-flow-progress">
      <span>
        完成 {doneCount} / {steps.length} 步
      </span>
      {missing.length > 0 && (
        <span className="android-flow-progress-missing">
          未选候选:步骤 {missing.join("、")} 将被跳过
        </span>
      )}
    </div>
  );
}

export function FlowStepPreKeysEditor({
  steps,
  activeStep,
  activeStepIndex,
  onUpdateStep,
}: {
  steps: FlowRuleStep[];
  activeStep: FlowRuleStep;
  activeStepIndex: number;
  onUpdateStep: (stepId: string, patch: Partial<FlowRuleStep>) => void;
}) {
  const currentPreKeys = activeStep.preKeys ?? null;
  return (
    <div className="android-flow-editor-prekeys">
      <div className="android-flow-editor-prekeys-label">
        <strong>前置步骤(默认依赖前面所有步)</strong>
        <span>勾选哪些步触发后本步才会跑。不勾 = 默认线性全串。</span>
      </div>
      <div className="android-flow-editor-prekeys-list">
        {steps.slice(0, activeStepIndex).map((other, idx) => {
          const otherKey = idx + 1;
          const checked = currentPreKeys?.includes(otherKey) ?? false;
          return (
            <label key={other.id} className="android-flow-editor-prekeys-row">
              <input
                type="checkbox"
                checked={checked}
                onChange={(event) => {
                  const existing = activeStep.preKeys
                    ? [...activeStep.preKeys]
                    : steps
                        .slice(0, activeStepIndex)
                        .map((_, previousIndex) => previousIndex + 1);
                  const next = event.target.checked
                    ? Array.from(new Set([...existing, otherKey])).sort(
                        (a, b) => a - b,
                      )
                    : existing.filter((key) => key !== otherKey);
                  onUpdateStep(activeStep.id, { preKeys: next });
                }}
              />
              <span>
                {otherKey}. {flowStepDisplayTitle(other, idx)}
              </span>
            </label>
          );
        })}
      </div>
      <button
        className="android-button"
        type="button"
        onClick={() => onUpdateStep(activeStep.id, { preKeys: undefined })}
      >
        恢复默认(线性全串)
      </button>
    </div>
  );
}
