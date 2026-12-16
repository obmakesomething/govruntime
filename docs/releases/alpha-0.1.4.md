# GovRuntime alpha-0.1.4 Release Notes

Release version: `0.1.4-alpha`
Release channel: `alpha-0.1.4`
Release date: 2026-06-24

## Summary

`alpha-0.1.4` is an execution-stability and public-surface cleanup release.

It fixes two practical runtime blockers found from a fresh worktree:

- package-level tests imported built `dist/` files without guaranteeing that build output existed first
- documented `pnpm gov -- ...` script usage could forward a literal `--` into Commander and make required options look missing

It also removes the old login-bugfix example fixture and replaces specific historical case/profile defaults with generic release-readiness values.

## Cross-Repo Impact Check

The release was checked against existing `.governance` usage under `/Users/daeyounglee/Projects`.

- 61 `.governance` directories were found.
- 12 used the current legacy `govctl` YAML layout.
- 49 used the older pre-alpha JSON layout from Pipeline3 worktrees.
- 0 existing external repos used the newer `gov` case-folder layout yet.
- Before the compatibility fix, the 49 JSON layouts were effectively invisible to the current `govctl status` active-state loader.
- After the compatibility fix, all 61 reported an active case/ticket through `govctl status`.
- One existing FGA root audit ledger still fails verification because its hash-chain sequence has a repeated/out-of-order seq at `EV-2026-06-21-001`; that is existing repository state, not a 0.1.4 runtime failure. `govctl audit repair --plan --json` now reports the backup requirements and re-chain strategy without mutating the ledger.

## Artifact Usage Audit

This release checks that generated case artifacts are not merely written and forgotten.

- `case.yaml`, `decisions.yaml`, `invariants.yaml`, `gates.yaml`, and `events.jsonl` are source inputs for generated state.
- `state.generated.json` is consumed by `status`, `check`, `context-pack`, `sync-linear`, and `artifact-audit`.
- `context_pack.generated.md` and `linear_packet.generated.md` remain projections for handoff and Linear copy/paste workflows.
- `runs/<run_id>/manifest.json` drives latest artifact freshness.
- `runs/<run_id>/stage_ledger.jsonl` drives trace, finalize coverage, and machine-gate closure.
- `runs/<run_id>/artifacts.json`, `validator_results.json`, and `review_packet.json` are now folded back into generated state and evidence indexing.
- `runs/<run_id>/finalize_result.json` remains a diagnostic projection for humans and `artifact-audit`.

Use:

```bash
pnpm gov artifact-audit --case release-readiness --json
```

to inspect each known artifact's role, producer, consumer commands, and missing/wired status.

## Runtime Fixes

- `gov` and `govctl` now tolerate a leading script separator argument when invoked through a package runner.
- `@govruntime/govd` and `@govruntime/govctl` package tests now run their build before executing Node test files.
- The default generated case metadata no longer special-cases an old project case ID.
- GPT/profile gate defaults use `operator@example.com`, and can be overridden with `GOVRUNTIME_PROFILE_EMAIL`.
- Run sidecars are consumed when generating state, rather than existing only as stored files.
- `gov artifact-audit` reports the case/run artifact graph.
- The state loader accepts older JSON files such as `.governance/current.json`, `cases/*.json`, `tickets/*.json`, and `branches/branch_ledger.json`.
- `govctl status --debug-state` shows which governance files were read and which active case/ticket/branch were selected.
- `govctl doctor check --json` diagnoses state format, active-state selection, package runtime output, PATH, and audit ledger health.
- `govctl doctor fix --plan --json` and `govctl audit repair --plan --json` emit repair plans without modifying files.

## Updated Command Shape

Preferred local commands:

```bash
pnpm gov init --case release-readiness
pnpm gov status --case release-readiness
pnpm gov record-event --case release-readiness --type validator_result --message "validator passed"
pnpm gov check --case release-readiness --before-tool release
```

For compatibility, `pnpm gov -- init ...` is also accepted.

## Removed From Public Tree

- `examples/login-bugfix-scope-drift/`
- `docs/demo.md`

These were useful early fixtures, but they made the public package feel anchored to a previous example rather than the generic runtime.

## Validation

Release validation should include:

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm test
pnpm typecheck
pnpm gov -- --version
pnpm gov init --case release-readiness --cwd "$(mktemp -d)"
pnpm gov artifact-audit --case release-readiness --cwd "<same-temp-dir>" --json
pnpm govctl doctor check --json
```

## Limitations

- Local governance files remain tamper-evident local evidence, not immutable storage.
- Human approval artifacts still require structural `L5` evidence, but signatures are not cryptographically verified yet.
- `sync-linear` generates a packet only. It does not call the Linear API.
