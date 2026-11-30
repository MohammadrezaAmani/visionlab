# Document and code editor extension

Base: remote-mutations, reconstructed from youtv-full-latest.zip. Spreadsheet is unchanged.

## Acceptance and scope

- The existing `rich-text` field and standalone RichTextEditor use Tiptap 3's real text style, alignment, image, and table extensions. Formatting, link insertion/editing/removal, image URL and alt text, table rows/columns/headers/merge/split, outline navigation and Unicode document counts all use editor commands/state. HTML source is a draft until Apply; reject application when the document changes while the dialog is open. Read-only retains outline and HTML export without editing commands.
- HTML from props, HTML clipboard input, source draft, and HTML export passes through a private DOMPurify policy. Restrict styles to supported non-network text properties; links allow HTTP(S), mailto, tel, root-relative paths and fragments, images HTTP(S) only. No event attributes, scripts, data/blob URLs or arbitrary CSS classes. Images can still cause remote HTTP requests; local image uploads and persistent attachment storage are not implemented. Consumers displaying saved HTML elsewhere must sanitize at that rendering boundary; form strings are not a universal HTML security boundary.
- The existing CodeEditor and SQL editor support literal/regex/whole-word searches, an actual CodeMirror diagnostics panel with range navigation, and an editable current document compared against an explicitly chosen baseline using the official unified merge extension. No automatic accept/reject; baseline changes update only the original document. Diagnostics are syntax-only for JSON; other languages still lack dedicated linters. Regex search is local and may be expensive for pathological patterns.
- New dependencies are installed via the existing template:setup script; do not overwrite the consumer's package.json. Tiptap extensions use major 3; existing Tiptap installations should use mutually compatible package versions.
- Table creation has a 10,000-cell guard against accidental huge synchronous allocations. The font toolbar uses a limited family/size list; arbitrary imported formatting is subject to the sanitizer and Tiptap schema. Unsupported HTML is removed on import, not guaranteed to round-trip losslessly. Task lists (registry-only native checkboxes would violate the UI contract), attachments, Markdown round-trip, mentions/slash commands, fullscreen, print layout, JSON Schema lint, additional language linters, and multi-document code workspace remain open. No backend services added.

## Verification

Independent node tests: rich-document.test.mts, imported by forms/model.test.mts. Dependency-level integration tests: src/tests/templateEditors.test.ts (Vitest/jsdom), including actual Tiptap commands, DOMPurify and CodeMirror merge. Run `bun run --cwd apps/web template:setup`, `bun run --cwd apps/web template:test`, `bun run --cwd apps/web check`, and `cd apps/web && bunx vitest run src/tests/templateEditors.test.ts`. Full type check, dependency tests, interactive browser and accessibility checks require installed dependencies. This delivery does not assert that they passed.

API references: https://tiptap.dev/docs/editor/extensions/functionality/text-style-kit ; https://tiptap.dev/docs/editor/extensions/nodes/table ; https://tiptap.dev/docs/editor/extensions/nodes/image ; https://codemirror.net/docs/ref/ .
