import test from "node:test";
import assert from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const gov = path.resolve(__dirname, "../dist/gov.js");
const govctl = path.resolve(__dirname, "../dist/index.js");

function run(args, cwd, opts = {}) {
  return childProcess.spawnSync(process.execPath, [gov, ...args, "--cwd", cwd], {
    encoding: "utf8",
    ...opts,
  });
}

function runGovctl(args, cwd, opts = {}) {
  return childProcess.spawnSync(process.execPath, [govctl, ...args, "--cwd", cwd], {
    encoding: "utf8",
    ...opts,
  });
}

function tmp() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "govruntime-gov-"));
}

function writeLegacyJsonGovernance(cwd) {
  const govDir = path.join(cwd, ".governance");
  fs.mkdirSync(path.join(govDir, "cases"), { recursive: true });
  fs.mkdirSync(path.join(govDir, "tickets"), { recursive: true });
  fs.mkdirSync(path.join(govDir, "branches"), { recursive: true });
  fs.writeFileSync(path.join(govDir, "current.json"), JSON.stringify({
    active_case_id: "CASE-LEGACY-001",
    active_ticket_id: "T-LEGACY-001-R1",
    active_branch: "codex/fix/legacy-json",
  }, null, 2));
  fs.writeFileSync(path.join(govDir, "constitution.json"), JSON.stringify({
    version: "0.1",
    mission: ["keep governance readable"],
  }, null, 2));
  fs.writeFileSync(path.join(govDir, "cases", "CASE-LEGACY-001.json"), JSON.stringify({
    case_id: "CASE-LEGACY-001",
    status: "OPEN",
    title: "Legacy JSON case",
    opened_at: "2026-01-01T00:00:00.000Z",
    issue: ["legacy state should load"],
  }, null, 2));
  fs.writeFileSync(path.join(govDir, "tickets", "T-LEGACY-001-R1.json"), JSON.stringify({
    ticket_id: "T-LEGACY-001-R1",
    case_id: "CASE-LEGACY-001",
    status: "IN_PROGRESS",
    workstream_status: "ACTIVE",
    title: "Legacy JSON ticket",
    objective: "load legacy state",
    updated_at: "2026-01-01T00:00:00.000Z",
    created_at: "2026-01-01T00:00:00.000Z",
  }, null, 2));
  fs.writeFileSync(path.join(govDir, "branches", "branch_ledger.json"), JSON.stringify({
    branches: [{
      branch: "codex/fix/legacy-json",
      case_id: "CASE-LEGACY-001",
      ticket_id: "T-LEGACY-001-R1",
      status: "active",
      branch_type: "fix",
      created_at: "2026-01-01T00:00:00.000Z",
    }],
  }, null, 2));
}

test("gov init creates expected case files", () => {
  const cwd = tmp();
  const result = run(["init", "--case", "release-readiness"], cwd);
  assert.equal(result.status, 0, result.stderr);
  for (const file of ["case.yaml", "decisions.yaml", "invariants.yaml", "gates.yaml", "events.jsonl", "state.generated.json", "context_pack.generated.md", "linear_packet.generated.md"]) {
    assert.equal(fs.existsSync(path.join(cwd, ".governance", "cases", "release-readiness", file)), true, file);
  }
});

test("gov tolerates package-runner script separator", () => {
  const cwd = tmp();
  const result = run(["--", "init", "--case", "release-readiness"], cwd);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.existsSync(path.join(cwd, ".governance", "cases", "release-readiness", "case.yaml")), true);
});

test("gov record-event appends valid JSONL", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const result = run(["record-event", "--case", "release-readiness", "--type", "validator_result", "--message", "validator passed", "--evidence", "validator#sha256:abc"], cwd);
  assert.equal(result.status, 0, result.stderr);
  const lines = fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "events.jsonl"), "utf8").trim().split("\n");
  const event = JSON.parse(lines.at(-1));
  assert.equal(event.case_id, "release-readiness");
  assert.equal(event.type, "validator_result");
  assert.deepEqual(event.evidence_refs, ["validator#sha256:abc"]);
});

test("gov generate-state produces state and context pack", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const result = run(["generate-state", "--case", "release-readiness"], cwd);
  assert.equal(result.status, 0, result.stderr);
  const state = JSON.parse(fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "state.generated.json"), "utf8"));
  assert.equal(state.case_id, "release-readiness");
  assert.match(fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "context_pack.generated.md"), "utf8"), /Current Case/);
});

test("gov check blocks section_id=all repair", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const payload = path.join(cwd, "payload.json");
  fs.writeFileSync(payload, JSON.stringify({ section_id: "all", repair_target: "full report" }));
  const result = run(["check", "--case", "release-readiness", "--before-tool", "repair", "--payload", payload], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stdout, /FORBIDDEN_FULL_REPORT_REPAIR/);
});

test("gov check blocks GPT Pro submit without profile evidence", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const payload = path.join(cwd, "payload.json");
  fs.writeFileSync(payload, JSON.stringify({ artifact_hash: "abc" }));
  const result = run(["check", "--case", "release-readiness", "--before-tool", "gpt-pro-submit", "--payload", payload], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stdout, /MISSING_OR_WRONG_GPT_PRO_PROFILE_EVIDENCE/);
});

test("gov check blocks release without human gate", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const result = run(["check", "--case", "release-readiness", "--before-tool", "release"], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stdout, /MISSING_HUMAN_GATE/);
});

test("gov check blocks stale artifact as fresh", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  run(["generate-state", "--case", "release-readiness"], cwd);
  const payload = path.join(cwd, "payload.json");
  fs.writeFileSync(payload, JSON.stringify({ artifact_hash: "old-hash" }));
  const result = run(["check", "--case", "release-readiness", "--before-tool", "review-submit", "--payload", payload], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stdout, /STALE_ARTIFACT_AS_FRESH/);
});

test("gov generate-state consumes run sidecar artifacts", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({
    artifact_hash: "fresh-hash",
    artifacts: { artifact_hash: "fresh-hash" },
    validator_results: { artifact_hash: "fresh-hash", validator_passed: true },
    review_packet: { artifact_hash: "fresh-hash", review_passed: true, evidence_level: "L4" },
  }));
  const recorded = run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  assert.equal(recorded.status, 0, recorded.stderr);
  const generated = run(["generate-state", "--case", "release-readiness"], cwd);
  assert.equal(generated.status, 0, generated.stderr);

  const state = JSON.parse(fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "state.generated.json"), "utf8"));
  assert.equal(state.latest_run.validator_results.validator_passed, true);
  assert.equal(state.latest_review_result.review_passed, true);
  assert.equal(state.evidence_index.some((item) => item.type === "validator_results" && item.ref === "fresh-hash"), true);
  assert.equal(state.evidence_index.some((item) => item.type === "review_packet" && item.ref === "fresh-hash"), true);
});

test("gov check blocks deterministic Korean prose replacement", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const payload = path.join(cwd, "payload.json");
  fs.writeFileSync(payload, JSON.stringify({ strategy: "deterministic Korean prose replacement" }));
  const result = run(["check", "--case", "release-readiness", "--before-tool", "repair", "--payload", payload], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stdout, /FORBIDDEN_DETERMINISTIC_KOREAN_PROSE_REPLACEMENT/);
});

test("gov trace shows simple stage lineage", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  const input = path.join(cwd, "input.txt");
  const output = path.join(cwd, "output.txt");
  fs.writeFileSync(input, "prompt with bearer token-secret");
  fs.writeFileSync(output, "section output");
  const recorded = run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "provider_raw_output", "--input", input, "--output", output], cwd);
  assert.equal(recorded.status, 0, recorded.stderr);
  const result = run(["trace", "--case", "release-readiness", "--run", "run1", "--section", "intro"], cwd);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /provider_raw_output/);
  const ledger = path.join(cwd, ".governance", "cases", "release-readiness", "runs", "run1", "stage_ledger.jsonl");
  const row = JSON.parse(fs.readFileSync(ledger, "utf8").trim());
  assert.equal(row.case_id, "release-readiness");
  assert.equal(typeof row.input_hash, "string");
  assert.equal(row.input_excerpt.includes("token-secret"), false);
});

test("gov record-stage rejects unsupported stage names", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  const result = run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "random_stage"], cwd);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unsupported stage_name/);
});

test("gov finalize-run blocks missing stage coverage", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  const payload = path.join(cwd, "stage.json");
  fs.writeFileSync(payload, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "final_markdown", "--payload", payload], cwd);
  const result = run(["finalize-run", "--case", "release-readiness", "--run", "run1", "--artifact-hash", "fresh-hash"], cwd);
  assert.equal(result.status, 2);
  assert.match(result.stdout, /INSTRUMENTATION_MISSING/);
  assert.match(result.stdout, /provider_raw_output/);
  assert.match(result.stdout, /validator_result/);
});

test("gov finalize-run reads required stage coverage from gates.yaml", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const gates = path.join(cwd, ".governance", "cases", "release-readiness", "gates.yaml");
  fs.writeFileSync(gates, [
    "required_stage_coverage:",
    "  per_final_section:",
    "    - final_markdown",
    "machine_gates:",
    "  - id: validator_passed",
    "    status: open",
    "human_gates:",
    "  - id: release_approval",
    "    status: open",
    "",
  ].join("\n"));
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  const payload = path.join(cwd, "stage.json");
  fs.writeFileSync(payload, JSON.stringify({ artifact_hash: "fresh-hash", output_hash: "fresh-hash" }));
  run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "final_markdown", "--payload", payload], cwd);
  const result = run(["finalize-run", "--case", "release-readiness", "--run", "run1", "--artifact-hash", "fresh-hash"], cwd);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /RUN_FINALIZED/);
});

test("gov finalize-run closes eligible machine gates from matching validator and review stages", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);

  const provider = path.join(cwd, "provider.json");
  fs.writeFileSync(provider, JSON.stringify({ output_hash: "provider-hash" }));
  assert.equal(run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "provider_raw_output", "--payload", provider], cwd).status, 0);

  const final = path.join(cwd, "final.json");
  fs.writeFileSync(final, JSON.stringify({ artifact_hash: "fresh-hash", output_hash: "fresh-hash" }));
  assert.equal(run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "final_markdown", "--payload", final], cwd).status, 0);

  const validator = path.join(cwd, "validator.json");
  fs.writeFileSync(validator, JSON.stringify({ artifact_hash: "fresh-hash", validator_passed: true, preview_issues: 0, quality_issue_codes: [] }));
  assert.equal(run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "validator_result", "--payload", validator], cwd).status, 0);

  const review = path.join(cwd, "review.json");
  fs.writeFileSync(review, JSON.stringify({
    artifact_hash: "fresh-hash",
    review_passed: true,
    evidence_level: "L4",
    profile_email: "operator@example.com",
    profile_evidence_timestamp_utc: new Date().toISOString(),
  }));
  assert.equal(run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "external_review_result", "--payload", review], cwd).status, 0);

  const finalized = run(["finalize-run", "--case", "release-readiness", "--run", "run1", "--artifact-hash", "fresh-hash"], cwd);
  assert.equal(finalized.status, 0, finalized.stderr);
  const state = JSON.parse(fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "state.generated.json"), "utf8"));
  assert.equal(state.closed_gates.includes("validator_passed"), true);
  assert.equal(state.closed_gates.includes("preview_issues_zero"), true);
  assert.equal(state.closed_gates.includes("gpt_pro_review_passed"), true);
  assert.equal(state.freshness_status.status, "fresh");
});

test("gov finalize-run closes custom machine gates from gates.yaml rules", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const gates = path.join(cwd, ".governance", "cases", "release-readiness", "gates.yaml");
  fs.writeFileSync(gates, [
    "required_stage_coverage:",
    "  per_final_section:",
    "    - final_markdown",
    "machine_gates:",
    "  - id: custom_review_green",
    "    status: open",
    "    source_stage: external_review_result",
    "    evidence_level_required: L4",
    "    artifact_hash_required: true",
    "    profile_email_required: operator@example.com",
    "    profile_evidence_max_age_minutes: 60",
    "    pass_if:",
    "      all:",
    "        - field: status",
    "          in: [approved]",
    "human_gates:",
    "  - id: release_approval",
    "    status: open",
    "",
  ].join("\n"));
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  const final = path.join(cwd, "final.json");
  fs.writeFileSync(final, JSON.stringify({ artifact_hash: "fresh-hash", output_hash: "fresh-hash" }));
  run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "final_markdown", "--payload", final], cwd);
  const review = path.join(cwd, "review.json");
  fs.writeFileSync(review, JSON.stringify({
    artifact_hash: "fresh-hash",
    status: "approved",
    evidence_level: "L4",
    profile_email: "operator@example.com",
    profile_evidence_timestamp_utc: new Date().toISOString(),
  }));
  run(["record-stage", "--case", "release-readiness", "--run", "run1", "--section", "intro", "--stage", "external_review_result", "--payload", review], cwd);
  const finalized = run(["finalize-run", "--case", "release-readiness", "--run", "run1", "--artifact-hash", "fresh-hash"], cwd);
  assert.equal(finalized.status, 0, finalized.stderr);
  const state = JSON.parse(fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "state.generated.json"), "utf8"));
  assert.equal(state.closed_gates.includes("custom_review_green"), true);
});

test("gov close-gate requires signed L5 human approval artifacts", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const bad = path.join(cwd, "bad-approval.json");
  fs.writeFileSync(bad, JSON.stringify({ case_id: "release-readiness", gate_id: "release_approval", evidence_level: "L0" }));
  const blocked = run(["close-gate", "--case", "release-readiness", "--gate", "release_approval", "--approval", bad], cwd);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stdout, /MISSING_HUMAN_GATE/);

  const good = path.join(cwd, "approval.json");
  fs.writeFileSync(good, JSON.stringify({
    case_id: "release-readiness",
    gate_id: "release_approval",
    approved_by: "human-operator",
    signed_at: new Date().toISOString(),
    statement: "Release approved for this governance case.",
    evidence_level: "L5",
    signature: "signed:release_approval:test",
  }));
  const closed = run(["close-gate", "--case", "release-readiness", "--gate", "release_approval", "--approval", good], cwd);
  assert.equal(closed.status, 0, closed.stderr);
  const state = JSON.parse(fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "state.generated.json"), "utf8"));
  assert.equal(state.closed_gates.includes("release_approval"), true);
});

test("gov sync-linear generates a packet without treating Linear as authority", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const result = run(["sync-linear", "--case", "release-readiness"], cwd);
  assert.equal(result.status, 0, result.stderr);
  const packet = fs.readFileSync(path.join(cwd, ".governance", "cases", "release-readiness", "linear_packet.generated.md"), "utf8");
  assert.match(packet, /Linear is not an approval surface/);
});

test("gov artifact-audit reports artifact producers and consumers", () => {
  const cwd = tmp();
  run(["init", "--case", "release-readiness"], cwd);
  const manifest = path.join(cwd, "manifest.json");
  fs.writeFileSync(manifest, JSON.stringify({ artifact_hash: "fresh-hash" }));
  run(["record-run", "--case", "release-readiness", "--run", "run1", "--manifest", manifest], cwd);
  const result = run(["artifact-audit", "--case", "release-readiness", "--json"], cwd);
  assert.equal(result.status, 0, result.stderr);
  const audit = JSON.parse(result.stdout);
  assert.equal(audit.case_id, "release-readiness");
  assert.equal(audit.latest_artifact_hash, "fresh-hash");
  assert.equal(audit.items.some((item) => item.path.endsWith("state.generated.json") && item.consumed_by.includes("check")), true);
  assert.equal(audit.runs.some((item) => item.path.endsWith("review_packet.json") && item.consumed_by.includes("generate-state")), true);
});

test("govctl status --debug-state shows legacy JSON sources", () => {
  const cwd = tmp();
  writeLegacyJsonGovernance(cwd);
  const result = runGovctl(["status", "--debug-state"], cwd);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Format:\s+pre-alpha-json/);
  assert.match(result.stdout, /case=CASE-LEGACY-001/);
  assert.match(result.stdout, /cases\/CASE-LEGACY-001\.json/);
  assert.match(result.stdout, /tickets\/T-LEGACY-001-R1\.json/);
});

test("govctl doctor plans legacy JSON migration", () => {
  const cwd = tmp();
  writeLegacyJsonGovernance(cwd);
  const check = runGovctl(["doctor", "check", "--json"], cwd);
  assert.equal(check.status, 0, check.stderr);
  const diagnostics = JSON.parse(check.stdout);
  assert.equal(diagnostics.state_debug.format, "pre-alpha-json");
  assert.equal(diagnostics.state_debug.active.case_id, "CASE-LEGACY-001");

  const plan = runGovctl(["doctor", "fix", "--plan", "--json"], cwd);
  assert.equal(plan.status, 0, plan.stderr);
  const repair = JSON.parse(plan.stdout);
  assert.equal(repair.actions.some((action) => action.id === "migrate-json-governance-to-yaml"), true);
});

test("govctl audit repair --plan reports broken ledger chain", () => {
  const cwd = tmp();
  const auditDir = path.join(cwd, ".governance", "audit");
  fs.mkdirSync(auditDir, { recursive: true });
  fs.writeFileSync(path.join(auditDir, "ledger.jsonl"), JSON.stringify({
    version: "gr.audit.v1",
    seq: 2,
    stream: "audit_event",
    record_id: "EV-1",
    prev_hash: "sha256:genesis",
    payload_hash: "sha256:not-checked-before-seq",
    entry_hash: "sha256:not-checked-before-seq",
    payload: { event: "broken" },
    actor: "system",
    created_at: "2026-01-01T00:00:00.000Z",
  }) + "\n");
  const result = runGovctl(["audit", "repair", "--plan", "--json"], cwd);
  assert.equal(result.status, 1);
  const plan = JSON.parse(result.stdout);
  assert.equal(plan.status, "invalid");
  assert.equal(plan.failure.reason, "Invalid sequence number.");
  assert.equal(plan.actions.some((action) => action.id === "rechain-ledger-suffix"), true);
});
