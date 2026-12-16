/**
 * govctl doctor - Read-only diagnostics and repair planning for local governance state.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import chalk from "chalk";
import type { Command } from "commander";
import {
  govPath,
  headPath,
  ledgerPath,
  loadState,
  verifyAuditLedger,
} from "@govruntime/govd";
import { buildStateDebug, type GovernanceSourceDebug } from "./diagnostics.js";

type FindingStatus = "ok" | "warn" | "fail";

interface DoctorFinding {
  code: string;
  status: FindingStatus;
  message: string;
  evidence?: Record<string, unknown>;
}

interface DoctorCheck {
  status: FindingStatus;
  cwd: string;
  findings: DoctorFinding[];
  state_debug: GovernanceSourceDebug;
}

interface RepairAction {
  id: string;
  level: 1 | 2 | 3 | 4;
  title: string;
  reason: string;
  would_touch: string[];
  backup_required: string[];
  commands?: string[];
  notes: string[];
}

export function registerDoctor(program: Command): void {
  const doctor = program.command("doctor").description("Diagnose and plan repairs for local GovRuntime state");

  doctor
    .command("check")
    .description("Run read-only diagnostics")
    .option("--cwd <path>", "Working directory", process.cwd())
    .option("--json", "Emit JSON")
    .action((opts: { cwd: string; json?: boolean }) => {
      const cwd = path.resolve(opts.cwd);
      const result = runDoctorCheck(cwd);
      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        printDoctorCheck(result);
      }
      if (result.status === "fail") process.exitCode = 1;
    });

  doctor
    .command("fix")
    .description("Plan safe repairs; mutation is intentionally not enabled yet")
    .option("--cwd <path>", "Working directory", process.cwd())
    .option("--plan", "Print a repair plan without modifying files")
    .option("--json", "Emit JSON")
    .action((opts: { cwd: string; plan?: boolean; json?: boolean }) => {
      const cwd = path.resolve(opts.cwd);
      if (!opts.plan) {
        console.error("govctl doctor fix currently requires --plan; no files were modified.");
        process.exitCode = 1;
        return;
      }
      const check = runDoctorCheck(cwd);
      const result = {
        status: check.status,
        cwd,
        mode: "plan",
        actions: buildRepairPlan(cwd, check),
        findings: check.findings,
      };
      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        printRepairPlan(result.actions);
      }
      if (check.status === "fail") process.exitCode = 1;
    });
}

function runDoctorCheck(cwd: string): DoctorCheck {
  const state = loadState(cwd);
  const stateDebug = buildStateDebug(cwd, state);
  const findings: DoctorFinding[] = [];

  findings.push({
    code: "governance_dir",
    status: stateDebug.governance_dir_exists ? "ok" : "fail",
    message: stateDebug.governance_dir_exists ? ".governance is present." : ".governance is missing.",
    evidence: { path: stateDebug.governance_dir },
  });

  findings.push({
    code: "state_format",
    status: stateDebug.format === "mixed" ? "warn" : "ok",
    message: `Governance state format: ${stateDebug.format}.`,
    evidence: {
      case_folders: stateDebug.counts.case_folders,
      legacy_yaml_cases: stateDebug.counts.legacy_yaml_cases,
      legacy_json_cases: stateDebug.counts.legacy_json_cases,
      legacy_yaml_tickets: stateDebug.counts.legacy_yaml_tickets,
      legacy_json_tickets: stateDebug.counts.legacy_json_tickets,
    },
  });

  findings.push({
    code: "active_state",
    status: state.active_case && state.active_ticket ? "ok" : "warn",
    message: state.active_case && state.active_ticket
      ? "Active case and ticket are readable."
      : "Active case or ticket is not selected.",
    evidence: stateDebug.active,
  });

  findings.push(checkAudit(cwd));
  findings.push(...checkPackageRuntime(cwd));
  findings.push(checkPathSurface());

  return {
    status: foldStatus(findings),
    cwd,
    findings,
    state_debug: stateDebug,
  };
}

function checkAudit(cwd: string): DoctorFinding {
  if (!fs.existsSync(ledgerPath(cwd))) {
    return {
      code: "audit_ledger",
      status: "warn",
      message: "Audit ledger is not present yet.",
      evidence: { path: ledgerPath(cwd) },
    };
  }
  const result = verifyAuditLedger(cwd);
  if (result.ok) {
    return {
      code: "audit_ledger",
      status: "ok",
      message: `Audit ledger verifies through ${result.checked} entr${result.checked === 1 ? "y" : "ies"}.`,
      evidence: { checked: result.checked, head: result.head },
    };
  }
  return {
    code: "audit_ledger",
    status: "fail",
    message: result.failure?.reason ?? "Audit ledger verification failed.",
    evidence: {
      checked: result.checked,
      failure: result.failure,
      ledger: ledgerPath(cwd),
      head: headPath(cwd),
    },
  };
}

function checkPackageRuntime(cwd: string): DoctorFinding[] {
  const pkg = readPackageJson(path.join(cwd, "package.json"));
  if (pkg?.name !== "govruntime") return [];
  const missing: string[] = [];
  for (const relativePath of [
    "node_modules",
    "packages/govd/dist/index.js",
    "packages/govctl/dist/index.js",
  ]) {
    if (!fs.existsSync(path.join(cwd, relativePath))) missing.push(relativePath);
  }
  if (missing.length === 0) {
    return [{
      code: "package_runtime",
      status: "ok",
      message: "GovRuntime package dependencies and dist entrypoints are present.",
    }];
  }
  return [{
    code: "package_runtime",
    status: "warn",
    message: "GovRuntime package runtime has missing dependency/build outputs.",
    evidence: { missing },
  }];
}

function checkPathSurface(): DoctorFinding {
  const resolved = spawnSync("sh", ["-lc", "command -v govctl || true"], { encoding: "utf8" }).stdout.trim();
  return {
    code: "path_surface",
    status: resolved ? "ok" : "warn",
    message: resolved ? "govctl is discoverable on PATH." : "govctl is not discoverable on PATH; use package scripts or install/link the CLI.",
    evidence: { resolved: resolved || null },
  };
}

function buildRepairPlan(cwd: string, check: DoctorCheck): RepairAction[] {
  const actions: RepairAction[] = [];
  const debug = check.state_debug;
  if (!debug.governance_dir_exists) {
    actions.push({
      id: "initialize-governance",
      level: 1,
      title: "Initialize .governance",
      reason: ".governance is missing.",
      would_touch: [govPath(cwd)],
      backup_required: [],
      commands: ["govctl init --cwd <repo>"],
      notes: ["Requires a human-selected case title/objective before apply."],
    });
  }
  if (debug.format === "pre-alpha-json" || debug.format === "mixed") {
    actions.push({
      id: "migrate-json-governance-to-yaml",
      level: 2,
      title: "Migrate pre-alpha JSON governance state to YAML",
      reason: "Legacy JSON is readable for compatibility, but YAML is the current durable format.",
      would_touch: [
        govPath(cwd, "constitution.yaml"),
        govPath(cwd, "cases"),
        govPath(cwd, "tickets"),
        govPath(cwd, "branches", "branch_ledger.yaml"),
      ],
      backup_required: [
        govPath(cwd, "current.json"),
        govPath(cwd, "constitution.json"),
        govPath(cwd, "cases"),
        govPath(cwd, "tickets"),
        govPath(cwd, "branches", "branch_ledger.json"),
      ],
      notes: [
        "Plan-only mode does not rewrite files.",
        "A safe apply path should preserve original JSON files until the YAML output is verified.",
      ],
    });
  }
  const audit = check.findings.find((finding) => finding.code === "audit_ledger");
  if (audit?.status === "fail") {
    actions.push(buildAuditRepairAction(cwd, audit));
  }
  const packageFinding = check.findings.find((finding) => finding.code === "package_runtime");
  const missing = packageFinding?.evidence?.["missing"];
  if (Array.isArray(missing) && missing.length > 0) {
    actions.push({
      id: "rebuild-govruntime-package",
      level: 1,
      title: "Install dependencies and rebuild GovRuntime package outputs",
      reason: "Fresh checkouts need dependencies and dist outputs before package-level tests can import them.",
      would_touch: [
        path.join(cwd, "node_modules"),
        path.join(cwd, "packages", "govd", "dist"),
        path.join(cwd, "packages", "govctl", "dist"),
      ],
      backup_required: [],
      commands: ["pnpm install --frozen-lockfile", "pnpm build"],
      notes: ["This repairs derived local state only."],
    });
  }
  return actions;
}

function buildAuditRepairAction(cwd: string, finding: DoctorFinding): RepairAction {
  const failure = finding.evidence?.["failure"] as Record<string, unknown> | undefined;
  const reason = typeof failure?.["reason"] === "string" ? failure["reason"] : finding.message;
  const canRechain = reason === "Invalid sequence number." || reason === "Invalid previous hash." || reason === "Audit head sequence mismatch." || reason === "Audit head hash mismatch.";
  return {
    id: "repair-audit-ledger-chain",
    level: 2,
    title: "Repair audit ledger sequence/hash chain",
    reason,
    would_touch: [
      ledgerPath(cwd),
      headPath(cwd),
      path.join(govPath(cwd, "audit"), ".doctor"),
    ],
    backup_required: [
      ledgerPath(cwd),
      headPath(cwd),
      path.join(govPath(cwd, "audit"), "checkpoints"),
    ],
    notes: canRechain
      ? [
          "A safe apply path can rebuild envelope seq/prev_hash/entry_hash from the first invalid row onward while preserving payloads.",
          "The repair record must state that evidence continuity was reconstructed from remaining local rows.",
          "No mutation is performed by --plan.",
        ]
      : [
          "Payload hash failures are not automatically repairable without choosing whether payload or recorded hash is authoritative.",
          "No mutation is performed by --plan.",
        ],
  };
}

function foldStatus(findings: DoctorFinding[]): FindingStatus {
  if (findings.some((finding) => finding.status === "fail")) return "fail";
  if (findings.some((finding) => finding.status === "warn")) return "warn";
  return "ok";
}

function readPackageJson(filePath: string): { name?: string } | null {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8")) as { name?: string };
  } catch {
    return null;
  }
}

function printDoctorCheck(result: DoctorCheck): void {
  console.log(chalk.bold.cyan("\nGovRuntime Doctor Check\n"));
  console.log(`  Status: ${colorStatus(result.status)}`);
  console.log(`  CWD:    ${result.cwd}`);
  console.log("");
  for (const finding of result.findings) {
    console.log(`  ${colorStatus(finding.status)} ${finding.code}: ${finding.message}`);
  }
  console.log("");
}

function printRepairPlan(actions: RepairAction[]): void {
  console.log(chalk.bold.cyan("\nGovRuntime Doctor Repair Plan\n"));
  if (actions.length === 0) {
    console.log(`  ${chalk.green("No repair actions proposed.")}\n`);
    return;
  }
  for (const action of actions) {
    console.log(`  ${chalk.bold(action.id)} (level ${action.level})`);
    console.log(`    ${action.title}`);
    console.log(`    Reason: ${action.reason}`);
    if (action.would_touch.length > 0) {
      console.log("    Would touch:");
      for (const filePath of action.would_touch) console.log(`      - ${filePath}`);
    }
    if (action.backup_required.length > 0) {
      console.log("    Backup required:");
      for (const filePath of action.backup_required) console.log(`      - ${filePath}`);
    }
    for (const note of action.notes) console.log(`    Note: ${note}`);
    console.log("");
  }
}

function colorStatus(status: FindingStatus): string {
  if (status === "ok") return chalk.green(status);
  if (status === "warn") return chalk.yellow(status);
  return chalk.red(status);
}
