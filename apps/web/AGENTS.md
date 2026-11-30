# Frontend UI contract

- `src/template/ui` is the application-wide shared UI layer. `src/template/shadcn` contains installed registry primitives; compose them rather than reintroducing `src/components/ui` or a parallel visual system.
- Use the shared Button, Input, Textarea, Select and confirmation host. Product-specific buttons use the shared ActionButton only when custom layout (for example player controls) requires it. Keep geometry, focus indication and overlay layers consistent with `template/controls.css`.
- Do not render visible native selects, date/time/color pickers, radio/checkbox/range controls or browser confirm/prompt/alert. Hidden file/form inputs and browser-owned permissions/file chooser dialogs are technical exceptions.
- Preserve locale and direction across portal boundaries; keep intrinsically directional values (network addresses, formula coordinates, media timelines) LTR. Test actual components in both directions, mobile and desktop, light and dark themes.
- Do not claim a component or feature is complete merely because a registry primitive, type or interface exists. Verify input validation, state changes, callbacks, failure behavior and actual consuming UI. Keep existing product behavior during migration.
- Run `bun run template:test`, `bun run check`, `bun run build` and the application tests. Passing independent model tests is not evidence of successful React interaction or visual quality.
