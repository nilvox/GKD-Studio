import { useEffect } from "react";
import { BookOpen, ListChecks, Settings, Smartphone, Star, X } from "lucide-react";
import { useSheetResize } from "../../lib/useSheetResize";
import { ModalLayer } from "../ModalLayer";

const USAGE_GUIDE_STEPS = [
  { icon: Smartphone, title: "1. 连接 GKD", body: "首页填写 GKD 的 HTTP 服务地址（例如 127.0.0.1:8888），点连接后等待设备快照列表出现。" },
  { icon: ListChecks, title: "2. 选择快照", body: "在「设备快照」里勾选一条；点「打开工作区（单步）」进入画布。多选后可以打开多步流程。" },
  { icon: BookOpen, title: "3. 选点与候选", body: "在截图上点要操作的控件，右侧会生成候选 selector。可以组装单步规则，也可以查看全部候选。" },
  { icon: Star, title: "4. 测试与复制", body: "组装面板里可复制规则、推入测试；测试记录在「测试」页。规则确认后再导入 GKD。" },
  { icon: Settings, title: "5. 外观与设置", body: "设置里可切换主题、字号、AI 配置和 GKD 支持能力速查。" },
];

export function UsageGuideSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { panelRef, panelStyle, handleProps } = useSheetResize(open);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <ModalLayer>
    <div className="gkd-sheet-backdrop" role="presentation" onClick={onClose}>
      <section
        ref={panelRef}
        style={panelStyle}
        aria-label="使用说明"
        aria-modal="true"
        className="gkd-sheet-panel usage-guide-sheet"
        role="dialog"
        onClick={(event) => event.stopPropagation()}
      >
        <div
          className="gkd-sheet-handle sheet-resize-handle"
          aria-hidden="true"
          {...handleProps}
        />
        <div className="gkd-sheet-head">
          <div>
            <h2>使用说明</h2>
            <p>从连接 GKD 到生成并测试规则</p>
          </div>
          <button aria-label="关闭使用说明" className="android-icon-button" type="button" onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <div className="usage-guide-list">
          {USAGE_GUIDE_STEPS.map(({ icon: Icon, title, body }) => (
            <div className="usage-guide-step" key={title}>
              <span className="usage-guide-icon" aria-hidden="true"><Icon size={18} /></span>
              <div>
                <strong>{title}</strong>
                <p>{body}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="usage-guide-foot">
          提示：截图和节点数据只在本机处理；复制规则后请先在 GKD 中测试，确认无误再导入。
        </p>
      </section>
    </div>
    </ModalLayer>
  );
}
