# The Vet Rounds

Read [`AGENTS.md`](AGENTS.md) first: layout, commands and conventions. `pnpm check` must pass before you call a change done.

## Browser verification

Verify browser changes with text-based tools, not screenshots.

- Default to `read_page` for content and structure, `read_console_messages` and
  `preview_logs` for errors, and `javascript_tool` for computed CSS values.
- Take a screenshot only when the check is genuinely visual — layout, spacing,
  colors, dark mode — or as a final result to show the user.
- Never screenshot just to confirm a click landed, a form filled, or a route
  changed. Use `read_page` and check the resulting tree.

Rationale: a screenshot costs ~26,000 tokens versus ~150 for `read_page`, and it
stays in context to be re-read on every later turn of the session.
