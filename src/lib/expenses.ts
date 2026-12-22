/** Expense categories (labels under `expenses.categories.*`). */
export const EXPENSE_CATEGORIES = [
  "rent",
  "salaries",
  "utilities",
  "equipment",
  "maintenance",
  "cleaning",
  "marketing",
  "taxes",
  "supplies",
  "other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];
