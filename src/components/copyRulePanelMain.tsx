/** CopyRulePanel view composition; sections split into independent components. */
import { ModalLayer } from "./ModalLayer";
import { CopyRulePanelProps } from "./copyRulePanelShared";
import { CopyRulePanelHeader } from "./CopyRulePanelHeader";
import { CopyRulePanelScopeSection } from "./CopyRulePanelScopeSection";
import { CopyRulePanelMetaSection } from "./CopyRulePanelMetaSection";
import { CopyRulePanelStepsSection } from "./CopyRulePanelStepsSection";
import { CopyRulePanelAddNodeSection } from "./CopyRulePanelAddNodeSection";
import { CopyRulePanelPreviewSection } from "./CopyRulePanelPreviewSection";
import { CopyRulePanelFooter } from "./CopyRulePanelFooter";
import { CopyRulePanelTriggerPicker } from "./CopyRulePanelTriggerPicker";
import { useCopyRulePanelController } from "./useCopyRulePanelController";

export function CopyRulePanel(props: CopyRulePanelProps) {
  const { snapshot, initialSteps, groupName, onClose, onCopy } = props;
  const controller = useCopyRulePanelController({ snapshot, initialSteps, groupName, onClose, onCopy });
  const { entered, dragging, panelRef, panelStyle, handleProps, bodyScrollRef } = controller;

  return (
    <ModalLayer onEscape={onClose}>
      <div className={"copy-rule-panel-backdrop" + (entered ? " is-open" : "")}>
        <div
          ref={panelRef}
          className={
            "copy-rule-panel" +
            (entered ? " is-open" : "") +
            (dragging ? " is-dragging" : "")
          }
          style={panelStyle}
          role="dialog"
          aria-modal="true"
          aria-labelledby="copy-rule-panel-title"
        >
          <div className="copy-rule-panel-handle" {...handleProps} />
          <CopyRulePanelHeader controller={controller} panel={props} />
          <div className="copy-rule-panel-body" ref={bodyScrollRef}>
            <CopyRulePanelScopeSection controller={controller} />
            <CopyRulePanelMetaSection controller={controller} />
            <CopyRulePanelStepsSection controller={controller} panel={props} />
            <CopyRulePanelAddNodeSection controller={controller} panel={props} />
            <CopyRulePanelPreviewSection controller={controller} />
          </div>
          <CopyRulePanelFooter controller={controller} panel={props} />
          <CopyRulePanelTriggerPicker controller={controller} panel={props} />
        </div>
      </div>
    </ModalLayer>
  );
}
