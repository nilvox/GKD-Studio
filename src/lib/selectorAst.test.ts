import { describe, expect, it } from "vitest";
import {
  parseGkdSelectorAst,
  serializeGkdSelectorAst,
  parseGkdValueExpressionOrRaw,
  serializeGkdValueExpr,
} from "./selectorAst";
import { validateGkdSelectorSyntax } from "./selectorAdapter";

const samples = [
  '@LinearLayout > TextView[id="com.byted.pangle:id/tt_item_tv"][text="不感兴趣"]',
  'TextView[text="x" || desc="y" && id="z"]',
  "TextView[!(clickable=true)]",
  'TextView[parent.getChild(0).text="x"]',
  'TextView[getChild(0).text="x"]',
  'TextView[getPrev(1).text="x"]',
  "TextView[text.length>2]",
  "A + B",
  "A +(3n) B",
  "A +3n B",
  "A <<2 B",
  "C ->1 B > A",
  "A +(1,3,5) B",
  "(A + B) || (M > N)",
  "(A + B) && (M > N)",
  "!(A + B)",
];

describe("GKD selector AST", () => {
  it("parses the complete official selector syntax used by the visual editor", () => {
    for (const source of samples) {
      const parsed = parseGkdSelectorAst(source);
      expect(parsed.ok, source).toBe(true);
      if (!parsed.ok) continue;
      const serialized = serializeGkdSelectorAst(parsed.ast);
      expect(validateGkdSelectorSyntax(serialized), serialized).toBeNull();
    }
  });

  it("round-trips AST edits for target marker, logic, methods and relation ranges", () => {
    const source = 'Button[text="确定"] +(3n+10) TextView[getPrev(1).id="close"]';
    const parsed = parseGkdSelectorAst(source);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.ast.kind).toBe("chain");
    if (parsed.ast.kind !== "chain") return;
    parsed.ast.head.target = true;
    parsed.ast.relations[0].range = "(1,3,5)";
    parsed.ast.relations[0].selector.brackets = [{
      kind: "logical",
      op: "&&",
      items: [
        {
          kind: "comparison",
          left: { kind: "identifier", name: "getChild" },
          op: "=",
          right: { kind: "call", callee: { kind: "identifier", name: "getChild" }, args: [{ kind: "number", value: 0 }] },
        },
      ],
    }];
    const serialized = serializeGkdSelectorAst(parsed.ast);
    expect(serialized).toContain("@Button");
    expect(serialized).toContain("+(1,3,5)");
    expect(serialized).toContain("getChild(0)");
  });

  it("keeps invalid value input as raw text so editing never loses it", () => {
    const raw = "getChild(";
    const value = parseGkdValueExpressionOrRaw(raw);
    expect(value).toEqual({ kind: "raw", source: raw });
    expect(serializeGkdValueExpr(value)).toBe(raw);
  });

  it("rejects incomplete selectors instead of inventing a meaning", () => {
    for (const source of ["", "A +", "TextView[text=", "(A + B", "A ||"]) {
      expect(parseGkdSelectorAst(source).ok, source).toBe(false);
    }
  });
});
