"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  ChevronDown,
  Download,
  Edit2,
  Eye,
  FileText,
  Filter,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  Upload,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  EmptyState,
  FormField,
  Input,
  KpiCard,
  Select,
  StatusBadge,
  Textarea,
} from "./ui/primitives";
import { JOB_DESCRIPTION_MIN_LENGTH } from "@/lib/validators";

export interface JobRow {
  id: string;
  jobCode: string;
  title: string;
  clientId: string;
  clientName: string;
  location: string;
  openings: number;
  description: string;
  candidateCount: number;
  status: "OPEN" | "ON_HOLD" | "CLOSED";
  jdAttachmentOriginalName?: string | null;
  jdAttachmentMimeType?: string | null;
}

export function JobsClient({
  canEdit,
  managerName,
  clients,
  initialJobs,
}: {
  canEdit: boolean;
  managerName: string;
  clients: Array<{ id: string; name: string; location: string }>;
  initialJobs: JobRow[];
}) {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobRow[]>(initialJobs);
  const [search, setSearch] = useState("");
  const [clientFilter, setClientFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE_ONLY");

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerMode, setDrawerMode] = useState<"create" | "edit">("create");
  const [editingJob, setEditingJob] = useState<JobRow | null>(null);
  const [viewingJob, setViewingJob] = useState<JobRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [jdImageFile, setJdImageFile] = useState<File | null>(null);
  const [jdImagePreviewUrl, setJdImagePreviewUrl] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [form, setForm] = useState({
    clientId: clients[0]?.id || "",
    title: "",
    location: clients[0]?.location || "",
    openings: 5,
    description: "",
    status: "OPEN" as "OPEN" | "ON_HOLD" | "CLOSED",
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return jobs.filter((j) => {
      if (clientFilter && j.clientId !== clientFilter) return false;
      if (statusFilter === "ACTIVE_ONLY" && j.status === "CLOSED") return false;
      if (
        statusFilter !== "" &&
        statusFilter !== "ACTIVE_ONLY" &&
        j.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        j.jobCode.toLowerCase().includes(q) ||
        j.title.toLowerCase().includes(q) ||
        j.clientName.toLowerCase().includes(q) ||
        j.location.toLowerCase().includes(q)
      );
    });
  }, [jobs, search, clientFilter, statusFilter]);

  const totalOpenings = filtered.reduce((s, j) => s + j.openings, 0);
  const totalCandidates = filtered.reduce((s, j) => s + j.candidateCount, 0);

  function openCreate() {
    setDrawerMode("create");
    setEditingJob(null);
    setJdImageFile(null);
    setJdImagePreviewUrl(null);
    setForm({
      clientId: clients[0]?.id || "",
      title: "",
      location: clients[0]?.location || "",
      openings: 5,
      description: "",
      status: "OPEN",
    });
    setDrawerOpen(true);
  }

  function openEdit(job: JobRow) {
    setDrawerMode("edit");
    setEditingJob(job);
    setJdImageFile(null);
    setJdImagePreviewUrl(null);
    setForm({
      clientId: job.clientId,
      title: job.title,
      location: job.location,
      openings: job.openings,
      description: job.description || "",
      status: job.status,
    });
    setDrawerOpen(true);
  }

  function handleSelectJdImage(file: File | null) {
    if (jdImagePreviewUrl) URL.revokeObjectURL(jdImagePreviewUrl);
    if (!file) {
      setJdImageFile(null);
      setJdImagePreviewUrl(null);
      return;
    }
    setJdImageFile(file);
    if (file.type.startsWith("image/")) {
      setJdImagePreviewUrl(URL.createObjectURL(file));
    } else {
      setJdImagePreviewUrl(null);
    }
  }

  const trimmedDescriptionLength = form.description.trim().length;
  const descriptionRemaining = Math.max(0, JOB_DESCRIPTION_MIN_LENGTH - trimmedDescriptionLength);
  const hasJdImage = Boolean(jdImageFile || editingJob?.jdAttachmentOriginalName);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!hasJdImage && trimmedDescriptionLength < JOB_DESCRIPTION_MIN_LENGTH) {
      toast.error(
        `Enter at least ${JOB_DESCRIPTION_MIN_LENGTH.toLocaleString()} characters for Job Description OR upload a JD image.`
      );
      return;
    }
    setSaving(true);
    try {
      const url = drawerMode === "create" ? "/api/jobs" : `/api/jobs/${editingJob?.id}`;
      const method = drawerMode === "create" ? "POST" : "PATCH";

      let res: Response;
      if (jdImageFile) {
        const fd = new FormData();
        fd.append("clientId", form.clientId);
        fd.append("title", form.title);
        fd.append("location", form.location);
        fd.append("openings", String(form.openings));
        fd.append("description", form.description);
        fd.append("status", form.status);
        fd.append("jdImage", jdImageFile);
        res = await fetch(url, { method, body: fd });
      } else {
        res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save job requirement.");
        setSaving(false);
        return;
      }

      const mapped: JobRow = {
        id: data.job.id,
        jobCode: data.job.jobCode,
        title: data.job.title,
        clientId: data.job.client.id,
        clientName: data.job.client.name,
        location: data.job.location,
        openings: data.job.openings,
        description: data.job.description || "",
        candidateCount: data.job._count?.candidates ?? editingJob?.candidateCount ?? 0,
        status: data.job.status,
        jdAttachmentOriginalName: data.job.jdAttachmentOriginalName || null,
        jdAttachmentMimeType: data.job.jdAttachmentMimeType || null,
      };

      if (drawerMode === "create") {
        setJobs((prev) => [mapped, ...prev]);
        toast.success(`Created job requirement ${mapped.jobCode} — ${mapped.title}.`);
      } else {
        setJobs((prev) => prev.map((j) => (j.id === mapped.id ? mapped : j)));
        toast.success(`Updated job requirement ${mapped.jobCode}.`);
      }

      setDrawerOpen(false);
      router.refresh();
    } catch {
      toast.error("Network error while saving requirement.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/jobs/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete job requirement.");
      } else {
        setJobs((prev) => prev.filter((j) => j.id !== deleteTarget.id));
        toast.success(`Deleted job requirement ${deleteTarget.jobCode}.`);
        setDeleteTarget(null);
        router.refresh();
      }
    } catch {
      toast.error("Network error while deleting job requirement.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {!canEdit && (
        <div className="rounded-2xl bg-[#FFCB05]/15 border border-[#FFCB05]/40 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-foreground">
            <Eye className="w-4 h-4 text-[#9A7800] dark:text-[#FFCB05]" />
            <span>
              Viewing Active Job Requirements aligned to Manager{" "}
              <strong>{managerName || "Your Manager"}</strong> (Read-Only Access)
            </span>
          </div>
          <span className="px-3 py-1 rounded-full bg-[#102840] text-[#FFCB05] text-[11px] font-bold">
            TEAM VISIBILITY
          </span>
        </div>
      )}

      <Card className="overflow-hidden">
        <div className="bg-[#102840] px-5 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              STANCO SOLUTIONS &middot; ACTIVE JOB REQUIREMENTS
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">Open Positions Across Client Accounts</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Track active requisitions, openings, mapped candidates, and status
            </p>
          </div>
          {canEdit && (
            <Button variant="gold" size="md" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              Add Job Requirement
            </Button>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <KpiCard
          label="Active Job Roles"
          value={filtered.length}
          subtext="Matching current filter"
          icon={<Briefcase className="w-5 h-5" />}
          tone="navy"
        />
        <KpiCard
          label="Total Open Positions"
          value={totalOpenings}
          subtext="Combined headcount openings"
          icon={<Users className="w-5 h-5" />}
          tone="gold"
        />
        <KpiCard
          label="Candidates Mapped"
          value={totalCandidates}
          subtext="Sourced against these jobs"
          icon={<UserCheck className="w-5 h-5" />}
          tone="emerald"
        />
      </div>

      {/* Collapsible Filters */}
      <Card className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Job Code, Role Title, Client, Location..."
              className="pl-10"
            />
          </div>
          {(() => {
            const activeCount = [
              clientFilter,
              statusFilter !== "ACTIVE_ONLY" ? statusFilter || "ALL" : "",
            ].filter(Boolean).length;
            return (
              <Button
                type="button"
                variant={showFilters || activeCount > 0 ? "primary" : "secondary"}
                size="sm"
                onClick={() => setShowFilters((v) => !v)}
              >
                <Filter className="w-3.5 h-3.5" />
                Filters
                {activeCount > 0 && (
                  <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#FFCB05] text-[#102840] text-[10px] font-extrabold">
                    {activeCount}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform duration-300 ${
                    showFilters ? "rotate-180" : "rotate-0"
                  }`}
                />
              </Button>
            );
          })()}
          {(search || clientFilter || statusFilter !== "ACTIVE_ONLY") && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch("");
                setClientFilter("");
                setStatusFilter("ACTIVE_ONLY");
              }}
            >
              Reset
            </Button>
          )}
        </div>
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-500 ease-in-out ${
            showFilters ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <div className="pt-1 flex flex-wrap items-center gap-3">
              <div className="w-full sm:w-48">
                <Select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)}>
                  <option value="">All Clients</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="w-full sm:w-48">
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ACTIVE_ONLY">Active (Open &amp; On Hold)</option>
                  <option value="">All Statuses</option>
                  <option value="OPEN">Open</option>
                  <option value="ON_HOLD">On Hold</option>
                  <option value="CLOSED">Closed</option>
                </Select>
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Active Job Requirements Table with Edit & Delete */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#102840] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3.5 text-left font-bold text-[#FFCB05]">Job Code</th>
                <th className="px-4 py-3.5 text-left font-bold">Role / Designation</th>
                <th className="px-4 py-3.5 text-left font-bold">Client Name</th>
                <th className="px-4 py-3.5 text-left font-bold">Location</th>
                <th className="px-4 py-3.5 text-right font-bold">Openings</th>
                <th className="px-4 py-3.5 text-right font-bold">Candidates Mapped</th>
                <th className="px-4 py-3.5 text-left font-bold">Status</th>
                <th className="px-5 py-3.5 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8}>
                    <EmptyState
                      icon={<Briefcase className="w-6 h-6" />}
                      title="No active job requirements found"
                      description="Adjust your filters or add a new client requisition."
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((job) => (
                  <tr key={job.id} className="hover:bg-[#FFCB05]/10 transition">
                    <td className="px-5 py-3.5 font-mono text-xs font-bold text-foreground whitespace-nowrap">
                      {job.jobCode}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-foreground">{job.title}</td>
                    <td className="px-4 py-3.5 text-xs font-semibold text-muted-foreground">
                      {job.clientName}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-muted-foreground">{job.location}</td>
                    <td className="px-4 py-3.5 text-right tabular-nums">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFCB05]/20 text-[#9A7800] dark:text-[#FFCB05] text-xs font-bold">
                        {job.openings}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right tabular-nums font-bold text-foreground">
                      {job.candidateCount}
                    </td>
                    <td className="px-4 py-3.5">
                      <StatusBadge status={job.status} />
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setViewingJob(job)}
                          title="View full Job Description & find local sourcing partners"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          View JD
                        </Button>
                        {canEdit && (
                          <>
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => openEdit(job)}
                              title="Edit job requirement"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              Edit
                            </Button>
                            <Button
                              variant="destructive"
                              size="sm"
                              onClick={() => setDeleteTarget(job)}
                              title="Delete job requirement"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              Delete
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Add / Edit Job Requirement Drawer */}
      {canEdit && (
        <Drawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          title={
            drawerMode === "create"
              ? "Add Active Job Requirement"
              : `Edit Requirement ${editingJob?.jobCode || ""}`
          }
          subtitle="Configure client, designation, openings, location, and hiring status"
        >
          <form onSubmit={handleSave} className="space-y-4">
            <FormField label="Client" required>
              <Select
                value={form.clientId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const c = clients.find((item) => item.id === cid);
                  setForm({
                    ...form,
                    clientId: cid,
                    location: drawerMode === "create" && c ? c.location : form.location,
                  });
                }}
                required
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField label="Role / Designation" required>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Production Trainee / Shift Supervisor"
                required
              />
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="Openings" required>
                <Input
                  type="number"
                  min={1}
                  value={form.openings}
                  onChange={(e) => setForm({ ...form, openings: Number(e.target.value) })}
                  required
                />
              </FormField>
              <FormField label="Location" required>
                <Input
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  placeholder="e.g. Chennai"
                  required
                />
              </FormField>
            </div>

            <FormField label="Status" required>
              <Select
                value={form.status}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as "OPEN" | "ON_HOLD" | "CLOSED" })
                }
              >
                <option value="OPEN">Open</option>
                <option value="ON_HOLD">On Hold</option>
                <option value="CLOSED">Closed</option>
              </Select>
            </FormField>

            <FormField
              label="Upload JD Image / Poster (PNG, JPG, WEBP, PDF)"
              hint="Upload a Job Description image or poster. When attached, the 5,000-character text minimum is optional."
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl border border-dashed border-border hover:border-[#FFCB05] bg-card text-xs font-semibold cursor-pointer transition">
                    <Upload className="w-3.5 h-3.5 text-[#102840] dark:text-[#FFCB05]" />
                    {jdImageFile
                      ? jdImageFile.name
                      : editingJob?.jdAttachmentOriginalName
                        ? `Replace: ${editingJob.jdAttachmentOriginalName}`
                        : "Choose JD Image / File"}
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.pdf"
                      className="hidden"
                      onChange={(e) => handleSelectJdImage(e.target.files?.[0] || null)}
                    />
                  </label>
                  {jdImageFile && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleSelectJdImage(null)}
                    >
                      <X className="w-3.5 h-3.5" /> Remove
                    </Button>
                  )}
                </div>
                {jdImagePreviewUrl && (
                  <div className="rounded-xl border border-border overflow-hidden bg-muted/30 p-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={jdImagePreviewUrl}
                      alt="JD Preview"
                      className="max-h-48 rounded-lg object-contain mx-auto"
                    />
                  </div>
                )}
              </div>
            </FormField>

            <FormField
              label="Detailed Job Description"
              required={!hasJdImage}
              hint={
                hasJdImage
                  ? "Optional summary notes (JD image is attached)."
                  : `Minimum ${JOB_DESCRIPTION_MIN_LENGTH.toLocaleString()} characters required if no JD image is uploaded.`
              }
            >
              <Textarea
                rows={8}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Enter the Job Description details..."
                required={!hasJdImage}
              />
              {!hasJdImage && (
                <div className="mt-1.5 flex items-center justify-between text-xs">
                  <span
                    className={
                      trimmedDescriptionLength >= JOB_DESCRIPTION_MIN_LENGTH
                        ? "font-bold text-emerald-600 dark:text-emerald-400"
                        : "font-semibold text-amber-600 dark:text-amber-400"
                    }
                  >
                    {trimmedDescriptionLength.toLocaleString()} /{" "}
                    {JOB_DESCRIPTION_MIN_LENGTH.toLocaleString()} characters
                  </span>
                  <span className="text-muted-foreground">
                    {descriptionRemaining > 0
                      ? `${descriptionRemaining.toLocaleString()} more needed (or upload JD image)`
                      : "Minimum length satisfied"}
                  </span>
                </div>
              )}
            </FormField>

            <div className="pt-4 border-t border-border flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setDrawerOpen(false)}>
                Cancel
              </Button>
              <Button
                type="submit"
                variant="gold"
                loading={saving}
                disabled={!hasJdImage && trimmedDescriptionLength < JOB_DESCRIPTION_MIN_LENGTH}
              >
                {drawerMode === "create" ? "Save Requirement" : "Update Requirement"}
              </Button>
            </div>
          </form>
        </Drawer>
      )}

      {/* View Full Job Description Drawer */}
      <Drawer
        open={Boolean(viewingJob)}
        onClose={() => setViewingJob(null)}
        title={viewingJob ? `${viewingJob.jobCode} — ${viewingJob.title}` : "Job Description"}
        subtitle={
          viewingJob
            ? `${viewingJob.clientName} · ${viewingJob.location} · ${viewingJob.openings} openings`
            : ""
        }
        widthClass="max-w-2xl"
      >
        {viewingJob && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-muted/40 border border-border p-3.5">
              <div className="flex items-center gap-2 text-xs">
                <StatusBadge status={viewingJob.status} />
                <span className="font-semibold text-foreground">
                  {viewingJob.candidateCount} candidates mapped
                </span>
              </div>
              <Link
                href={`/directory?city=${encodeURIComponent(viewingJob.location)}`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#102840] text-[#FFCB05] text-xs font-bold hover:opacity-90 transition"
              >
                <Building2 className="w-3.5 h-3.5" />
                Find Vendors / Colleges in {viewingJob.location}
              </Link>
            </div>

            {viewingJob.jdAttachmentOriginalName && (
              <div className="rounded-xl border border-border bg-card p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <ImageIcon className="w-4 h-4 text-[#102840] dark:text-[#FFCB05]" />
                    <span>JD Attachment: {viewingJob.jdAttachmentOriginalName}</span>
                  </div>
                  <a
                    href={`/api/jobs/${viewingJob.id}/attachment?download=1`}
                    download={viewingJob.jdAttachmentOriginalName}
                    className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-[#FFCB05] hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                </div>
                {viewingJob.jdAttachmentMimeType?.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={`/api/jobs/${viewingJob.id}/attachment`}
                    alt={viewingJob.jdAttachmentOriginalName}
                    className="w-full max-h-[420px] object-contain rounded-lg border border-border bg-muted/30"
                  />
                ) : (
                  <a
                    href={`/api/jobs/${viewingJob.id}/attachment`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-600 hover:underline"
                  >
                    Open attached PDF in new tab
                  </a>
                )}
              </div>
            )}

            {viewingJob.description && viewingJob.description.trim().length > 0 ? (
              <div className="rounded-xl border border-border bg-card p-4 max-h-[60vh] overflow-y-auto">
                <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mb-2">
                  Job Description ({viewingJob.description.trim().length.toLocaleString()} chars)
                </div>
                <div className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">
                  {viewingJob.description}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-300/60 bg-amber-50/70 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-300">
                No detailed Job Description has been entered for this legacy requisition yet.
                {canEdit && " Click Edit to add a comprehensive 5,000+ character Job Description."}
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* Delete Confirmation Modal */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete Job Requirement?"
        description={`Are you sure you want to delete ${deleteTarget?.jobCode || ""} (${deleteTarget?.title || ""})? Requirements with mapped candidates cannot be deleted and should be set to Closed instead.`}
        confirmLabel="Delete Requirement"
        loading={saving}
      />
    </div>
  );
}
