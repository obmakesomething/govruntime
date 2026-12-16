import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  loadState,
  validateDocumentPathLiterals,
  validateHookPathLiterals,
} from "../dist/index.js";

function makeGovernanceFixture() {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "govruntime-fixture-"));
  fs.mkdirSync(path.join(cwd, ".governance", "statutes"), { recursive: true });
  fs.mkdirSync(path.join(cwd, "src"), { recursive: true });
  fs.writeFileSync(path.join(cwd, "src", "app.ts"), "export const ok = true;\n", "utf8");
  fs.writeFileSync(
    path.join(cwd, ".governance", "constitution.yaml"),
    [
      "version: '0.1'",
      "runtime:",
      "  namespace: '@govruntime'",
      "  product_mode: development",
      "  enforcement_mode: advisory",
      "  path_validation:",
      "    enabled: true",
      "    check_tool_inputs: true",
      "    check_document_literals: true",
      "",
    ].join("\n"),
    "utf8"
  );
  return cwd;
}

test("loads runtime config from a .governance fixture", () => {
  const cwd = makeGovernanceFixture();
  const state = loadState(cwd);

  assert.equal(state.runtime_config.namespace, "@govruntime");
  assert.equal(state.runtime_config.product_mode, "development");
  assert.equal(state.runtime_config.enforcement_mode, "advisory");
  assert.equal(state.runtime_config.path_validation.enabled, true);
});

test("loads pre-alpha JSON governance state", () => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "govruntime-json-fixture-"));
  fs.mkdirSync(path.join(cwd, ".governance", "cases"), { recursive: true });
  fs.mkdirSync(path.join(cwd, ".governance", "tickets"), { recursive: true });
  fs.mkdirSync(path.join(cwd, ".governance", "branches"), { recursive: true });
  fs.writeFileSync(path.join(cwd, ".governance", "constitution.json"), JSON.stringify({ version: "0.1" }));
  fs.writeFileSync(path.join(cwd, ".governance", "current.json"), JSON.stringify({
    active_case_id: "CASE-2026-05-24-001",
    active_ticket_id: "T-GOV-001-R1",
    active_branch: "codex/int/20260524-governance-runtime",
  }));
  fs.writeFileSync(path.join(cwd, ".governance", "cases", "CASE-2026-05-24-001.json"), JSON.stringify({
    case_id: "CASE-2026-05-24-001",
    status: "open",
    title: "Apply governance runtime",
    issue: "Can repo-local governance state be loaded?",
    active_ticket_id: "T-GOV-001-R1",
    created_at: "2026-05-24T00:00:00.000Z",
  }));
  fs.writeFileSync(path.join(cwd, ".governance", "tickets", "T-GOV-001-R1.json"), JSON.stringify({
    ticket_id: "T-GOV-001-R1",
    case_id: "CASE-2026-05-24-001",
    status: "in_progress",
    title: "Create governance runtime MVP",
    objective: "Load old JSON state",
    acceptance_criteria: ["status shows active ticket"],
    validation_plan: ["govctl status"],
    created_at: "2026-05-24T00:00:00.000Z",
  }));
  fs.writeFileSync(path.join(cwd, ".governance", "branches", "branch_ledger.json"), JSON.stringify({
    branches: [{
      branch: "codex/int/20260524-governance-runtime",
      worktree: cwd,
      case_id: "CASE-2026-05-24-001",
      ticket_id: "T-GOV-001-R1",
      branch_type: "verification_governance_mvp",
      status: "active",
      reason_created: ["legacy JSON fixture"],
      intended_scope: [".governance/**"],
      forbidden_scope: ["src/**"],
      exit_conditions: ["govctl status works"],
      created_at: "2026-05-24T00:00:00.000Z",
    }],
  }));

  const state = loadState(cwd);
  assert.equal(state.active_case?.case_id, "CASE-2026-05-24-001");
  assert.equal(state.active_ticket?.ticket_id, "T-GOV-001-R1");
  assert.equal(state.active_ticket?.status, "IN_PROGRESS");
  assert.equal(state.active_branch?.branch, "codex/int/20260524-governance-runtime");
  assert.deepEqual(state.active_branch?.exit_conditions.merge_when, ["govctl status works"]);
});

test("validates tool input path literals against the fixture root", () => {
  const cwd = makeGovernanceFixture();
  const state = loadState(cwd);

  const findings = validateHookPathLiterals(
    {
      platform: "codex",
      hook_event_name: "PreToolUse",
      session_id: "test-session",
      cwd,
      tool_name: "Read",
      tool_input: { file_path: "src/missing.ts" },
      metadata: {},
      raw: {},
    },
    state
  );

  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, "warn");
  assert.match(findings[0].reason, /does not resolve/);
});

test("allows missing write targets for write-intent tools", () => {
  const cwd = makeGovernanceFixture();
  const state = loadState(cwd);

  const findings = validateHookPathLiterals(
    {
      platform: "codex",
      hook_event_name: "PreToolUse",
      session_id: "test-session",
      cwd,
      tool_name: "Write",
      tool_input: { file_path: "src/new-file.ts" },
      metadata: {},
      raw: {},
    },
    state
  );

  assert.deepEqual(findings, []);
});

test("validates markdown document path literals", () => {
  const cwd = makeGovernanceFixture();
  const state = loadState(cwd);

  const findings = validateDocumentPathLiterals("Read `src/app.ts` and `src/missing.ts`.", state);

  assert.equal(findings.length, 1);
  assert.equal(findings[0].literal, "src/missing.ts");
  assert.equal(findings[0].severity, "warn");
});
