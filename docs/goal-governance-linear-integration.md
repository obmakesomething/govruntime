# Goal, Governance, and Linear Integration

This note captures the recommended integration pattern for long-running Codex goals.

## Shape

Use three layers together:

1. GovRuntime core
   - schema, CLI, MCP, hooks, context packs, invariant checks, audit/docket state
2. Repo-local `.governance/`
   - case, ticket, evidence, decisions, invariants, precedents, packs, Linear packets
3. Codex skills
   - operator workflow for `/goal`, governance, Linear supervision, subagents, and handoff

## Local Skills

Created local skills:

- `/Users/daeyounglee/.codex/skills/govruntime-governance/SKILL.md`
- `/Users/daeyounglee/.codex/skills/goal/SKILL.md`

The `goal` skill is the entrypoint for `/goal` or broad "finish this end-to-end" instructions. It explicitly requires:

- `govruntime-governance`
- `linear-subagent-supervision`

## GovRuntime Commands Added

Decision and invariant flow:

```bash
govctl decision record --title "..." --scope "..."
govctl decision list
govctl invariant create --name "..." --rule "..." --criteria "..."
govctl invariant list
govctl invariant explain <id-or-name>
govctl invariant check
```

Pack and Linear flow:

```bash
govctl pack list
govctl pack install sectioned-generation
govctl pack install report-quality-stage-ledger
govctl pack install linear-ops-standing-authorization
govctl linear packet --issue OB-1833
```

## Case Pattern To Carry Forward

Choose packs that match the current case's real boundary. For sectioned generation or report workflows, `sectioned-generation` is a useful starting point.

It captures this invariant:

```text
Sectioned generation must not fall back to full-report repair after section generation.
Assembly failure may identify invalid sections.
Repair may call the model only for invalid sections.
Telemetry must record concrete section_id.
section_id=all repair is a release-blocking regression unless explicitly reauthorized.
```

The goal is to turn an architecture decision into executable governance rather than chat memory.

## Adjacent Thread Handoff Template

Use this shape when handing a governed case to another thread:

```md
Goal:
- Continue <case goal> under GovRuntime governance.

Governance:
- Install or mirror the packs that match the case boundary.
- Record the governing decision as evidence, decision, invariant, and acceptance criteria.

Linear:
- Bind the issue to the relevant invariant.
- Include proof-of-work and non-claims.

Next action:
- Run the next smallest validation step.
- Record derived issues in the parking lot rather than expanding scope.
```
