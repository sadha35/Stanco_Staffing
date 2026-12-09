"use client";

import { useState } from "react";
import {
  Columns3,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  OPERATORS_BY_TYPE,
  type FilterCondition,
  type FilterFieldDefinition,
  type FilterGroup,
  type FilterOperator,
} from "@/lib/filter-engine";

export interface ColumnToggleDef {
  key: string;
  label: string;
}

interface AdvancedFilterBarProps {
  search: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  fields: FilterFieldDefinition[];
  filterGroup: FilterGroup;
  onFilterGroupChange: (group: FilterGroup) => void;
  columns?: ColumnToggleDef[];
  visibleColumns?: string[];
  onVisibleColumnsChange?: (cols: string[]) => void;
  onExport?: (format: "xlsx" | "csv") => void;
  exportSource?: string;
  exportDateFrom?: string;
  exportDateTo?: string;
  exporting?: boolean;
  onOpenReportBuilder?: () => void;
  extraControls?: React.ReactNode;
}

export function AdvancedFilterBar({
  search,
  onSearchChange,
  searchPlaceholder = "Search records...",
  fields,
  filterGroup,
  onFilterGroupChange,
  columns,
  visibleColumns,
  onVisibleColumnsChange,
  onExport,
  exportSource,
  exportDateFrom,
  exportDateTo,
  exporting = false,
  onOpenReportBuilder,
  extraControls,
}: AdvancedFilterBarProps) {
  const [filterOpen, setFilterOpen] = useState(false);
  const [colsOpen, setColsOpen] = useState(false);
  const [draft, setDraft] = useState<FilterGroup>(filterGroup);

  // Export Preview Modal state
  const [previewFormat, setPreviewFormat] = useState<"xlsx" | "csv" | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewData, setPreviewData] = useState<{
    columns: Array<{ key: string; label: string }>;
    totalRows: number;
    previewRows: Array<Record<string, unknown>>;
  } | null>(null);

  const openExportPreview = async (format: "xlsx" | "csv") => {
    if (!onExport) return;
    if (!exportSource) {
      onExport(format);
      return;
    }
    setPreviewFormat(format);
    setPreviewLoading(true);
    setPreviewError("");
    setPreviewData(null);
    try {
      const res = await fetch("/api/reports/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: exportSource,
          format: "json",
          search,
          filters: JSON.stringify(filterGroup),
          fields: visibleColumns && visibleColumns.length > 0 ? visibleColumns : undefined,
          dateFrom: exportDateFrom || undefined,
          dateTo: exportDateTo || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setPreviewError(json.error || "Could not load export preview.");
      } else {
        setPreviewData({
          columns: json.columns || [],
          totalRows: json.totalRows ?? 0,
          previewRows: json.previewRows || [],
        });
      }
    } catch {
      setPreviewError("Network error loading export preview.");
    } finally {
      setPreviewLoading(false);
    }
  };

  const openFilterPanel = () => {
    setDraft(
      filterGroup.conditions.length > 0
        ? filterGroup
        : {
            logic: filterGroup.logic,
            conditions:
              fields.length > 0
                ? [
                    {
                      id: `cond-${Date.now()}`,
                      field: fields[0].key,
                      operator: OPERATORS_BY_TYPE[fields[0].type][0].value,
                      value: "",
                    },
                  ]
                : [],
          }
    );
    setFilterOpen((v) => !v);
    setColsOpen(false);
  };

  const addCondition = () => {
    if (fields.length === 0) return;
    const f = fields[0];
    setDraft((prev) => ({
      ...prev,
      conditions: [
        ...prev.conditions,
        {
          id: `cond-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          field: f.key,
          operator: OPERATORS_BY_TYPE[f.type][0].value,
          value: "",
          valueTo: "",
        },
      ],
    }));
  };

  const updateCondition = (id: string, patch: Partial<FilterCondition>) => {
    setDraft((prev) => ({
      ...prev,
      conditions: prev.conditions.map((c) => {
        if (c.id !== id) return c;
        const next = { ...c, ...patch };
        if (patch.field) {
          const def = fields.find((f) => f.key === patch.field);
          if (def) {
            const ops = OPERATORS_BY_TYPE[def.type];
            if (!ops.some((o) => o.value === next.operator)) {
              next.operator = ops[0].value;
            }
            next.value = def.type === "boolean" ? "true" : "";
            next.valueTo = "";
          }
        }
        return next;
      }),
    }));
  };

  const removeDraftCondition = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      conditions: prev.conditions.filter((c) => c.id !== id),
    }));
  };

  const applyDraft = () => {
    const cleaned = draft.conditions.filter((c) => {
      if (c.operator === "is_empty" || c.operator === "is_not_empty") return true;
      if (c.operator === "between") return Boolean(c.value?.trim() || c.valueTo?.trim());
      return Boolean(c.value?.trim());
    });
    onFilterGroupChange({ logic: draft.logic, conditions: cleaned });
    setFilterOpen(false);
  };

  const resetAllFilters = () => {
    const empty: FilterGroup = { logic: "AND", conditions: [] };
    setDraft(empty);
    onFilterGroupChange(empty);
    setFilterOpen(false);
  };

  const removeActiveChip = (id: string) => {
    onFilterGroupChange({
      ...filterGroup,
      conditions: filterGroup.conditions.filter((c) => c.id !== id),
    });
  };

  const toggleColumn = (key: string) => {
    if (!visibleColumns || !onVisibleColumnsChange) return;
    if (visibleColumns.includes(key)) {
      if (visibleColumns.length <= 1) return;
      onVisibleColumnsChange(visibleColumns.filter((k) => k !== key));
    } else {
      onVisibleColumnsChange([...visibleColumns, key]);
    }
  };

  const activeCount = filterGroup.conditions.length;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        {/* Quick Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            className="w-full pl-9 pr-8 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-stanco-navy/30"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {extraControls}

        {/* Consolidated Filter Button */}
        <button
          type="button"
          onClick={openFilterPanel}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border transition-colors ${
            activeCount > 0 || filterOpen
              ? "bg-stanco-navy text-white border-stanco-navy"
              : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
          }`}
        >
          <Filter className="w-3.5 h-3.5" />
          <span>Filter</span>
          {activeCount > 0 && (
            <span className="ml-0.5 px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-stanco-gold text-stanco-navy">
              {activeCount}
            </span>
          )}
        </button>

        {/* Independent Column Visibility Menu */}
        {columns && visibleColumns && onVisibleColumnsChange && (
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setColsOpen((v) => !v);
                setFilterOpen(false);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Columns3 className="w-3.5 h-3.5" />
              <span>Columns</span>
            </button>
            {colsOpen && (
              <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-3 z-40">
                <div className="flex items-center justify-between mb-2 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                    Display Columns
                  </span>
                  <button
                    type="button"
                    onClick={() => onVisibleColumnsChange(columns.map((c) => c.key))}
                    className="text-[11px] font-semibold text-stanco-navy dark:text-stanco-gold hover:underline"
                  >
                    Show All
                  </button>
                </div>
                <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
                  {columns.map((col) => (
                    <label
                      key={col.key}
                      className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer py-0.5"
                    >
                      <input
                        type="checkbox"
                        checked={visibleColumns.includes(col.key)}
                        onChange={() => toggleColumn(col.key)}
                        className="rounded border-slate-300 text-stanco-navy focus:ring-stanco-navy"
                      />
                      <span>{col.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Export Controls (Preview Before Download) */}
        {onExport && (
          <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-900">
            <button
              type="button"
              disabled={exporting}
              onClick={() => openExportPreview("xlsx")}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 disabled:opacity-50 cursor-pointer"
              title="Preview and export filtered rows as Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Excel</span>
            </button>
            <div className="w-px h-5 bg-slate-200 dark:bg-slate-700" />
            <button
              type="button"
              disabled={exporting}
              onClick={() => openExportPreview("csv")}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              title="Preview and export filtered rows as CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>CSV</span>
            </button>
          </div>
        )}

        {onOpenReportBuilder && (
          <button
            type="button"
            onClick={onOpenReportBuilder}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-stanco-gold text-stanco-navy hover:bg-amber-400 transition-colors"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Instant Report</span>
          </button>
        )}
      </div>

      {/* Active Filter Chips */}
      {activeCount > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
            Active ({filterGroup.logic}):
          </span>
          {filterGroup.conditions.map((cond) => {
            const def = fields.find((f) => f.key === cond.field);
            const opLabel =
              OPERATORS_BY_TYPE[def?.type || "text"].find((o) => o.value === cond.operator)
                ?.label || cond.operator;
            const valText =
              cond.operator === "is_empty" || cond.operator === "is_not_empty"
                ? ""
                : cond.operator === "between"
                  ? ` ${cond.value || ""} – ${cond.valueTo || ""}`
                  : ` "${cond.value || ""}"`;
            return (
              <span
                key={cond.id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-stanco-navy/10 dark:bg-stanco-gold/15 text-stanco-navy dark:text-stanco-gold"
              >
                <span>
                  <strong>{def?.label || cond.field}</strong> {opLabel}
                  {valText}
                </span>
                <button
                  type="button"
                  onClick={() => removeActiveChip(cond.id)}
                  className="hover:text-rose-600"
                  aria-label="Remove filter"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            );
          })}
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-xs font-semibold text-rose-600 hover:underline ml-1"
          >
            Clear All
          </button>
        </div>
      )}

      {/* Filter Builder Panel */}
      {filterOpen && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/90 p-4 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Filter Builder
              </span>
              <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden bg-white dark:bg-slate-800">
                {(["AND", "OR"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, logic: mode }))}
                    className={`px-2.5 py-1 text-[11px] font-bold ${
                      draft.logic === mode
                        ? "bg-stanco-navy text-white"
                        : "text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                    }`}
                  >
                    Match {mode === "AND" ? "ALL (AND)" : "ANY (OR)"}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={addCondition}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-stanco-navy dark:text-stanco-gold hover:bg-slate-100"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Condition
            </button>
          </div>

          <div className="space-y-2">
            {draft.conditions.map((cond) => {
              const def = fields.find((f) => f.key === cond.field) || fields[0];
              const ops = OPERATORS_BY_TYPE[def?.type || "text"];
              const hideValue =
                cond.operator === "is_empty" || cond.operator === "is_not_empty";
              return (
                <div
                  key={cond.id}
                  className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center bg-white dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700"
                >
                  <select
                    value={cond.field}
                    onChange={(e) => updateCondition(cond.id, { field: e.target.value })}
                    className="md:col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                  >
                    {fields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={cond.operator}
                    onChange={(e) =>
                      updateCondition(cond.id, { operator: e.target.value as FilterOperator })
                    }
                    className="md:col-span-3 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                  >
                    {ops.map((op) => (
                      <option key={op.value} value={op.value}>
                        {op.label}
                      </option>
                    ))}
                  </select>

                  <div className="md:col-span-5 flex items-center gap-2">
                    {!hideValue && def?.type === "dropdown" && def.options ? (
                      <select
                        value={cond.value || ""}
                        onChange={(e) => updateCondition(cond.id, { value: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                      >
                        <option value="">Select value...</option>
                        {def.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    ) : !hideValue && def?.type === "boolean" ? (
                      <select
                        value={cond.value || "true"}
                        onChange={(e) => updateCondition(cond.id, { value: e.target.value })}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                      >
                        <option value="true">Yes / True</option>
                        <option value="false">No / False</option>
                      </select>
                    ) : !hideValue ? (
                      <>
                        <input
                          type={def?.type === "date" ? "date" : def?.type === "number" ? "number" : "text"}
                          value={cond.value || ""}
                          onChange={(e) => updateCondition(cond.id, { value: e.target.value })}
                          placeholder={cond.operator === "between" ? "From" : "Enter value..."}
                          className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                        />
                        {cond.operator === "between" && (
                          <input
                            type={def?.type === "date" ? "date" : "number"}
                            value={cond.valueTo || ""}
                            onChange={(e) => updateCondition(cond.id, { valueTo: e.target.value })}
                            placeholder="To"
                            className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100"
                          />
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-slate-400 italic">No value required</span>
                    )}
                  </div>

                  <div className="md:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeDraftCondition(cond.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                      aria-label="Remove condition"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={applyDraft}
              className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-stanco-navy text-white hover:bg-stanco-navy/90"
            >
              Apply Filters
            </button>
          </div>
        </div>
      )}

      {/* Export Preview Modal */}
      {previewFormat && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setPreviewFormat(null)}
        >
          <div
            className="w-full max-w-5xl max-h-[85vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3.5 bg-stanco-navy text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-stanco-gold" />
                <div>
                  <h3 className="text-sm font-bold">
                    Export Preview — {previewFormat === "xlsx" ? "Excel (.xlsx)" : "CSV (.csv)"}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {previewData
                      ? `Showing ${previewData.previewRows.length} of ${previewData.totalRows} matching record(s)`
                      : "Review your filtered rows before downloading"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewFormat(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close export preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {previewLoading ? (
                <div className="py-12 text-center text-xs text-slate-500">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
                  Preparing export preview...
                </div>
              ) : previewError ? (
                <div className="py-10 text-center text-xs font-semibold text-rose-600">
                  {previewError}
                </div>
              ) : !previewData || previewData.previewRows.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No records match the current search and filter criteria.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs">
                    <thead className="bg-stanco-navy text-white">
                      <tr>
                        <th className="px-2.5 py-2 text-left font-bold text-stanco-gold w-10">#</th>
                        {previewData.columns.map((col) => (
                          <th key={col.key} className="px-3 py-2 text-left font-bold whitespace-nowrap">
                            {col.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {previewData.previewRows.map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                          <td className="px-2.5 py-2 text-slate-400 font-mono">{idx + 1}</td>
                          {previewData.columns.map((col) => (
                            <td
                              key={col.key}
                              className="px-3 py-2 text-slate-700 dark:text-slate-200 max-w-[260px] whitespace-normal break-words"
                              title={String(row[col.key] ?? "")}
                            >
                              {row[col.key] !== null && row[col.key] !== undefined && String(row[col.key]) !== ""
                                ? String(row[col.key])
                                : "—"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/80 shrink-0">
              <span className="text-[11px] text-slate-500">
                {previewData ? `${previewData.totalRows} total row(s) ready to export` : ""}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewFormat(null)}
                  className="px-3.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={previewLoading || exporting || !onExport}
                  onClick={() => {
                    if (onExport && previewFormat) {
                      onExport(previewFormat);
                    }
                    setPreviewFormat(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-extrabold rounded-xl bg-stanco-gold text-stanco-navy hover:bg-amber-400 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download {previewFormat === "xlsx" ? "Excel (.xlsx)" : "CSV (.csv)"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
