"use client";

import React, { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileArchive,
  FileSpreadsheet,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { ACTIVE_SOURCE_TYPE_OPTIONS, SOCIAL_MEDIA_SUB_OPTIONS, REFERRAL_SUB_OPTIONS } from "@/lib/utils";
import { Button, Drawer, FormField, Select } from "./ui/primitives";

interface PreviewRow {
  rowNumber: number;
  fullName: string;
  mobile: string;
  email: string;
  experienceYears: number;
  clientName: string;
  sourceType: string;
  sourceDetail: string;
  joinedDate: string | null;
  finalStatus: string;
  status: string;
  action?: "CREATE" | "UPDATE_STATUS" | "SKIP_DUPLICATE";
  existingCandidateCode?: string | null;
  updateSummary?: string;
  valid: boolean;
  isDuplicate: boolean;
  errors: string[];
}

interface PreviewSummary {
  fileName: string;
  zipFilesCount: number;
  totalRows: number;
  validCount: number;
  updateCount?: number;
  invalidCount: number;
  duplicateCount: number;
  rows: PreviewRow[];
}

export function BulkSourcedUploadDrawer({
  open,
  onClose,
  clients = [],
  teamMembers,
  onImported,
}: {
  open: boolean;
  onClose: () => void;
  clients?: Array<{ id: string; name: string }>;
  teamMembers?: Array<{ id: string; name: string }>;
  onImported?: () => void;
}) {
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [recruiterId, setRecruiterId] = useState(teamMembers?.[0]?.id || "");
  const [defaultClientId, setDefaultClientId] = useState(clients[0]?.id || "");
  const [defaultSourceType, setDefaultSourceType] = useState("FIELD_SOURCING");
  const [defaultSourceDetail, setDefaultSourceDetail] = useState("");
  const [preview, setPreview] = useState<PreviewSummary | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [downloadingErrors, setDownloadingErrors] = useState(false);

  function resetAll() {
    setExcelFile(null);
    setZipFile(null);
    setPreview(null);
  }

  function buildFormData(mode: "preview" | "commit" | "error_workbook") {
    const fd = new FormData();
    fd.append("mode", mode);
    if (excelFile) fd.append("excel", excelFile);
    if (zipFile) fd.append("attachmentsZip", zipFile);
    if (recruiterId) fd.append("recruiterId", recruiterId);
    if (defaultClientId) fd.append("defaultClientId", defaultClientId);
    if (defaultSourceType) fd.append("defaultSourceType", defaultSourceType);
    if (defaultSourceDetail) fd.append("defaultSourceDetail", defaultSourceDetail);
    return fd;
  }

  async function handlePreview() {
    if (!excelFile) {
      toast.error("Please upload your filled Excel workbook (.xlsx).");
      return;
    }
    setLoadingPreview(true);
    try {
      const res = await fetch("/api/candidates/bulk-import", {
        method: "POST",
        body: buildFormData("preview"),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not validate bulk import workbook.");
      } else {
        setPreview(data);
        toast.info(
          `Parsed ${data.totalRows} rows: ${data.validCount} new, ${data.updateCount || 0} status update(s), ${data.duplicateCount} unchanged, ${data.invalidCount} invalid.`
        );
      }
    } catch {
      toast.error("Network error during bulk validation.");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleCommit() {
    if (!excelFile) return;
    setCommitting(true);
    try {
      const res = await fetch("/api/candidates/bulk-import", {
        method: "POST",
        body: buildFormData("commit"),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Bulk import failed.");
      } else {
        toast.success(
          `Imported ${data.importedCount} new, auto-updated ${data.updatedCount || 0} existing candidate status(es). Unchanged skipped: ${data.skippedCount}. Invalid: ${data.failedCount}.`
        );
        resetAll();
        onImported?.();
        onClose();
      }
    } catch {
      toast.error("Network error while committing bulk import.");
    } finally {
      setCommitting(false);
    }
  }

  async function handleDownloadErrors() {
    if (!excelFile) return;
    setDownloadingErrors(true);
    try {
      const res = await fetch("/api/candidates/bulk-import", {
        method: "POST",
        body: buildFormData("error_workbook"),
      });
      if (!res.ok) {
        toast.error("Could not generate error report workbook.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "stanco-sourced-import-errors.xlsx";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Failed to download error report.");
    } finally {
      setDownloadingErrors(false);
    }
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Bulk Candidate Entry (Excel Import)"
      subtitle="Upload the STANCO Bulk Entries Excel template to validate, preview, and import candidates"
      widthClass="max-w-4xl"
    >
      <div className="space-y-4">
        {/* Step 1: Download Template */}
        <div className="rounded-xl bg-muted/50 border border-border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold text-foreground">
              Step 1 — Download Official Bulk Entries Excel Template
            </div>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Supports the standard STANCO columns (S No, Name, Mobile Number, Gender, Age, Alternate Mobile, Qualification, Department, Address, Client Name, Date of Joining, Final Status). CV ZIP is optional.
            </p>
          </div>
          <a
            href="/api/candidates/template"
            className="inline-flex items-center justify-center gap-1.5 h-9 px-3.5 rounded-xl bg-[#102840] text-[#FFCB05] text-xs font-bold hover:bg-[#173654] transition shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download .xlsx Template
          </a>
        </div>

        {/* Step 2: Import Defaults & Scope */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {teamMembers && teamMembers.length > 0 && (
            <FormField label="Attribute to Recruiter">
              <Select value={recruiterId} onChange={(e) => setRecruiterId(e.target.value)}>
                {teamMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          {clients.length > 0 && (
            <FormField
              label="Default Assigned Client"
              hint="Fallback when a row omits Client Name"
            >
              <Select
                value={defaultClientId}
                onChange={(e) => {
                  setDefaultClientId(e.target.value);
                  setPreview(null);
                }}
              >
                <option value="">Match from Excel only</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          <FormField label="Default Recruitment Source">
            <Select
              value={defaultSourceType}
              onChange={(e) => {
                setDefaultSourceType(e.target.value);
                setDefaultSourceDetail("");
                setPreview(null);
              }}
            >
              {Object.entries(ACTIVE_SOURCE_TYPE_OPTIONS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </Select>
          </FormField>

          {defaultSourceType === "SOCIAL_MEDIA" && (
            <FormField label="Social Media Channel">
              <Select
                value={defaultSourceDetail}
                onChange={(e) => setDefaultSourceDetail(e.target.value)}
              >
                <option value="">Select channel</option>
                {SOCIAL_MEDIA_SUB_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </FormField>
          )}

          {defaultSourceType === "REFERRAL" && (
            <FormField label="Referral Type">
              <Select
                value={defaultSourceDetail}
                onChange={(e) => setDefaultSourceDetail(e.target.value)}
              >
                <option value="">Select referral type</option>
                {REFERRAL_SUB_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </Select>
            </FormField>
          )}
        </div>

        {/* Step 3: Upload Excel + Optional CV ZIP */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="Step 2 — Upload Excel Workbook (.xlsx)" required>
            <label className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl border-2 border-dashed border-border hover:border-[#FFCB05] bg-card cursor-pointer text-xs font-semibold transition">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="truncate flex-1">
                {excelFile ? excelFile.name : "Choose Bulk Entries .xlsx file"}
              </span>
              <input
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  setExcelFile(e.target.files?.[0] || null);
                  setPreview(null);
                }}
              />
            </label>
          </FormField>

          <FormField label="Optional CV Archive (.zip)" hint="Only needed if rows reference CV filenames">
            <label className="flex items-center gap-2.5 h-11 px-3.5 rounded-xl border-2 border-dashed border-border hover:border-[#FFCB05] bg-card cursor-pointer text-xs font-semibold transition">
              <FileArchive className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="truncate flex-1">
                {zipFile ? zipFile.name : "Optional: Choose CV .zip archive"}
              </span>
              <input
                type="file"
                accept=".zip"
                className="hidden"
                onChange={(e) => {
                  setZipFile(e.target.files?.[0] || null);
                  setPreview(null);
                }}
              />
            </label>
          </FormField>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="primary"
            size="md"
            loading={loadingPreview}
            onClick={handlePreview}
            disabled={!excelFile}
          >
            <Upload className="w-4 h-4" />
            Step 3 — Parse &amp; Preview Rows
          </Button>
          {preview && preview.invalidCount > 0 && (
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={downloadingErrors}
              onClick={handleDownloadErrors}
            >
              <Download className="w-4 h-4" />
              Download Error Report ({preview.invalidCount})
            </Button>
          )}
        </div>

        {/* Step 4: Preview Summary & Table */}
        {preview && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="rounded-xl bg-muted/50 border border-border p-3 text-center">
                <div className="text-[10px] uppercase font-bold text-muted-foreground">Total Rows</div>
                <div className="text-lg font-extrabold tabular-nums">{preview.totalRows}</div>
              </div>
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-center">
                <div className="text-[10px] uppercase font-bold text-emerald-700 dark:text-emerald-300">
                  New Imports
                </div>
                <div className="text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {preview.validCount}
                </div>
              </div>
              <div className="rounded-xl bg-sky-500/10 border border-sky-500/25 p-3 text-center">
                <div className="text-[10px] uppercase font-bold text-sky-700 dark:text-sky-300">
                  Status Updates
                </div>
                <div className="text-lg font-extrabold tabular-nums text-sky-700 dark:text-sky-300">
                  {preview.updateCount || 0}
                </div>
              </div>
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 text-center">
                <div className="text-[10px] uppercase font-bold text-amber-700 dark:text-amber-300">
                  Unchanged (Skipped)
                </div>
                <div className="text-lg font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                  {preview.duplicateCount}
                </div>
              </div>
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/25 p-3 text-center">
                <div className="text-[10px] uppercase font-bold text-rose-700 dark:text-rose-300">
                  Invalid Rows
                </div>
                <div className="text-lg font-extrabold tabular-nums text-rose-700 dark:text-rose-300">
                  {preview.invalidCount}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border overflow-hidden max-h-72 overflow-y-auto overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#102840] text-white sticky top-0">
                  <tr>
                    <th className="px-2.5 py-2 text-left">Row</th>
                    <th className="px-2.5 py-2 text-left">Candidate</th>
                    <th className="px-2.5 py-2 text-left">Mobile / Email</th>
                    <th className="px-2.5 py-2 text-left">Client</th>
                    <th className="px-2.5 py-2 text-left">Source</th>
                    <th className="px-2.5 py-2 text-left">DOJ</th>
                    <th className="px-2.5 py-2 text-left">Final Status</th>
                    <th className="px-2.5 py-2 text-left">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {preview.rows.map((row) => (
                    <tr
                      key={row.rowNumber}
                      className={
                        !row.valid
                          ? "bg-rose-500/5"
                          : row.action === "UPDATE_STATUS"
                            ? "bg-sky-500/10"
                            : row.isDuplicate
                              ? "bg-amber-500/5"
                              : ""
                      }
                    >
                      <td className="px-2.5 py-2 font-mono">{row.rowNumber}</td>
                      <td className="px-2.5 py-2 font-semibold">
                        {row.fullName || "—"}
                        {row.experienceYears > 0 && (
                          <div className="text-[10px] text-muted-foreground">
                            {row.experienceYears} yrs
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2 tabular-nums">
                        <div>{row.mobile || "—"}</div>
                        {row.email && (
                          <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">
                            {row.email}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2">{row.clientName || "—"}</td>
                      <td className="px-2.5 py-2">
                        {row.sourceDetail || row.sourceType}
                      </td>
                      <td className="px-2.5 py-2 tabular-nums whitespace-nowrap">
                        {row.joinedDate || "—"}
                      </td>
                      <td className="px-2.5 py-2">{row.finalStatus || row.status}</td>
                      <td className="px-2.5 py-2">
                        {!row.valid ? (
                          <span className="inline-flex items-start gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                            <span>{row.errors.join("; ")}</span>
                          </span>
                        ) : row.action === "UPDATE_STATUS" ? (
                          <span className="inline-flex flex-col text-sky-700 dark:text-sky-300 font-semibold">
                            <span>
                              Auto-update {row.existingCandidateCode || "existing"}
                            </span>
                            {row.updateSummary && (
                              <span className="text-[10px] font-normal text-muted-foreground">
                                {row.updateSummary}
                              </span>
                            )}
                          </span>
                        ) : row.isDuplicate ? (
                          <span className="text-amber-600 dark:text-amber-400 font-semibold">
                            Unchanged duplicate (will skip)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            New Candidate
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                type="button"
                variant="gold"
                loading={committing}
                disabled={preview.validCount + (preview.updateCount || 0) === 0}
                onClick={handleCommit}
              >
                {preview.validCount > 0 && (preview.updateCount || 0) > 0
                  ? `Import ${preview.validCount} New & Update ${preview.updateCount} Status(es)`
                  : (preview.updateCount || 0) > 0
                    ? `Update ${preview.updateCount} Existing Candidate Status${preview.updateCount === 1 ? "" : "es"}`
                    : `Import ${preview.validCount} New Candidate${preview.validCount === 1 ? "" : "s"}`}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
