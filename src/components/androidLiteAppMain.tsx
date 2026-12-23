/** Split from AndroidLiteApp.tsx — behavior preserved; public API is re-exported by ./AndroidLiteApp. */
import { useAndroidLiteController } from "./useAndroidLiteController";
import { AndroidShellView } from "./AndroidShellView";

export function AndroidLiteApp() {
  const viewProps = useAndroidLiteController();
  return <AndroidShellView {...viewProps} />;
}
