#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v bun >/dev/null || { echo 'Bun is required.' >&2; exit 1; }
# Repair the literal @ directory before installing any missing components.
node scripts/repair-template-paths.mjs
bun add -d shadcn@latest
# Current shadcn Radix components import the unified radix-ui package.
# Declare it in this workspace even when all registry files already exist
# (e.g. after recovering misplaced components); the CLI add step may be skipped.
if ! node -e 'const p = require("./package.json"); if (!Object.hasOwn(p.dependencies ?? {}, "radix-ui")) process.exit(1)'; then
  bun add radix-ui
fi
# Add real editor and phone metadata dependencies only when missing.
for package in libphonenumber-js @uiw/react-codemirror @codemirror/view @codemirror/state @codemirror/lang-json @codemirror/lang-javascript @codemirror/lang-sql @codemirror/lint @codemirror/lang-html @codemirror/lang-css @codemirror/lang-xml @codemirror/lang-yaml @codemirror/lang-python @codemirror/lang-markdown @codemirror/language @codemirror/legacy-modes @codemirror/search @codemirror/merge; do
  if ! node -e 'const p=require("./package.json");if(!Object.hasOwn(p.dependencies??{},process.argv[1]))process.exit(1)' "$package"; then
    bun add "$package"
  fi
done
# Tiptap extensions use matching major versions; geography is loaded on demand.
for package in @tiptap/react @tiptap/pm @tiptap/starter-kit @tiptap/extension-text-style @tiptap/extension-text-align @tiptap/extension-image @tiptap/extension-table dompurify country-state-city react-easy-crop; do
  if ! node -e 'const p=require("./package.json");if(!Object.hasOwn(p.dependencies??{},process.argv[1]))process.exit(1)' "$package"; then
    if [[ "$package" == @tiptap/* ]]; then bun add "$package@^3"; elif [[ "$package" == react-easy-crop ]]; then bun add "$package@^5"; else bun add "$package"; fi
  fi
done
bun install
components=(direction button button-group input-group input textarea label field card badge avatar aspect-ratio separator accordion collapsible checkbox radio-group switch toggle toggle-group slider select combobox popover tooltip dropdown-menu alert-dialog hover-card scroll-area resizable skeleton spinner kbd progress input-otp dialog command calendar table)
missing=()
missing_count=0
for component in "${components[@]}"; do
  if [[ ! -f "src/template/shadcn/$component.tsx" ]]; then
    missing+=("$component")
    missing_count=$((missing_count + 1))
  fi
done
if (( missing_count > 0 )); then
  # Keep the semantic token bridge; registry CSS additions must not replace YouTV themes.
  backup="$(mktemp)"
  cp src/template/shadcn.css "$backup"
  trap 'cp "$backup" src/template/shadcn.css; rm -f "$backup"' EXIT
  bunx shadcn@latest add --cwd "$PWD" "${missing[@]}" --yes
  cp "$backup" src/template/shadcn.css
fi
# Fail explicitly if CLI generation did not produce the required sources.
for component in "${components[@]}"; do
  if [[ ! -f "src/template/shadcn/$component.tsx" ]]; then
    echo "Missing registry component: src/template/shadcn/$component.tsx (check shadcn aliases)." >&2
    exit 1
  fi
done
bun run check
