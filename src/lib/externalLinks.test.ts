import { describe, expect, it, vi } from "vitest";
import { attachExternalLinkInterceptor } from "./externalLinks";

type FakeAnchor = {
  getAttribute: (name: string) => string | null;
};

function createFakeDocument() {
  const listeners = new Map<string, Set<EventListener>>();
  return {
    addEventListener(type: string, listener: EventListener) {
      const bucket = listeners.get(type) ?? new Set<EventListener>();
      bucket.add(listener);
      listeners.set(type, bucket);
    },
    removeEventListener(type: string, listener: EventListener) {
      listeners.get(type)?.delete(listener);
    },
    dispatchClick(anchor: FakeAnchor | null, defaultPrevented = false) {
      let prevented = defaultPrevented;
      const event = {
        defaultPrevented,
        target: anchor
          ? {
              closest: (selector: string) =>
                selector === "a[href]" ? anchor : null,
            }
          : null,
        preventDefault() {
          prevented = true;
        },
      } as unknown as MouseEvent;
      for (const listener of [...(listeners.get("click") ?? [])]) {
        listener(event as unknown as Event);
      }
      return prevented;
    },
  };
}

function externalAnchor(href: string): FakeAnchor {
  return {
    getAttribute: (name) => (name === "href" ? href : null),
  };
}

describe("attachExternalLinkInterceptor", () => {
  it("does not open the browser for clicks already handled by the app", () => {
    const doc = createFakeDocument();
    const openExternal = vi.fn(() => true);
    const detach = attachExternalLinkInterceptor(doc, openExternal);

    const prevented = doc.dispatchClick(
      externalAnchor("https://github.com/nilvox/GKD-Studio/releases/tag/v0.2.9"),
      true,
    );

    expect(prevented).toBe(true);
    expect(openExternal).not.toHaveBeenCalled();
    detach();
  });

  it("opens untouched http links and removes its listener on detach", () => {
    const doc = createFakeDocument();
    const openExternal = vi.fn(() => true);
    const detach = attachExternalLinkInterceptor(doc, openExternal);

    expect(
      doc.dispatchClick(externalAnchor("https://example.com/help")),
    ).toBe(true);
    expect(openExternal).toHaveBeenCalledWith("https://example.com/help");

    detach();
    doc.dispatchClick(externalAnchor("https://example.com/help"));
    expect(openExternal).toHaveBeenCalledTimes(1);
  });
});
