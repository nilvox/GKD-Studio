import { describe, expect, it } from "vitest";
import { AndroidLiteApp } from "./AndroidLiteApp";
import { AndroidShellView } from "./AndroidShellView";
import { createAndroidLiteActions } from "./android/createAndroidLiteActions";
import { createAiActions } from "./android/createAiActions";
import { createShellActions } from "./android/createShellActions";
import { createWorkspaceActions } from "./android/createWorkspaceActions";
import type { ActionScope } from "./android/actionScopeTypes";

describe("AndroidLiteApp modularization smoke", () => {
  it("composes every action exactly once", () => {
    const scope = new Proxy({}, { get: () => undefined }) as ActionScope;
    const actions = createAndroidLiteActions(scope);
    expect(Object.keys(actions)).toHaveLength(122);
    expect(typeof actions.connect).toBe("function");
    expect(typeof actions.generateAiRules).toBe("function");
    expect(typeof actions.navigateMainTab).toBe("function");
  });

  it("keeps the main shell and extracted factories loadable", () => {
    expect(typeof AndroidLiteApp).toBe("function");
    expect(typeof AndroidShellView).toBe("function");
    expect(typeof createAndroidLiteActions).toBe("function");
    expect(typeof createWorkspaceActions).toBe("function");
    expect(typeof createAiActions).toBe("function");
    expect(typeof createShellActions).toBe("function");
  });
});
