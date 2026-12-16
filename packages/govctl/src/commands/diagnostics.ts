import fs from "node:fs";
import path from "node:path";
import type { GovernanceState } from "@govruntime/govd";
import { govPath } from "@govruntime/govd";

export type GovernanceFormat = "case-folder" | "legacy-yaml" | "pre-alpha-json" | "mixed" | "empty" | "unknown";

export interface GovernanceSourceDebug {
  cwd: string;
  governance_dir: string;
  governance_dir_exists: boolean;
  format: GovernanceFormat;
  files_read: string[];
  files_present: string[];
  ignored_or_unsupported: string[];
  counts: {
    cases: number;
    tickets: number;
    branches: number;
    precedents: number;
    decisions: number;
    invariants: number;
    case_folders: number;
    legacy_yaml_cases: number;
    legacy_json_cases: number;
    legacy_yaml_tickets: number;
    legacy_json_tickets: number;
  };
  active: {
    case_id: string | null;
    ticket_id: string | null;
    branch: string | null;
  };
}

export function buildStateDebug(cwd: string, state: GovernanceState): GovernanceSourceDebug {
  const governanceDir = govPath(cwd);
  const caseFolderNames = listDir(govPath(cwd, "cases")).filter((entry) =>
    isDirectory(path.join(govPath(cwd, "cases"), entry)) && exists(path.join(govPath(cwd, "cases"), entry, "case.yaml"))
  );
  const caseFileNames = listDir(govPath(cwd, "cases")).filter((entry) => isFile(path.join(govPath(cwd, "cases"), entry)));
  const ticketFileNames = listDir(govPath(cwd, "tickets")).filter((entry) => isFile(path.join(govPath(cwd, "tickets"), entry)));
  const legacyYamlCases = caseFileNames.filter((entry) => entry.endsWith(".yaml") || entry.endsWith(".yml"));
  const legacyJsonCases = caseFileNames.filter((entry) => entry.endsWith(".json"));
  const legacyYamlTickets = ticketFileNames.filter((entry) => entry.endsWith(".yaml") || entry.endsWith(".yml"));
  const legacyJsonTickets = ticketFileNames.filter((entry) => entry.endsWith(".json"));

  const present = [
    "current.json",
    "current.yaml",
    "constitution.yaml",
    "constitution.json",
    "branches/branch_ledger.yaml",
    "branches/branch_ledger.json",
    "audit/ledger.jsonl",
    "audit/head.json",
  ].filter((relativePath) => exists(govPath(cwd, ...relativePath.split("/"))));

  const filesRead = [
    ...present.filter((relativePath) => relativePath !== "current.yaml"),
    ...legacyYamlCases.map((entry) => `cases/${entry}`),
    ...legacyJsonCases.map((entry) => `cases/${entry}`),
    ...legacyYamlTickets.map((entry) => `tickets/${entry}`),
    ...legacyJsonTickets.map((entry) => `tickets/${entry}`),
    ...caseFolderNames.flatMap((entry) => [
      `cases/${entry}/case.yaml`,
      `cases/${entry}/events.jsonl`,
      `cases/${entry}/state.generated.json`,
    ].filter((relativePath) => exists(govPath(cwd, ...relativePath.split("/"))))),
  ];

  const ignored = [
    exists(govPath(cwd, "current.yaml")) ? "current.yaml (current loader reads current.json)" : null,
  ].filter((entry): entry is string => Boolean(entry));

  return {
    cwd,
    governance_dir: governanceDir,
    governance_dir_exists: exists(governanceDir),
    format: detectGovernanceFormat({
      governanceDirExists: exists(governanceDir),
      caseFolderCount: caseFolderNames.length,
      yamlCaseCount: legacyYamlCases.length,
      jsonCaseCount: legacyJsonCases.length,
      yamlTicketCount: legacyYamlTickets.length,
      jsonTicketCount: legacyJsonTickets.length,
      currentJson: exists(govPath(cwd, "current.json")),
    }),
    files_read: filesRead.sort(),
    files_present: present.sort(),
    ignored_or_unsupported: ignored,
    counts: {
      cases: state.cases.length,
      tickets: state.tickets.length,
      branches: state.branch_ledger.branches.length,
      precedents: state.precedents.length,
      decisions: state.decisions.length,
      invariants: state.invariants.length,
      case_folders: caseFolderNames.length,
      legacy_yaml_cases: legacyYamlCases.length,
      legacy_json_cases: legacyJsonCases.length,
      legacy_yaml_tickets: legacyYamlTickets.length,
      legacy_json_tickets: legacyJsonTickets.length,
    },
    active: {
      case_id: state.active_case?.case_id ?? null,
      ticket_id: state.active_ticket?.ticket_id ?? null,
      branch: state.active_branch?.branch ?? null,
    },
  };
}

function detectGovernanceFormat(input: {
  governanceDirExists: boolean;
  caseFolderCount: number;
  yamlCaseCount: number;
  jsonCaseCount: number;
  yamlTicketCount: number;
  jsonTicketCount: number;
  currentJson: boolean;
}): GovernanceFormat {
  const hasCaseFolder = input.caseFolderCount > 0;
  const hasYaml = input.yamlCaseCount > 0 || input.yamlTicketCount > 0;
  const hasJson = input.currentJson || input.jsonCaseCount > 0 || input.jsonTicketCount > 0;
  const kindCount = [hasCaseFolder, hasYaml, hasJson].filter(Boolean).length;
  if (kindCount > 1) return "mixed";
  if (hasCaseFolder) return "case-folder";
  if (hasJson) return "pre-alpha-json";
  if (hasYaml) return "legacy-yaml";
  return input.governanceDirExists ? "empty" : "unknown";
}

function listDir(dirPath: string): string[] {
  try {
    return fs.readdirSync(dirPath);
  } catch {
    return [];
  }
}

function exists(filePath: string): boolean {
  if (!filePath) return false;
  return fs.existsSync(filePath);
}

function isDirectory(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isDirectory();
  } catch {
    return false;
  }
}

function isFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}
