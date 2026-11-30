/*
 * The writes the owner approved for the first Mobile release (2026-11-30), one approval file each in
 * docs/mobile/approvals/<operation>.md. Tests pin the shipped APPROVED line to exactly this list, so
 * opening or closing any write is a visible, reviewed change here and in src/mobile/data/writeGate.js.
 */
export const LAUNCH_WRITES = Object.freeze([
  "transaction.expense",
  "transaction.income",
  "transfer.create",
  "goal.create",
  "goal.contribution",
  "goal.withdrawal",
  "account.create",
  "budget.create",
  "category.create",
]);

/** The exact APPROVED line in src/mobile/data/writeGate.js. */
export const APPROVED_LINE = `const APPROVED = Object.freeze([${LAUNCH_WRITES.map((operation) => `"${operation}"`).join(", ")}]);`;
