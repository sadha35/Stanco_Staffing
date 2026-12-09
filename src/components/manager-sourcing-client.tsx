"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ChevronDown,
  ExternalLink,
  FileSpreadsheet,
  Filter,
  Paperclip,
  Plus,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  ACTIVE_CANDIDATE_STATUS_OPTIONS,
  ACTIVE_SOURCE_TYPE_OPTIONS,
  CANDIDATE_STATUS_LABELS,
  formatFileSize,
  GENDER_OPTIONS,
  REFERRAL_SUB_OPTIONS,
  SOCIAL_MEDIA_SUB_OPTIONS,
  SOURCE_TYPE_LABELS,
} from "@/lib/utils";
import { LIFECYCLE_STAGE_LABELS, normalizeLifecycleStage } from "@/lib/lifecycle";
import { BulkSourcedUploadDrawer } from "./bulk-sourced-upload-modal";
import {
  Button,
  Card,
  EmptyState,
  FormField,
  Input,
  Select,
  StatusBadge,
} from "./ui/primitives";

interface ManagerSourcedRow {
  id: string;
  candidateCode: string;
  fullName: string;
  mobile: string;
  email: string;
  clientName: string;
  jobCode: string;
  jobTitle: string;
  sourceType: string;
  sourceDetail: string;
  vendorName: string | null;
  lifecycleStage: string;
  status: string;
  sourcingDate: string;
  joinedDate: string;
}

export function ManagerSourcingClient({
  today,
  managerName,
  clients,
  jobs,
  vendors,
  teamMembers = [],
  initialCandidates,
}: {
  today: string;
  managerName: string;
  clients: Array<{ id: string; name: string; location: string; designation: string }>;
  jobs: Array<{ id: string; clientId: string; jobCode: string; title: string; location: string }>;
  vendors: Array<{ id: string; name: string; invoiceableDays: number | null }>;
  teamMembers?: Array<{ id: string; name: string }>;
  initialCandidates: ManagerSourcedRow[];
}) {
  const router = useRouter();
  const [candidates, setCandidates] = useState<ManagerSourcedRow[]>(initialCandidates);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkingDup, setCheckingDup] = useState(false);
  const [dupCheck, setDupCheck] = useState<{
    found: boolean;
    isActiveLocked: boolean;
    match: {
      id: string;
      candidateCode: string;
      fullName: string;
      mobile: string;
      lifecycleStageLabel: string;
      clientName: string;
      jobTitle: string;
      ownerName: string;
    } | null;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [parsingCv, setParsingCv] = useState(false);

  // Filter & Bulk Status Update state (matching Recruiter workspace)
  const [tableSearch, setTableSearch] = useState("");
  const [tableClient, setTableClient] = useState("");
  const [tableStatus, setTableStatus] = useState("");
  const [tableDateFrom, setTableDateFrom] = useState("");
  const [tableDateTo, setTableDateTo] = useState("");
  const [draftClient, setDraftClient] = useState("");
  const [draftStatus, setDraftStatus] = useState("");
  const [draftDateFrom, setDraftDateFrom] = useState("");
  const [draftDateTo, setDraftDateTo] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatusTarget, setBulkStatusTarget] = useState("TO_BE_INTERVIEWED");
  const [bulkJoinedDate, setBulkJoinedDate] = useState(today);
  const [updatingBulk, setUpdatingBulk] = useState(false);
  const [entryHovered, setEntryHovered] = useState(false);
  const [entryFocused, setEntryFocused] = useState(false);
  const entryCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showTableFilters, setShowTableFilters] = useState(false);
  const [draftHydrated, setDraftHydrated] = useState(false);
  const MANAGER_ENTRY_DRAFT_KEY = "gsms_manager_candidate_draft_v1";

  const filteredCandidates = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return candidates.filter((c) => {
      if (tableClient && c.clientName !== tableClient) return false;
      if (tableStatus && c.status !== tableStatus) return false;
      if (tableDateFrom && c.sourcingDate < tableDateFrom) return false;
      if (tableDateTo && c.sourcingDate > tableDateTo) return false;
      if (!q) return true;
      return [c.fullName, c.candidateCode, c.mobile, c.email, c.clientName, c.jobTitle]
        .join(" ")
        .toLowerCase()
        .includes(q);
    });
  }, [candidates, tableSearch, tableClient, tableStatus, tableDateFrom, tableDateTo]);

  async function handleBulkStatusUpdate() {
    if (selectedIds.length === 0) {
      toast.error("Select at least one candidate to update.");
      return;
    }
    setUpdatingBulk(true);
    try {
      const res = await fetch("/api/candidates/bulk-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          candidateIds: selectedIds,
          status: bulkStatusTarget,
          joinedDate: bulkStatusTarget === "JOINED" ? bulkJoinedDate : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Bulk status update failed.");
        return;
      }
      const idSet = new Set(selectedIds);
      setCandidates((prev) =>
        prev.map((c) =>
          idSet.has(c.id)
            ? {
                ...c,
                status: bulkStatusTarget,
                lifecycleStage: data.lifecycleStage || c.lifecycleStage,
                joinedDate:
                  bulkStatusTarget === "JOINED" && !c.joinedDate ? bulkJoinedDate : c.joinedDate,
              }
            : c
        )
      );
      setSelectedIds([]);
      toast.success(
        `Updated ${data.updatedCount} candidate(s) to ${
          CANDIDATE_STATUS_LABELS[bulkStatusTarget] || bulkStatusTarget
        }.`
      );
      router.refresh();
    } catch {
      toast.error("Network error updating statuses in bulk.");
    } finally {
      setUpdatingBulk(false);
    }
  }

  const [form, setForm] = useState({
    fullName: "",
    mobile: "",
    email: "",
    gender: "",
    age: "",
    address: "",
    experienceYears: "0",
    clientId: clients[0]?.id || "",
    jobRequirementId: "",
    workLocation: clients[0]?.location || "",
    sourceType: "FIELD_SOURCING",
    sourceDetail: "",
    vendorId: "",
    sourcingDate: today,
    joinedDate: "",
    remarks: "",
  });

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MANAGER_ENTRY_DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          setForm((prev) => ({ ...prev, ...parsed }));
        }
      }
    } catch {
      // ignore
    } finally {
      setDraftHydrated(true);
    }
  }, []);

  React.useEffect(() => {
    if (!draftHydrated) return;
    const persistDraft = () => {
      try {
        const hasTyped = Boolean(
          form.fullName.trim() ||
            form.mobile.trim() ||
            form.email.trim() ||
            form.address.trim() ||
            form.remarks.trim()
        );
        if (hasTyped) {
          window.localStorage.setItem(MANAGER_ENTRY_DRAFT_KEY, JSON.stringify(form));
        } else {
          window.localStorage.removeItem(MANAGER_ENTRY_DRAFT_KEY);
        }
      } catch {
        // ignore
      }
    };
    persistDraft();
    window.addEventListener("beforeunload", persistDraft);
    window.addEventListener("pagehide", persistDraft);
    return () => {
      window.removeEventListener("beforeunload", persistDraft);
      window.removeEventListener("pagehide", persistDraft);
    };
  }, [form, draftHydrated]);

  const filteredJobs = useMemo(
    () => jobs.filter((j) => j.clientId === form.clientId),
    [jobs, form.clientId]
  );

  async function handleSelectCv(file: File | null) {
    if (!file) {
      setCvFile(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("CV file exceeds the 5 MB limit.");
      return;
    }
    setCvFile(file);

    const lower = file.name.toLowerCase();
    if (!lower.endsWith(".pdf") && !lower.endsWith(".docx") && !lower.endsWith(".txt")) {
      return;
    }

    setParsingCv(true);
    try {
      const fd = new FormData();
      fd.append("cv", file);
      const res = await fetch("/api/candidates/parse-cv", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        toast.warning(data.error || "CV attached, but auto-fill could not read the file.");
        return;
      }
      if (data.warning) {
        toast.info(data.warning);
        return;
      }
      const p = data.parsed;
      if (!p) return;

      const filledLabels: string[] = [];
      setForm((prev) => {
        const next = { ...prev };
        if (p.fullName && !prev.fullName.trim()) {
          next.fullName = p.fullName;
          filledLabels.push("Name");
        }
        if (p.mobile && !prev.mobile.trim()) {
          next.mobile = p.mobile;
          filledLabels.push("Mobile");
        }
        if (p.email && !prev.email.trim()) {
          next.email = p.email;
          filledLabels.push("Email");
        }
        if (p.gender && !prev.gender) {
          next.gender = p.gender;
          filledLabels.push("Gender");
        }
        if (p.age && !prev.age.trim()) {
          next.age = p.age;
          filledLabels.push("Age");
        }
        if (p.experienceYears && (prev.experienceYears === "0" || !prev.experienceYears.trim())) {
          next.experienceYears = p.experienceYears;
          filledLabels.push("Experience");
        }
        if (p.address && !prev.address.trim()) {
          next.address = p.address;
          filledLabels.push("Address");
        }
        return next;
      });

      if (p.mobile) {
        handleCheckDuplicate(p.mobile, p.email || "");
      }
      if (filledLabels.length > 0) {
        toast.success(`Auto-filled from CV: ${filledLabels.join(", ")}.`);
      }
    } catch {
      toast.warning("CV attached, but auto-fill encountered a network error.");
    } finally {
      setParsingCv(false);
    }
  }

  async function handleCheckDuplicate(mobileVal: string, emailVal?: string) {
    const cleanMobile = mobileVal.trim();
    const cleanEmail = (emailVal || "").trim();
    if (cleanMobile.length < 7 && !cleanEmail) {
      setDupCheck(null);
      return;
    }
    setCheckingDup(true);
    try {
      const qs = new URLSearchParams();
      if (cleanMobile) qs.set("mobile", cleanMobile);
      if (cleanEmail) qs.set("email", cleanEmail);
      const res = await fetch(`/api/candidates/check-duplicate?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setDupCheck(data);
      }
    } catch {
      // ignore transient check failures
    } finally {
      setCheckingDup(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.fullName.trim() || !form.mobile.trim() || !form.clientId) {
      toast.error("Candidate Name, Mobile Number, and Client are required.");
      return;
    }
    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append("fullName", form.fullName.trim());
      fd.append("mobile", form.mobile.trim());
      fd.append("email", form.email.trim());
      if (form.gender) fd.append("gender", form.gender);
      if (form.age.trim()) fd.append("age", form.age.trim());
      if (form.address.trim()) fd.append("address", form.address.trim());
      fd.append("experienceYears", form.experienceYears || "0");
      fd.append("clientId", form.clientId);
      if (form.jobRequirementId) fd.append("jobRequirementId", form.jobRequirementId);
      fd.append("workLocation", form.workLocation.trim());
      fd.append("sourceType", form.sourceType);
      if (form.sourceDetail) fd.append("sourceDetail", form.sourceDetail);
      if (form.sourceType === "VENDOR" && form.vendorId) fd.append("vendorId", form.vendorId);
      if (form.sourcingDate) fd.append("sourcingDate", form.sourcingDate);
      if (form.joinedDate) fd.append("joinedDate", form.joinedDate);
      fd.append("remarks", form.remarks.trim());
      if (cvFile) fd.append("cv", cvFile);

      const res = await fetch("/api/candidates", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409 && data.existingCandidate) {
          setDupCheck({
            found: true,
            isActiveLocked: true,
            match: {
              id: data.existingCandidate.id,
              candidateCode: data.existingCandidate.candidateCode,
              fullName: data.existingCandidate.fullName,
              mobile: form.mobile.trim(),
              lifecycleStageLabel: data.existingCandidate.lifecycleStage,
              clientName: data.existingCandidate.clientName,
              jobTitle: data.existingCandidate.jobTitle,
              ownerName: data.existingCandidate.ownerName,
            },
          });
        }
        toast.error(data.error || "Could not log candidate.");
        setSubmitting(false);
        return;
      }

      const c = data.candidate;
      setCandidates((prev) => [
        {
          id: c.id,
          candidateCode: c.candidateCode,
          fullName: c.fullName,
          mobile: c.mobile,
          email: c.email,
          clientName: c.client.name,
          jobCode: c.jobRequirement.jobCode,
          jobTitle: c.jobRequirement.title,
          sourceType: c.sourceType,
          sourceDetail: c.sourceDetail || "",
          vendorName: c.vendor?.name || null,
          lifecycleStage: c.lifecycleStage || "SOURCED",
          status: c.status,
          sourcingDate: c.sourcingDate,
          joinedDate: c.joinedDate || "",
        },
        ...prev,
      ]);

      toast.success(
        `Sourced ${c.fullName} (${c.candidateCode}) — added to Centralized Candidate Directory.`
      );
      setForm((prev) => ({
        ...prev,
        fullName: "",
        mobile: "",
        email: "",
        gender: "",
        age: "",
        address: "",
        experienceYears: "0",
        sourceDetail: "",
        vendorId: "",
        joinedDate: "",
        remarks: "",
      }));
      setCvFile(null);
      setDupCheck(null);
      try {
        window.localStorage.removeItem(MANAGER_ENTRY_DRAFT_KEY);
      } catch {
        // ignore
      }
      if (fileInputRef.current) fileInputRef.current.value = "";
      router.refresh();
    } catch {
      toast.error("Network error saving candidate.");
    } finally {
      setSubmitting(false);
    }
  }

  const hasActiveEntryDraft = Boolean(
    form.fullName.trim() ||
      form.mobile.trim() ||
      form.email.trim() ||
      cvFile ||
      submitting
  );
  const isEntryExpanded = entryHovered || entryFocused || hasActiveEntryDraft;
  const activeFilterCount = [
    tableClient,
    tableStatus,
    tableDateFrom || tableDateTo ? "date" : "",
  ].filter(Boolean).length;

  return (
    <div className="space-y-4">
      <Card
        className="overflow-hidden"
        onMouseEnter={() => {
          if (entryCloseTimerRef.current) clearTimeout(entryCloseTimerRef.current);
          setEntryHovered(true);
        }}
        onMouseLeave={() => {
          if (entryCloseTimerRef.current) clearTimeout(entryCloseTimerRef.current);
          entryCloseTimerRef.current = setTimeout(() => {
            setEntryHovered(false);
          }, 260);
        }}
        onFocusCapture={() => setEntryFocused(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setEntryFocused(false);
          }
        }}
      >
        <div className="bg-[#102840] px-5 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              MANAGER DIRECT SOURCING
            </div>
            <h2 className="text-xl font-extrabold mt-0.5 flex items-center gap-2">
              Candidate Sourcing
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-slate-200">
                <ChevronDown
                  className={`w-3 h-3 text-[#FFCB05] transition-transform duration-700 ease-in-out ${
                    isEntryExpanded ? "rotate-180" : "rotate-0"
                  }`}
                />
                {isEntryExpanded ? "Open" : "Hover to open"}
              </span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Enter candidates directly as {managerName}. Records auto-start in Sourced, enforce
              centralized duplicate protection, and feed Sourcing Channels analytics.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="bg-white/10 text-white border-white/20 hover:bg-white/20 hover:border-[#FFCB05]"
              onClick={() => setBulkOpen(true)}
            >
              <FileSpreadsheet className="w-4 h-4 text-[#FFCB05]" />
              Excel Upload
            </Button>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FFCB05]/20 text-[#FFCB05] border border-[#FFCB05]/40 text-xs font-bold">
              <UserPlus className="w-3.5 h-3.5" />
              Initial Stage: Sourced
            </span>
          </div>
        </div>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-700 ease-in-out ${
            isEntryExpanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormField label="Candidate Name" required>
              <Input
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="e.g. Karthikeyan S"
                required
              />
            </FormField>
            <FormField label="Mobile Number" required>
              <div className="relative">
                <Input
                  value={form.mobile}
                  onChange={(e) => {
                    setForm({ ...form, mobile: e.target.value });
                    if (dupCheck) setDupCheck(null);
                  }}
                  onBlur={() => handleCheckDuplicate(form.mobile, form.email)}
                  placeholder="e.g. 9840123456"
                  required
                />
                {checkingDup && (
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold text-muted-foreground">
                    Checking...
                  </span>
                )}
              </div>
            </FormField>
            <FormField label="Email">
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="candidate@email.com"
              />
            </FormField>
            <div className="grid grid-cols-3 gap-2">
              <FormField label="Exp (Yrs)">
                <Input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={form.experienceYears}
                  onChange={(e) => setForm({ ...form, experienceYears: e.target.value })}
                />
              </FormField>
              <FormField label="Gender">
                <Select
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                >
                  {GENDER_OPTIONS.map((g) => (
                    <option key={g} value={g}>
                      {g || "—"}
                    </option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Age">
                <Input
                  type="number"
                  min={16}
                  max={80}
                  value={form.age}
                  onChange={(e) => setForm({ ...form, age: e.target.value })}
                  placeholder="22"
                />
              </FormField>
            </div>
          </div>

          {dupCheck?.found && dupCheck.match && (
            <div
              className={
                dupCheck.isActiveLocked
                  ? "rounded-xl border border-rose-300 dark:border-rose-700 bg-rose-50 dark:bg-rose-950/40 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  : "rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              }
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-0.5">
                  <div className="font-bold text-foreground">
                    {dupCheck.isActiveLocked
                      ? "Active Candidate Lock — Duplicate Assignment Blocked"
                      : "Existing Candidate Found in Centralized Directory"}
                  </div>
                  <p className="text-muted-foreground">
                    <strong>{dupCheck.match.fullName}</strong> ({dupCheck.match.candidateCode}) is
                    currently in stage <strong>{dupCheck.match.lifecycleStageLabel}</strong> for{" "}
                    <strong>{dupCheck.match.clientName}</strong> — owned by{" "}
                    <strong>{dupCheck.match.ownerName}</strong>.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() =>
                  router.push(`/candidates?q=${encodeURIComponent(dupCheck.match!.mobile)}`)
                }
              >
                <ExternalLink className="w-3.5 h-3.5" />
                View in Directory
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <FormField label="Client" required>
              <Select
                value={form.clientId}
                onChange={(e) => {
                  const cid = e.target.value;
                  const c = clients.find((item) => item.id === cid);
                  setForm({
                    ...form,
                    clientId: cid,
                    jobRequirementId: "",
                    workLocation: c?.location || form.workLocation,
                  });
                }}
                required
              >
                <option value="">Select Client</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Job Requirement">
              <Select
                value={form.jobRequirementId}
                onChange={(e) => setForm({ ...form, jobRequirementId: e.target.value })}
              >
                <option value="">Auto-map client role</option>
                {filteredJobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.jobCode} — {j.title}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Sourcing Channel" required>
              <Select
                value={form.sourceType}
                onChange={(e) =>
                  setForm({
                    ...form,
                    sourceType: e.target.value,
                    sourceDetail: "",
                    vendorId: "",
                  })
                }
                required
              >
                {Object.entries(ACTIVE_SOURCE_TYPE_OPTIONS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Date of Sourcing">
              <Input
                type="date"
                value={form.sourcingDate}
                onChange={(e) => setForm({ ...form, sourcingDate: e.target.value })}
              />
            </FormField>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {form.sourceType === "SOCIAL_MEDIA" && (
              <FormField label="Social Media Platform" required>
                <Select
                  value={form.sourceDetail}
                  onChange={(e) => setForm({ ...form, sourceDetail: e.target.value })}
                  required
                >
                  <option value="">Select Platform</option>
                  {SOCIAL_MEDIA_SUB_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}
            {form.sourceType === "REFERRAL" && (
              <FormField label="Referral Type" required>
                <Select
                  value={form.sourceDetail}
                  onChange={(e) => setForm({ ...form, sourceDetail: e.target.value })}
                  required
                >
                  <option value="">Select Referral Type</option>
                  {REFERRAL_SUB_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}
            {form.sourceType === "VENDOR" && (
              <FormField label="Approved Vendor" required>
                <Select
                  value={form.vendorId}
                  onChange={(e) => setForm({ ...form, vendorId: e.target.value })}
                  required
                >
                  <option value="">Select Approved Vendor</option>
                  {vendors.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name} {v.invoiceableDays ? `(${v.invoiceableDays}d)` : ""}
                    </option>
                  ))}
                </Select>
              </FormField>
            )}
            <FormField label="Address" className="lg:col-span-2">
              <Input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="City, district, address"
              />
            </FormField>
            <FormField label="Expected / Actual DOJ">
              <Input
                type="date"
                value={form.joinedDate}
                onChange={(e) => setForm({ ...form, joinedDate: e.target.value })}
              />
            </FormField>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-border/70">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.png,.jpg,.jpeg"
                onChange={(e) => handleSelectCv(e.target.files?.[0] || null)}
                className="hidden"
                id="manager-candidate-cv-input"
              />
              <label
                htmlFor="manager-candidate-cv-input"
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-muted/60 border border-border hover:border-[#FFCB05] text-xs font-semibold text-foreground cursor-pointer transition"
              >
                <Paperclip className="w-3.5 h-3.5" />
                {parsingCv
                  ? "Parsing CV & auto-filling..."
                  : cvFile
                    ? `${cvFile.name} (${formatFileSize(cvFile.size)})`
                    : "Attach CV / PDF (Auto-fills Form)"}
              </label>
              {cvFile && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setCvFile(null);
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                >
                  <X className="w-4 h-4" />
                </Button>
              )}
              <Input
                value={form.remarks}
                onChange={(e) => setForm({ ...form, remarks: e.target.value })}
                placeholder="Optional remarks..."
                className="h-9 text-xs flex-1 min-w-[200px]"
              />
            </div>

            <Button
              type="submit"
              variant="gold"
              size="md"
              loading={submitting}
              disabled={Boolean(dupCheck?.isActiveLocked)}
            >
              <Plus className="w-4 h-4" />
              {dupCheck?.isActiveLocked ? "Duplicate Blocked" : "Save Sourced Candidate"}
            </Button>
          </div>
        </form>
          </div>
        </div>
      </Card>

      {/* Recently Sourced by Manager — With Filters & Bulk Status Update */}
      <Card className="overflow-hidden">
        <div className="px-5 py-3.5 border-b border-border space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#102840] dark:text-[#FFCB05]" />
              <h3 className="text-sm font-bold text-foreground">
                Candidates Directly Sourced by You ({filteredCandidates.length} of {candidates.length})
              </h3>
            </div>
            <Button variant="secondary" size="sm" onClick={() => router.push("/candidates")}>
              Open Centralized Directory
            </Button>
          </div>

          {/* Search + Collapsible Filter Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search name, code, mobile, client, role..."
                className="pl-9 h-9 text-xs"
              />
            </div>
            <Button
              type="button"
              variant={showTableFilters || activeFilterCount > 0 ? "primary" : "secondary"}
              size="sm"
              onClick={() => setShowTableFilters((v) => !v)}
            >
              <Filter className="w-3.5 h-3.5" />
              Filters
              {activeFilterCount > 0 && (
                <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-[#FFCB05] text-[#102840] text-[10px] font-extrabold">
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-300 ${
                  showTableFilters ? "rotate-180" : "rotate-0"
                }`}
              />
            </Button>
            {(tableSearch || tableClient || tableStatus || tableDateFrom || tableDateTo) && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setTableSearch("");
                  setDraftClient("");
                  setDraftStatus("");
                  setDraftDateFrom("");
                  setDraftDateTo("");
                  setTableClient("");
                  setTableStatus("");
                  setTableDateFrom("");
                  setTableDateTo("");
                  setSelectedIds([]);
                }}
              >
                <X className="w-3.5 h-3.5" />
                Remove Filter
              </Button>
            )}
          </div>

          <div
            className={`grid transition-[grid-template-rows,opacity] duration-500 ease-in-out ${
              showTableFilters || selectedIds.length > 0
                ? "grid-rows-[1fr] opacity-100"
                : "grid-rows-[0fr] opacity-0"
            }`}
          >
            <div className="overflow-hidden">
              <div className="pt-1 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="w-full sm:w-40">
                    <Select
                      value={draftClient}
                      onChange={(e) => setDraftClient(e.target.value)}
                      className="h-9 text-xs"
                    >
                      <option value="">All Clients</option>
                      {Array.from(new Set(candidates.map((c) => c.clientName).filter(Boolean)))
                        .sort()
                        .map((cname) => (
                          <option key={cname} value={cname}>
                            {cname}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <div className="w-full sm:w-40">
                    <Select
                      value={draftStatus}
                      onChange={(e) => setDraftStatus(e.target.value)}
                      className="h-9 text-xs"
                    >
                      <option value="">All Statuses</option>
                      {Object.entries(ACTIVE_CANDIDATE_STATUS_OPTIONS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="date"
                      value={draftDateFrom}
                      onChange={(e) => setDraftDateFrom(e.target.value)}
                      className="h-9 text-xs w-36"
                      title="Sourcing Date From"
                    />
                    <span className="text-xs text-muted-foreground">to</span>
                    <Input
                      type="date"
                      value={draftDateTo}
                      onChange={(e) => setDraftDateTo(e.target.value)}
                      className="h-9 text-xs w-36"
                      title="Sourcing Date To"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="gold"
                    size="sm"
                    onClick={() => {
                      setTableClient(draftClient);
                      setTableStatus(draftStatus);
                      setTableDateFrom(draftDateFrom);
                      setTableDateTo(draftDateTo);
                      setSelectedIds([]);
                      setShowTableFilters(false);
                    }}
                  >
                    Apply Filter
                  </Button>
                </div>

                {/* Compact Single-Line Bulk Status Update Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-muted/40 border border-border">
                  <div className="flex items-center gap-2 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={
                          filteredCandidates.length > 0 &&
                          filteredCandidates.every((c) => selectedIds.includes(c.id))
                        }
                        onChange={(e) =>
                          setSelectedIds(e.target.checked ? filteredCandidates.map((c) => c.id) : [])
                        }
                        className="w-3.5 h-3.5 rounded border-slate-300"
                      />
                      <span>Select All Filtered ({filteredCandidates.length})</span>
                    </label>
                    {selectedIds.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-[#102840] text-[#FFCB05] text-[10.5px] font-bold">
                        {selectedIds.length} Selected
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-semibold text-muted-foreground">
                      Bulk Update Status:
                    </span>
                    <div className="w-40">
                      <Select
                        value={bulkStatusTarget}
                        onChange={(e) => setBulkStatusTarget(e.target.value)}
                        className="h-8 py-0 text-xs"
                      >
                        {Object.entries(ACTIVE_CANDIDATE_STATUS_OPTIONS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </div>
                    {bulkStatusTarget === "JOINED" && (
                      <div className="w-36">
                        <Input
                          type="date"
                          value={bulkJoinedDate}
                          onChange={(e) => setBulkJoinedDate(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>
                    )}
                    <Button
                      type="button"
                      variant="gold"
                      size="sm"
                      loading={updatingBulk}
                      disabled={selectedIds.length === 0}
                      onClick={handleBulkStatusUpdate}
                    >
                      Update Selected ({selectedIds.length})
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#102840] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-3 py-3 text-center w-10">
                  <input
                    type="checkbox"
                    checked={
                      filteredCandidates.length > 0 &&
                      filteredCandidates.every((c) => selectedIds.includes(c.id))
                    }
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filteredCandidates.map((c) => c.id) : [])
                    }
                    className="w-3.5 h-3.5 rounded border-slate-300"
                  />
                </th>
                <th className="px-4 py-3 text-left font-bold text-[#FFCB05]">Candidate</th>
                <th className="px-3 py-3 text-left font-bold">Client &amp; Role</th>
                <th className="px-3 py-3 text-left font-bold">Channel</th>
                <th className="px-3 py-3 text-left font-bold">Stage &amp; Status</th>
                <th className="px-4 py-3 text-right font-bold">Sourcing Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredCandidates.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      icon={<UserPlus className="w-6 h-6" />}
                      title="No manager-sourced candidates match your filter"
                      description="Adjust your filters above or add a new candidate."
                    />
                  </td>
                </tr>
              ) : (
                filteredCandidates.slice(0, 10).map((c) => {
                  const normStage = normalizeLifecycleStage(c.lifecycleStage) || "SOURCED";
                  return (
                    <tr key={c.id} className="hover:bg-[#FFCB05]/10 transition">
                      <td className="px-3 py-3 text-center">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(c.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked
                                ? Array.from(new Set([...prev, c.id]))
                                : prev.filter((id) => id !== c.id)
                            )
                          }
                          className="w-3.5 h-3.5 rounded border-slate-300"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-bold text-foreground">{c.fullName}</div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {c.candidateCode} &middot; {c.mobile}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <div className="font-semibold text-foreground">{c.clientName}</div>
                        <div className="text-muted-foreground">
                          {c.jobCode} &middot; {c.jobTitle}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-xs">
                        <span className="px-2 py-0.5 rounded-md bg-muted border border-border font-medium">
                          {SOURCE_TYPE_LABELS[c.sourceType] || c.sourceType}
                          {c.sourceDetail ? ` (${c.sourceDetail})` : ""}
                        </span>
                        {c.vendorName && (
                          <div className="text-[11px] text-sky-600 dark:text-sky-400 mt-0.5">
                            {c.vendorName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <StatusBadge
                          status={normStage}
                          label={CANDIDATE_STATUS_LABELS[c.status] || LIFECYCLE_STAGE_LABELS[normStage]}
                        />
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-muted-foreground tabular-nums">
                        {c.sourcingDate}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Bulk Excel Upload Drawer */}
      <BulkSourcedUploadDrawer
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        clients={clients}
        onImported={() => router.refresh()}
        teamMembers={teamMembers}
      />
    </div>
  );
}
