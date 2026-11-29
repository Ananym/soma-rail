# Soma Rail: notes for Claude

## Subagents

- Dispatch delegated work to Sonnet or Opus subagents: pass `model: "sonnet"` or `model: "opus"` on
  every Agent call. Never start a Fable subagent (that includes `subagent_type: "fork"`, which
  always runs on the session's own model) unless the owner explicitly asks for one.

## Scenery

- `docs/scenery-working-history.md` records how scenery has been generated, looked at and debugged so
  far, and what each thing that looked wrong turned out to be. Read it before reworking a biome.
