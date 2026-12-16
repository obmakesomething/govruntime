# Changelog

All notable changes to GovRuntime are documented here.

## [0.1.4-alpha] - 2026-06-24

### Fixed

- Fixed `gov` and `govctl` script execution when a package runner forwards a leading `--` argument.
- Fixed package-level tests so fresh checkouts build the required `dist/` output before tests import it.
- Fixed run sidecar usage so artifact, validator, and review packet files are folded back into generated case state.
- Fixed pre-alpha JSON `.governance` loading so older Pipeline3 worktrees recover active case, ticket, and branch posture.

### Changed

- Updated package metadata to version `0.1.4-alpha`.
- Removed the old login-bugfix example fixture and demo guide from the public tree.
- Replaced specific historical case and profile defaults with generic release-readiness fixture values.
- Updated README and release documentation with the current executable command shape.
- Added `gov artifact-audit` to inspect case/run artifacts, producers, and consumer commands.
- Added `govctl status --debug-state`, `govctl doctor check --json`, `govctl doctor fix --plan --json`, and `govctl audit repair --plan` for read-only diagnosis and repair planning.
- Added cross-repo impact notes for existing FGA and Pipeline3 governance state.

## [0.1.2-alpha] - 2026-05-26

### Added

- Added the `gov` case-scoped CLI for long-running agent-work governance.
- Added `.governance/cases/<case_id>/` case folders with `case.yaml`, `decisions.yaml`, `invariants.yaml`, `gates.yaml`, append-only `events.jsonl`, generated state, generated context packs, generated Linear packets, and run ledgers.
- Added `gov init`, `status`, `record-event`, `generate-state`, `context-pack`, `check`, `record-run`, `record-stage`, `trace`, `sync-linear`, `finalize-run`, and `close-gate`.
- Added pre-tool hard blocks for full-report repair, GPT Pro review without fresh profile evidence, human-gated release/deploy/payment/secret actions, stale artifact review packets, deterministic Korean prose replacement, and unsupported release-ready or acceptance claims.
- Added stage ledger recording with input/output hashes, redacted excerpts, allowed stage names, and section lineage tracing.
- Added `finalize-run` to enforce configurable stage coverage before marking artifacts fresh.
- Added configurable machine gate rules in `gates.yaml`.
- Added signed `L5` approval artifact requirements for human gate closure.
- Added smoke coverage for the new CLI and gate behavior.

### Changed

- Updated package metadata to version `0.1.2-alpha`.
- Updated the root README and `@govruntime/govctl` README for the new long-running work governance flow.

## [0.1.2-alpha.0] - 2026-05-25

### Added

- Added executable architecture decisions and invariants as first-class governance records.
- Added `govctl decision record|list`.
- Added `govctl invariant create|list|explain|check`.
- Added built-in governance packs for long-term architecture correctness, sectioned generation, report stage ledgers, Linear standing authorization, and Chrome profile routing.
- Added `govctl pack list|install`.
- Added `govctl linear packet` to generate Linear-ready acceptance criteria and proof-of-work packets from active governance state.
- Added active decisions and invariants to the Procedural Context Pack.
- Added goal/governance/Linear integration documentation.

### Changed

- Updated README quick-start guidance with the executable architecture decision flow.
- Extended repo-local `.governance/` bootstrap directories for decisions, invariants, exceptions, Linear packets, and governance skills.

## [0.1.1-alpha.0] - 2026-05-25

### Added

- Added the public `@govruntime` package namespace across `govd`, `govctl`, and `mcp-server`.
- Added runtime product config with `development` / `production` product modes and `advisory` / `hard-block` enforcement modes.
- Added `govctl mode show` and `govctl mode set advisory|hard-block`.
- Added `govctl hook auto [platform]` as the shared adapter entrypoint for Claude, Codex, and generic hook payloads.
- Added clean-state lifecycle logging for `init -> run-task -> exit-check` in `.governance/audit/clean_state.jsonl`.
- Added document/tool-input path literal validation in `@govruntime/govd`.
- Added `PATH-001` governance statute to the init template.
- Added release notes and tag-message draft for `alpha-0.1.1`.
- Added Node test coverage for adapter event normalization and `.governance` fixture path validation.

### Changed

- Updated README and architecture docs for the product-ready control-plane architecture.
- Updated default hook wiring from platform-specific direct hooks to `govctl hook auto`.
- Updated stop checks so `hard-block` mode can block incomplete exits.
- Updated package metadata to version `0.1.1-alpha.0`.

### Fixed

- Recovered corrupted source/doc surfaces from clean build artifacts where possible.
- Removed legacy pre-alpha naming from package and documentation surfaces.
- Removed temporary file-level TypeScript checking bypasses from restored TypeScript sources.

## [0.1.0-alpha.0] - 2026-05-24

### Added

- Initial core runtime, CLI, lifecycle hooks, MCP read-only surface, governance templates, branch/case/ticket/evidence commands, docket logs, and context-pack rendering.
