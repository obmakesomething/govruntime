# GovRuntime

The open-source control plane for AI coding-agent governance.

Give Codex, Claude Code, Cursor, and future coding agents a shared runtime for scope control, evidence tracking, policy checks, and clean exits.

> Git tracks the diff. GovRuntime tracks the mandate.

Status: `0.1.1-alpha.0`  
Release channel: `alpha-0.1.1`  
License: Apache-2.0

## Why this exists

AI coding agents are powerful, but "the agent said it was done" is not a governance model.

GovRuntime answers the procedural questions that appear when agents start changing real repositories:

- What task is active?
- Which files are in scope?
- What evidence supports this change?
- Should this action warn or block?
- Is the repo clean enough to stop?

GovRuntime treats coding-agent execution as a lightweight governance system. It records scope, evidence, policy decisions, lifecycle posture, and exit checks in a local `.governance/` state directory.

## Not an agent framework

GovRuntime does not replace Codex, Claude Code, Cursor, OpenHands, LangChain, CrewAI, Mastra, or your own agent stack.

It sits beside them as a governance layer.

```text
Agent framework: does the work.
GovRuntime: governs how the work is authorized, scoped, checked, and recorded.
```

CI checks what changed. GovRuntime governs how the change happened.

## Packages

- `@govruntime/govd`: core governance engine. Loads `.governance/*`, judges tool use, records docket/audit events, validates path literals, and renders context packs.
- `@govruntime/govctl`: CLI and platform adapter layer. Provides `init`, `status`, `mode`, `case`, `ticket`, `branch`, `evidence`, `timeline`, `why`, and `hook`.
- `@govruntime/mcp-server`: read-only MCP server for current posture, active ticket, and docket-derived why.

## Product Shape

Recommended integration is a three-layer shape:

1. Core control engine: `govd`
2. Platform adapters: `govctl hook auto`
3. Product surfaces: CLI, MCP, dashboards, CI hooks, and future SDKs

Claude, Codex, Cursor, and future clients should all route lifecycle events into the same normalized hook event schema. Platform-specific behavior stays in adapters; policy judgment stays in `govd`.

## Runtime Modes

GovRuntime supports two enforcement modes through `.governance/constitution.yaml`:

- `advisory`: warn and record evidence, but allow the host agent to continue.
- `hard-block`: promote risky warnings and stop-check failures into blocking hook responses.

Use:

```bash
govctl mode show
govctl mode set advisory
govctl mode set hard-block
```

`GOVRUNTIME_ENFORCEMENT_MODE=hard-block` can override local config for CI or production runs.

## Lifecycle Logs

Clean-state lifecycle events are recorded at:

```text
.governance/audit/clean_state.jsonl
```

The intended product lifecycle is:

```text
init -> run-task -> exit-check
```

Each event includes mode, product mode, active case/ticket identifiers when available, and whether the posture is clean.

## Path Literal Validation

GovRuntime validates path-like tool inputs and governance-document literals before treating them as reliable execution or evidence references.

Examples of checked keys include `file`, `file_path`, `filepath`, `filename`, `path`, `paths`, `target_file`, and `target_path`.

In advisory mode, unresolved read paths become warnings. In hard-block mode, warnings can become blocking decisions.

## Quick Start

```bash
pnpm install
pnpm build
pnpm govctl init
govctl mode show
govctl hook auto codex
govctl hook auto claude
```

`govctl init` wires Claude and Codex hooks to `govctl hook auto`, so products can switch adapters without changing the core governance engine.

## Alpha Scope

`alpha-0.1.1` is intended for local experimentation and product-integration feedback. It is not yet a stable hosted enforcement layer.

Included:

- `.governance` bootstrap templates
- runtime mode config
- Claude/Codex/generic hook normalization
- advisory and hard-block decisions
- clean-state JSONL audit trail
- path literal validation
- read-only MCP posture tools

Not yet stable:

- remote policy distribution
- hosted dashboard APIs
- signed audit logs
- full Cursor adapter contract
- production-grade schema migrations

## Development

```bash
pnpm build
pnpm test
```

Tests use Node's built-in test runner against built package output, so run `pnpm build` before package-level tests.

## Positioning

GovRuntime is best understood as:

```text
AI Agent Governance / Developer Tooling / Runtime Control Plane
```

It is adjacent to CI, policy-as-code, MCP, and agent observability, but its core identity is execution governance for coding agents.

## License

Apache-2.0. See `LICENSE`.
