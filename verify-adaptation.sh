#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
python3 - <<'PY'
from pathlib import Path
for p in Path('src').rglob('*.css'):
    s=p.read_text(); d=0; line=1
    for ch in s:
        if ch=='{': d+=1
        elif ch=='}':
            d-=1
            if d<0: raise SystemExit(f'CSS brace underflow: {p}:{line}')
        elif ch=='\n': line+=1
    if d: raise SystemExit(f'CSS brace imbalance: {p} depth={d}')
print('CSS brace balance: OK')
import re
bad=[]
for p in Path('src').rglob('*.css'):
    s=p.read_text()
    for m in re.finditer(r'@keyframes\s+([\w-]+)\s*\{', s):
        start=m.start(); d=0; i=start
        while i<len(s):
            if s[i]=='{': d+=1
            elif s[i]=='}':
                d-=1
                if d==0: break
            i+=1
        if re.search(r'scale\s*\(', s[start:i+1]): bad.append((str(p),m.group(1)))
if bad: raise SystemExit(f'scale animation found: {bad}')
print('No scale keyframes: OK')
PY
pnpm exec tsc -b --pretty false
node scripts/check-architecture.mjs
pnpm exec vitest run
# Build checks are run after vite build by caller
