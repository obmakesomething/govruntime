/**
 * govctl audit - Inspect and verify the tamper-evident local audit ledger.
 */

import type { Command } from "commander";
import path from "node:path";
import chalk from "chalk";
import {
  createAuditCheckpoint,
  headPath,
  inspectLedgerRecord,
  ledgerPath,
  readAuditHead,
  verifyAuditLedger,
} from "@govruntime/govd";

export function registerAudit(program: Command): void {
  const auditCmd = program.command("audit").description("Inspect and verify the tamper-evident audit ledger");

  auditCmd
    .command("head")
    .description("Show .governance/audit/head.json")
    .option("--cwd <path>", "Working directory", process.cwd())
    .action((opts: { cwd: string }) => {
      const cwd = path.resolve(opts.cwd);
      const head = readAuditHead(cwd);
      console.log(chalk.bold.cyan("\nGovRuntime Audit Head\n"));
      console.log(`  Last seq:  ${head.last_seq}`);
      console.log(`  Last hash: ${head.last_hash}`);
      console.log(`  Updated:   ${head.updated_at}`);
      console.log("");
    });

  auditCmd
    .command("verify")
    .description("Verify ledger hash chain and head.json")
    .option("--cwd <path>", "Working directory", process.cwd())
    .action((opts: { cwd: string }) => {
      const cwd = path.resolve(opts.cwd);
      const result = verifyAuditLedger(cwd);
      if (result.ok) {
        console.log(chalk.green(`\nAudit ledger verified: ${result.checked} entr${result.checked === 1 ? "y" : "ies"}.\n`));
        return;
      }

      const failure = result.failure;
      console.log(chalk.red("\nAudit ledger verification failed\n"));
      if (failure) {
        console.log(`  First invalid seq: ${failure.seq}`);
        if (failure.stream) console.log(`  Stream:            ${failure.stream}`);
        if (failure.record_id) console.log(`  Record ID:         ${failure.record_id}`);
        console.log(`  Reason:            ${failure.reason}`);
        if (failure.expected !== undefined) console.log(`  Expected:          ${failure.expected}`);
        if (failure.actual !== undefined) console.log(`  Actual:            ${failure.actual}`);
        console.log(`  Interpretation:    ${failure.interpretation}`);
      }
      console.log("");
      process.exitCode = 1;
    });

  auditCmd
    .command("inspect")
    .description("Inspect one ledger envelope by sequence number")
    .requiredOption("--seq <number>", "Ledger sequence number")
    .option("--cwd <path>", "Working directory", process.cwd())
    .action((opts: { cwd: string; seq: string }) => {
      const cwd = path.resolve(opts.cwd);
      const seq = Number.parseInt(opts.seq, 10);
      const record = inspectLedgerRecord(cwd, seq);
      if (!record) {
        console.log(chalk.red(`\n  No ledger record found for seq ${opts.seq}.\n`));
        process.exitCode = 1;
        return;
      }
      console.log(JSON.stringify(record, null, 2));
    });

  auditCmd
    .command("checkpoint")
    .description("Create an unsigned local checkpoint for the current ledger tip")
    .option("--cwd <path>", "Working directory", process.cwd())
    .action((opts: { cwd: string }) => {
      const cwd = path.resolve(opts.cwd);
      try {
        const checkpoint = createAuditCheckpoint(cwd);
        console.log(chalk.bold.cyan("\nGovRuntime Audit Checkpoint\n"));
        console.log(`  From seq:  ${checkpoint.from_seq}`);
        console.log(`  To seq:    ${checkpoint.to_seq}`);
        console.log(`  Tip hash:  ${checkpoint.tip_hash}`);
        console.log(`  Signature: ${checkpoint.signature === null ? "null (not configured)" : "present"}`);
        console.log(`  File:      .governance/audit/checkpoints/checkpoint-${checkpoint.to_seq}.json`);
        console.log("");
      } catch (error) {
        console.log(chalk.red(`\n  Failed to create checkpoint: ${error instanceof Error ? error.message : String(error)}\n`));
        process.exitCode = 1;
      }
    });

  auditCmd
    .command("repair")
    .description("Plan audit ledger repairs without modifying files")
    .option("--cwd <path>", "Working directory", process.cwd())
    .option("--plan", "Print a repair plan without modifying files")
    .option("--json", "Emit JSON")
    .action((opts: { cwd: string; plan?: boolean; json?: boolean }) => {
      const cwd = path.resolve(opts.cwd);
      if (!opts.plan) {
        console.error("govctl audit repair currently requires --plan; no files were modified.");
        process.exitCode = 1;
        return;
      }
      const result = buildAuditRepairPlan(cwd);
      if (opts.json) {
        console.log(JSON.stringify(result, null, 2));
      } else {
        printAuditRepairPlan(result);
      }
      if (result.status === "invalid") process.exitCode = 1;
    });
}

function buildAuditRepairPlan(cwd: string) {
  const verification = verifyAuditLedger(cwd);
  const backups = [
    ledgerPath(cwd),
    headPath(cwd),
    path.join(cwd, ".governance", "audit", "checkpoints"),
  ];
  if (verification.ok) {
    return {
      status: "ok",
      cwd,
      mode: "plan",
      checked: verification.checked,
      failure: null,
      actions: [],
    };
  }

  const failure = verification.failure;
  const reason = failure?.reason ?? "Unknown audit verification failure.";
  const canRechain =
    reason === "Invalid sequence number." ||
    reason === "Invalid previous hash." ||
    reason === "Audit head sequence mismatch." ||
    reason === "Audit head hash mismatch.";
  return {
    status: "invalid",
    cwd,
    mode: "plan",
    checked: verification.checked,
    failure,
    actions: [
      {
        id: "backup-audit-state",
        level: 1,
        title: "Back up audit ledger, head, and checkpoints",
        would_touch: [],
        backup_required: backups,
        notes: ["Backups are required before any repair apply path can mutate audit state."],
      },
      {
        id: canRechain ? "rechain-ledger-suffix" : "manual-audit-review",
        level: 2,
        title: canRechain
          ? "Recompute ledger seq/prev_hash/entry_hash from the first invalid row onward"
          : "Review audit payload mismatch manually",
        would_touch: [ledgerPath(cwd), headPath(cwd)],
        backup_required: backups,
        notes: canRechain
          ? [
              "Preserve every remaining payload row.",
              "Rebuild envelope metadata from the first invalid row onward.",
              "Write an actions log with before/after hashes.",
              "State clearly that the chain was reconstructed from local rows, not externally re-anchored.",
              "No mutation is performed by --plan.",
            ]
          : [
              "Payload hash failures require choosing whether payload or recorded hash is authoritative.",
              "No mutation is performed by --plan.",
            ],
      },
    ],
  };
}

function printAuditRepairPlan(result: ReturnType<typeof buildAuditRepairPlan>): void {
  console.log(chalk.bold.cyan("\nGovRuntime Audit Repair Plan\n"));
  if (result.status === "ok") {
    console.log(chalk.green(`  Ledger is valid through ${result.checked} entr${result.checked === 1 ? "y" : "ies"}. No repair needed.\n`));
    return;
  }
  console.log(chalk.red("  Ledger is invalid."));
  if (result.failure) {
    console.log(`  First invalid seq: ${result.failure.seq}`);
    if (result.failure.stream) console.log(`  Stream:            ${result.failure.stream}`);
    if (result.failure.record_id) console.log(`  Record ID:         ${result.failure.record_id}`);
    console.log(`  Reason:            ${result.failure.reason}`);
    if (result.failure.expected !== undefined) console.log(`  Expected:          ${result.failure.expected}`);
    if (result.failure.actual !== undefined) console.log(`  Actual:            ${result.failure.actual}`);
    console.log(`  Interpretation:    ${result.failure.interpretation}`);
  }
  console.log("");
  for (const action of result.actions) {
    console.log(`  ${chalk.bold(action.id)} (level ${action.level})`);
    console.log(`    ${action.title}`);
    if (action.backup_required.length > 0) {
      console.log("    Backup required:");
      for (const filePath of action.backup_required) console.log(`      - ${filePath}`);
    }
    for (const note of action.notes) console.log(`    Note: ${note}`);
    console.log("");
  }
}
