#!/usr/bin/env node
/**
 * 架构护栏：只检查源码自身的静态依赖方向，不依赖打包器或测试运行器。
 *
 * 分层（箭头只允许指向更底层）：
 *   App/main -> components -> lib -> data -> types
 *
 * 约定：
 * - types 是纯类型契约，只能引用 types 内部；
 * - data 是静态目录/默认值，只能引用 types/data；
 * - lib 是领域逻辑与应用服务，可以依赖 types/data/lib，不能反向依赖 components；
 * - components 是展示层，可以依赖 types/data/lib/components；
 * - App/main 是组合根，可以依赖所有层。
 * - 单元测试不参与分层检查，但生产模块之间禁止循环依赖。
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const srcRoot = path.join(root, "src");

function walk(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(full));
    else if (/\.(?:ts|tsx)$/.test(entry.name)) result.push(full);
  }
  return result;
}

const allFiles = walk(srcRoot).sort();
const isTest = (file) => /\.test\.(?:ts|tsx)$/.test(file);
const modules = allFiles.filter((file) => !isTest(file));
const rel = (file) => path.relative(root, file).split(path.sep).join("/");
const moduleSet = new Set(modules.map(rel));

const IMPORT_RE =
  /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[^'"`]*?\s+from\s+)?["']([^"']+)["']|(?:^|\n)\s*import\s*\(\s*["']([^"']+)["']/g;

function relativeFile(from, spec) {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(from), spec);
  for (const suffix of ["", ".ts", ".tsx", "/index.ts", "/index.tsx"]) {
    const candidate = base + suffix;
    const key = rel(candidate);
    if (moduleSet.has(key)) return key;
  }
  return null;
}

function importsOf(file) {
  const text = fs.readFileSync(file, "utf8");
  const out = new Set();
  for (const match of text.matchAll(IMPORT_RE)) {
    const spec = match[1] ?? match[2];
    const target = relativeFile(file, spec);
    if (target) out.add(target);
  }
  return out;
}

function externalImportsOf(file) {
  const text = fs.readFileSync(file, "utf8");
  const out = new Set();
  for (const match of text.matchAll(IMPORT_RE)) {
    const spec = match[1] ?? match[2];
    if (spec && !spec.startsWith(".")) out.add(spec);
  }
  return out;
}

const graph = new Map();
for (const file of modules) graph.set(rel(file), importsOf(file));

function layerOf(file) {
  if (file === "src/App.tsx" || file === "src/main.tsx") return "root";
  const match = /^src\/(types|data|lib|components)\//.exec(file);
  return match ? match[1] : "other";
}

const allowed = {
  types: new Set(["types"]),
  data: new Set(["types", "data"]),
  lib: new Set(["types", "data", "lib"]),
  components: new Set(["types", "data", "lib", "components"]),
  root: new Set(["types", "data", "lib", "components", "root", "other"]),
  other: new Set(["types", "data", "lib", "components", "root", "other"]),
};

const domainBoundaryRules = {
  "src/lib/selectorMatcher.ts": [
    "src/lib/aiModel.ts",
    "src/lib/nativePrefs.ts",
    "src/lib/networkExtension.ts",
    "src/lib/customScenario.ts",
  ],
  "src/lib/aiCandidateVerification.ts": [
    "src/lib/aiModel.ts",
    "src/lib/nativePrefs.ts",
    "src/lib/networkExtension.ts",
    "src/lib/customScenario.ts",
  ],
  "src/lib/inlineRuleTesting.ts": [
    "src/lib/aiModel.ts",
    "src/lib/nativePrefs.ts",
    "src/lib/networkExtension.ts",
    "src/lib/customScenario.ts",
  ],
  "src/lib/selectorSerialize.ts": [
    "src/lib/customScenario.ts",
    "src/lib/nativePrefs.ts",
    "src/lib/networkExtension.ts",
  ],
  "src/lib/actionPlan.ts": [
    "src/lib/customScenario.ts",
    "src/lib/nativePrefs.ts",
    "src/lib/networkExtension.ts",
  ],
  "src/lib/selectorStrategies.ts": [
    "src/lib/customScenario.ts",
    "src/lib/nativePrefs.ts",
    "src/lib/networkExtension.ts",
  ],
  "src/lib/androidLite/snapshot.ts": [
    "src/lib/aiUiShared.ts",
    "src/lib/aiModel.ts",
  ],
};

const violations = [];
for (const [file, targets] of graph) {
  const fromLayer = layerOf(file);
  if (file.startsWith("src/lib/")) {
    for (const spec of externalImportsOf(file)) {
      if (spec === "react" || spec === "react-dom") {
        violations.push(`${file} -> ${spec} (lib 层禁止导入 React UI 运行时)`);
      }
    }
  }
  const forbiddenDomainImports = domainBoundaryRules[file] ?? [];
  for (const target of targets) {
    const toLayer = layerOf(target);
    if (!allowed[fromLayer].has(toLayer)) {
      violations.push(`${file} -> ${target} (${fromLayer} 不能依赖 ${toLayer})`);
    }
    if (forbiddenDomainImports.includes(target)) {
      violations.push(`${file} -> ${target} (领域边界禁止依赖该模块)`);
    }
  }
}

// 动作适配层与主壳的类型边界：禁止 any 字典重新绕过 ActionRegistry / Shell Props 契约。
const typedActionBoundaryFiles = [
  "src/components/AndroidLiteApp.tsx",
  "src/components/AndroidShellView.tsx",
  "src/components/android/actionScopeTypes.ts",
  "src/components/android/actionContracts.ts",
  "src/components/android/createAndroidLiteActions.ts",
  "src/components/android/createWorkspaceActions.ts",
  "src/components/android/createAiActions.ts",
  "src/components/android/createShellActions.ts",
];
for (const file of typedActionBoundaryFiles) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, "utf8");
  if (/\bRecord\s*<\s*string\s*,\s*any\s*>/.test(text) || /:\s*any\b/.test(text) || /\bas\s+any\b/.test(text)) {
    violations.push(`${file} 使用了 any 类型，破坏了动作接口契约`);
  }
}

// Tarjan 强连通分量：生产模块之间只报告真正的环，不把正常的 DAG 误报成环。
let nextIndex = 0;
const indices = new Map();
const low = new Map();
const stack = [];
const onStack = new Set();
const cycles = [];
function strongConnect(vertex) {
  indices.set(vertex, nextIndex);
  low.set(vertex, nextIndex);
  nextIndex += 1;
  stack.push(vertex);
  onStack.add(vertex);
  for (const target of graph.get(vertex) ?? []) {
    if (!indices.has(target)) {
      strongConnect(target);
      low.set(vertex, Math.min(low.get(vertex), low.get(target)));
    } else if (onStack.has(target)) {
      low.set(vertex, Math.min(low.get(vertex), indices.get(target)));
    }
  }
  if (low.get(vertex) !== indices.get(vertex)) return;
  const component = [];
  while (stack.length > 0) {
    const current = stack.pop();
    onStack.delete(current);
    component.push(current);
    if (current === vertex) break;
  }
  if (component.length > 1) cycles.push(component.sort());
}
for (const vertex of graph.keys()) {
  if (!indices.has(vertex)) strongConnect(vertex);
}

const edgeCount = [...graph.values()].reduce((sum, set) => sum + set.size, 0);
console.log(`架构扫描：${graph.size} 个生产模块，${edgeCount} 条内部依赖`);
if (violations.length > 0) {
  console.error("发现分层违规：");
  for (const item of violations) console.error(`  - ${item}`);
}
if (cycles.length > 0) {
  console.error("发现循环依赖：");
  for (const cycle of cycles) console.error(`  - ${cycle.join(" -> ")}`);
}
if (violations.length > 0 || cycles.length > 0) process.exit(1);
console.log("分层边界与循环依赖检查通过：OK");
