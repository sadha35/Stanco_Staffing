export type FilterFieldType = "text" | "number" | "date" | "dropdown" | "boolean";

export type FilterOperator =
  | "equals"
  | "not_equals"
  | "contains"
  | "not_contains"
  | "starts_with"
  | "gt"
  | "lt"
  | "between"
  | "before"
  | "after"
  | "is_empty"
  | "is_not_empty";

export interface FilterFieldDefinition {
  key: string;
  label: string;
  type: FilterFieldType;
  options?: Array<{ value: string; label: string }>;
}

export interface FilterCondition {
  id: string;
  field: string;
  operator: FilterOperator;
  value?: string;
  valueTo?: string;
}

export interface FilterGroup {
  logic: "AND" | "OR";
  conditions: FilterCondition[];
}

export const OPERATORS_BY_TYPE: Record<
  FilterFieldType,
  Array<{ value: FilterOperator; label: string }>
> = {
  text: [
    { value: "contains", label: "Contains" },
    { value: "not_contains", label: "Does Not Contain" },
    { value: "equals", label: "Equals" },
    { value: "not_equals", label: "Not Equals" },
    { value: "starts_with", label: "Starts With" },
    { value: "is_empty", label: "Is Empty" },
    { value: "is_not_empty", label: "Is Not Empty" },
  ],
  number: [
    { value: "equals", label: "Equals" },
    { value: "not_equals", label: "Not Equals" },
    { value: "gt", label: "Greater Than" },
    { value: "lt", label: "Less Than" },
    { value: "between", label: "Between" },
    { value: "is_empty", label: "Is Empty" },
    { value: "is_not_empty", label: "Is Not Empty" },
  ],
  date: [
    { value: "equals", label: "On Date" },
    { value: "before", label: "Before" },
    { value: "after", label: "After" },
    { value: "between", label: "Between" },
    { value: "is_empty", label: "Is Empty" },
    { value: "is_not_empty", label: "Is Not Empty" },
  ],
  dropdown: [
    { value: "equals", label: "Equals" },
    { value: "not_equals", label: "Not Equals" },
    { value: "is_empty", label: "Is Empty" },
    { value: "is_not_empty", label: "Is Not Empty" },
  ],
  boolean: [
    { value: "equals", label: "Is" },
    { value: "not_equals", label: "Is Not" },
  ],
};

export function parseFilterParam(raw: string | null | undefined): FilterGroup {
  if (!raw) return { logic: "AND", conditions: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<FilterGroup>;
    const logic = parsed.logic === "OR" ? "OR" : "AND";
    const conditions = Array.isArray(parsed.conditions)
      ? parsed.conditions.filter(
          (c): c is FilterCondition =>
            Boolean(c && typeof c.field === "string" && typeof c.operator === "string")
        )
      : [];
    return { logic, conditions };
  } catch {
    return { logic: "AND", conditions: [] };
  }
}

function normalizeDateStr(val: unknown): string {
  if (!val) return "";
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? "" : val.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (!s) return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : d.toISOString().slice(0, 10);
}

export function evaluateCondition(
  rawValue: unknown,
  condition: FilterCondition,
  fieldType: FilterFieldType
): boolean {
  const op = condition.operator;
  const valStr = rawValue === null || rawValue === undefined ? "" : String(rawValue).trim();
  const isEmpty = valStr === "";

  if (op === "is_empty") return isEmpty;
  if (op === "is_not_empty") return !isEmpty;

  const target = (condition.value ?? "").trim();
  const targetTo = (condition.valueTo ?? "").trim();

  if (fieldType === "boolean") {
    const actualBool =
      typeof rawValue === "boolean"
        ? rawValue
        : ["true", "1", "yes", "active"].includes(valStr.toLowerCase());
    const targetBool = ["true", "1", "yes", "active"].includes(target.toLowerCase());
    return op === "not_equals" ? actualBool !== targetBool : actualBool === targetBool;
  }

  if (fieldType === "number") {
    if (isEmpty) return false;
    const actualNum = Number(rawValue);
    const targetNum = Number(target);
    if (Number.isNaN(actualNum)) return false;
    if (op === "between") {
      const toNum = Number(targetTo);
      if (Number.isNaN(targetNum) || Number.isNaN(toNum)) return true;
      return actualNum >= Math.min(targetNum, toNum) && actualNum <= Math.max(targetNum, toNum);
    }
    if (Number.isNaN(targetNum)) return true;
    if (op === "equals") return actualNum === targetNum;
    if (op === "not_equals") return actualNum !== targetNum;
    if (op === "gt") return actualNum > targetNum;
    if (op === "lt") return actualNum < targetNum;
    return true;
  }

  if (fieldType === "date") {
    const actualDate = normalizeDateStr(rawValue);
    const targetDate = normalizeDateStr(target);
    if (!actualDate) return false;
    if (op === "between") {
      const toDate = normalizeDateStr(targetTo);
      if (!targetDate && !toDate) return true;
      if (targetDate && actualDate < targetDate) return false;
      if (toDate && actualDate > toDate) return false;
      return true;
    }
    if (!targetDate) return true;
    if (op === "equals") return actualDate === targetDate;
    if (op === "before") return actualDate < targetDate;
    if (op === "after") return actualDate > targetDate;
    return true;
  }

  // text & dropdown
  const a = valStr.toLowerCase();
  const b = target.toLowerCase();
  if (!b) return true;
  if (op === "equals") return a === b;
  if (op === "not_equals") return a !== b;
  if (op === "contains") return a.includes(b);
  if (op === "not_contains") return !a.includes(b);
  if (op === "starts_with") return a.startsWith(b);
  return true;
}

export function applyFilterGroup<T>(
  items: T[],
  group: FilterGroup,
  fieldGetters: Record<string, { type: FilterFieldType; get: (item: T) => unknown }>
): T[] {
  const active = group.conditions.filter((c) => {
    if (!fieldGetters[c.field]) return false;
    if (c.operator === "is_empty" || c.operator === "is_not_empty") return true;
    if (c.operator === "between") return Boolean(c.value?.trim() || c.valueTo?.trim());
    return Boolean(c.value?.trim());
  });

  if (active.length === 0) return items;

  return items.filter((item) => {
    if (group.logic === "OR") {
      return active.some((cond) => {
        const meta = fieldGetters[cond.field];
        return evaluateCondition(meta.get(item), cond, meta.type);
      });
    }
    return active.every((cond) => {
      const meta = fieldGetters[cond.field];
      return evaluateCondition(meta.get(item), cond, meta.type);
    });
  });
}
