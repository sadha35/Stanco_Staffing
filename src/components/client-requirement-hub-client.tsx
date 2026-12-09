"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Briefcase,
  Building2,
  FileSpreadsheet,
  Plus,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AdvancedFilterBar } from "./advanced-filter-bar";
import { ReportBuilderModal } from "./report-builder-modal";
import { applyFilterGroup, type FilterFieldDefinition, type FilterGroup } from "@/lib/filter-engine";

interface ClientRow {
  id: string;
  name: string;
  industry: string;
  location: string;
  status: string;
  contactPerson: string;
  email: string;
  phone: string;
  requirementsCount: number;
  candidatesCount: number;
  recruiters: Array<{ id: string; name: string; employeeCode: string }>;
  vendors: Array<{ id: string; name: string }>;
}

interface JobRow {
  id: string;
  clientId: string;
  clientName: string;
  jobCode: string;
  title: string;
  department: string;
  location: string;
  openings: number;
  salary: string;
  employeeBenefits: string;
  qualification: string;
  experience: string;
  deadline: string;
  priority: string;
  status: string;
  jdAttachmentOriginalName: string | null;
  candidatesCount: number;
  recruiters: Array<{ id: string; name: string }>;
  vendors: Array<{ id: string; name: string }>;
}

export function ClientRequirementHubClient({
  userRole,
  canEdit,
  clients,
  jobs,
  allRecruiters,
  approvedVendors,
}: {
  userRole: string;
  canEdit: boolean;
  clients: ClientRow[];
  jobs: JobRow[];
  allRecruiters: Array<{ id: string; name: string; employeeCode: string }>;
  approvedVendors: Array<{ id: string; name: string; city: string }>;
}) {
  const router = useRouter();
  const today = new Date().toISOString().slice(0, 10);
  const [section, setSection] = useState<"clients" | "requirements">("clients");
  const [kpiFilter, setKpiFilter] = useState<
    "NONE" | "ALL_CLIENTS" | "ACTIVE_CLIENTS" | "ALL_REQS" | "OPEN_REQS" | "CLOSED_REQS" | "OVERDUE_REQS"
  >("NONE");
  const [search, setSearch] = useState("");
  const [filterGroup, setFilterGroup] = useState<FilterGroup>({ logic: "AND", conditions: [] });
  const [reportOpen, setReportOpen] = useState(false);

  // Modals
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [addJobOpen, setAddJobOpen] = useState(false);
  const [allocClient, setAllocClient] = useState<ClientRow | null>(null);
  const [allocJob, setAllocJob] = useState<JobRow | null>(null);
  const [selectedRecIds, setSelectedRecIds] = useState<string[]>([]);
  const [selectedVenIds, setSelectedVenIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  // Client Onboarding Form (strictly WITHOUT Active Count, Current Requirement, Designation, Salary, Benefits)
  const [cForm, setCForm] = useState({
    name: "",
    industry: "Manufacturing",
    location: "Chennai",
    status: "ACTIVE",
    contactPerson: "",
    email: "",
    phone: "",
    commercialTerms: "",
  });
  const [clientCommercialFile, setClientCommercialFile] = useState<File | null>(null);

  // Job Requirement Form (WITH Salary, Benefits, Department, Qualification, Experience, Deadline, Priority, Multi-Recruiter, Multi-Vendor)
  const [jForm, setJForm] = useState({
    clientId: clients[0]?.id || "",
    title: "",
    department: "",
    location: "",
    openings: "5",
    salary: "",
    employeeBenefits: "",
    qualification: "",
    experience: "",
    deadline: "",
    priority: "MEDIUM",
    description: "",
  });
  const [jRecruiterIds, setJRecruiterIds] = useState<string[]>([]);
  const [jVendorIds, setJVendorIds] = useState<string[]>([]);
  const [jdFile, setJdFile] = useState<File | null>(null);

  const clientFilterFields = useMemo<FilterFieldDefinition[]>(() => {
    const names = Array.from(new Set(clients.map((c) => c.name).filter(Boolean))).sort();
    const industries = Array.from(new Set(clients.map((c) => c.industry).filter(Boolean))).sort();
    const locations = Array.from(new Set(clients.map((c) => c.location).filter(Boolean))).sort();
    const recNames = Array.from(
      new Set(clients.flatMap((c) => c.recruiters.map((r) => r.name)).filter(Boolean))
    ).sort();
    const venNames = Array.from(
      new Set(clients.flatMap((c) => c.vendors.map((v) => v.name)).filter(Boolean))
    ).sort();
    return [
      {
        key: "name",
        label: "Client Name",
        type: "dropdown",
        options: names.map((v) => ({ value: v, label: v })),
      },
      {
        key: "industry",
        label: "Industry",
        type: "dropdown",
        options: industries.map((v) => ({ value: v, label: v })),
      },
      {
        key: "location",
        label: "Location",
        type: "dropdown",
        options: locations.map((v) => ({ value: v, label: v })),
      },
      {
        key: "status",
        label: "Status",
        type: "dropdown",
        options: [
          { value: "ACTIVE", label: "Active" },
          { value: "URGENT_HIRING", label: "Urgent Hiring" },
          { value: "ON_HOLD", label: "On Hold" },
          { value: "CLOSED", label: "Closed" },
        ],
      },
      {
        key: "recruiterNames",
        label: "Assigned Recruiter",
        type: "dropdown",
        options: recNames.map((v) => ({ value: v, label: v })),
      },
      {
        key: "vendorNames",
        label: "Assigned Vendor",
        type: "dropdown",
        options: venNames.map((v) => ({ value: v, label: v })),
      },
    ];
  }, [clients]);

  const jobFilterFields = useMemo<FilterFieldDefinition[]>(() => {
    const clientNames = Array.from(new Set(jobs.map((j) => j.clientName).filter(Boolean))).sort();
    const titles = Array.from(new Set(jobs.map((j) => j.title).filter(Boolean))).sort();
    const departments = Array.from(new Set(jobs.map((j) => j.department).filter(Boolean))).sort();
    const locations = Array.from(new Set(jobs.map((j) => j.location).filter(Boolean))).sort();
    return [
      {
        key: "clientName",
        label: "Client",
        type: "dropdown",
        options: clientNames.map((v) => ({ value: v, label: v })),
      },
      {
        key: "title",
        label: "Role / Title",
        type: "dropdown",
        options: titles.map((v) => ({ value: v, label: v })),
      },
      {
        key: "department",
        label: "Department",
        type: "dropdown",
        options: departments.map((v) => ({ value: v, label: v })),
      },
      {
        key: "location",
        label: "Location",
        type: "dropdown",
        options: locations.map((v) => ({ value: v, label: v })),
      },
      { key: "openings", label: "Openings", type: "number" },
      { key: "deadline", label: "Deadline", type: "date" },
      {
        key: "priority",
        label: "Priority",
        type: "dropdown",
        options: [
          { value: "URGENT", label: "Urgent" },
          { value: "HIGH", label: "High" },
          { value: "MEDIUM", label: "Medium" },
          { value: "LOW", label: "Low" },
        ],
      },
      {
        key: "status",
        label: "Status",
        type: "dropdown",
        options: [
          { value: "OPEN", label: "Open" },
          { value: "ON_HOLD", label: "On Hold" },
          { value: "CLOSED", label: "Closed" },
        ],
      },
    ];
  }, [jobs]);

  // Base filtered sets (react dynamically to search & Filter Builder)
  const baseFilteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = clients;
    if (q) {
      list = list.filter((c) =>
        [c.name, c.industry, c.location, c.contactPerson, c.status].join(" ").toLowerCase().includes(q)
      );
    }
    return section === "clients"
      ? applyFilterGroup(list, filterGroup, {
          name: { type: "dropdown", get: (c) => c.name },
          industry: { type: "dropdown", get: (c) => c.industry },
          location: { type: "dropdown", get: (c) => c.location },
          status: { type: "dropdown", get: (c) => c.status },
          recruiterNames: { type: "text", get: (c) => c.recruiters.map((r) => r.name).join(", ") },
          vendorNames: { type: "text", get: (c) => c.vendors.map((v) => v.name).join(", ") },
        })
      : list;
  }, [clients, search, filterGroup, section]);

  const baseFilteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = jobs;
    if (q) {
      list = list.filter((j) =>
        [j.clientName, j.jobCode, j.title, j.department, j.location, j.salary, j.priority]
          .join(" ")
          .toLowerCase()
          .includes(q)
      );
    }
    return section === "requirements"
      ? applyFilterGroup(list, filterGroup, {
          clientName: { type: "dropdown", get: (j) => j.clientName },
          title: { type: "dropdown", get: (j) => j.title },
          department: { type: "dropdown", get: (j) => j.department },
          location: { type: "dropdown", get: (j) => j.location },
          openings: { type: "number", get: (j) => j.openings },
          deadline: { type: "date", get: (j) => j.deadline },
          priority: { type: "dropdown", get: (j) => j.priority },
          status: { type: "dropdown", get: (j) => j.status },
        })
      : list;
  }, [jobs, search, filterGroup, section]);

  // Dynamic Numerical KPIs matching active filters
  const totalClients = baseFilteredClients.length;
  const activeClients = baseFilteredClients.filter((c) => c.status !== "CLOSED").length;
  const totalReqs = baseFilteredJobs.length;
  const openReqs = baseFilteredJobs.filter((j) => j.status === "OPEN").length;
  const closedReqs = baseFilteredJobs.filter((j) => j.status === "CLOSED").length;
  const overdueReqs = baseFilteredJobs.filter(
    (j) => j.status === "OPEN" && j.deadline && j.deadline < today
  ).length;

  const filteredClients = useMemo(() => {
    if (kpiFilter === "ACTIVE_CLIENTS") {
      return baseFilteredClients.filter((c) => c.status !== "CLOSED");
    }
    return baseFilteredClients;
  }, [baseFilteredClients, kpiFilter]);

  const filteredJobs = useMemo(() => {
    if (kpiFilter === "OPEN_REQS") {
      return baseFilteredJobs.filter((j) => j.status === "OPEN");
    }
    if (kpiFilter === "CLOSED_REQS") {
      return baseFilteredJobs.filter((j) => j.status === "CLOSED");
    }
    if (kpiFilter === "OVERDUE_REQS") {
      return baseFilteredJobs.filter((j) => j.status === "OPEN" && Boolean(j.deadline && j.deadline < today));
    }
    return baseFilteredJobs;
  }, [baseFilteredJobs, kpiFilter, today]);

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(cForm).forEach(([k, v]) => fd.append(k, v));
      if (clientCommercialFile) fd.append("commercialFile", clientCommercialFile);

      const res = await fetch("/api/clients", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create client.");
      toast.success("Client onboarded successfully.");
      setAddClientOpen(false);
      setClientCommercialFile(null);
      setCForm({
        name: "",
        industry: "Manufacturing",
        location: "Chennai",
        status: "ACTIVE",
        contactPerson: "",
        email: "",
        phone: "",
        commercialTerms: "",
      });
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to onboard client.");
    } finally {
      setSaving(false);
    }
  };

  const handleCreateJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jForm.clientId || !jForm.title.trim()) {
      return toast.error("Client and Role Title are required.");
    }
    setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(jForm).forEach(([k, v]) => fd.append(k, v));
      fd.append("recruiterIds", JSON.stringify(jRecruiterIds));
      fd.append("vendorIds", JSON.stringify(jVendorIds));
      if (jdFile) fd.append("jdImage", jdFile);
      const res = await fetch("/api/jobs", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create job requirement.");
      toast.success(`Job Requirement ${data.job?.jobCode || ""} created.`);
      setAddJobOpen(false);
      setJdFile(null);
      setJRecruiterIds([]);
      setJVendorIds([]);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to create requirement.");
    } finally {
      setSaving(false);
    }
  };

  const saveClientAllocations = async () => {
    if (!allocClient) return;
    setSaving(true);
    try {
      const [r1, r2] = await Promise.all([
        fetch(`/api/clients/${allocClient.id}/assignments`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ teamMemberIds: selectedRecIds }),
        }),
        fetch(`/api/clients/${allocClient.id}/vendors`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ vendorIds: selectedVenIds }),
        }),
      ]);
      if (!r1.ok || !r2.ok) throw new Error("Allocation update failed.");
      toast.success("Client recruiter & approved vendor allocations updated.");
      setAllocClient(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update allocations.");
    } finally {
      setSaving(false);
    }
  };

  const saveJobAllocations = async () => {
    if (!allocJob) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/jobs/${allocJob.id}/assignments`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ recruiterIds: selectedRecIds, vendorIds: selectedVenIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update job allocations.");
      toast.success("Requirement allocations saved.");
      setAllocJob(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save.");
    } finally {
      setSaving(false);
    }
  };

  const handleExport = async (format: "xlsx" | "csv") => {
    const res = await fetch("/api/reports/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        source: "clients_requirements",
        format,
        search,
        filters: JSON.stringify(filterGroup),
      }),
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `stanco_clients_requirements_${today}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleId = (list: string[], id: string, setter: (v: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stanco-navy dark:text-white flex items-center gap-2.5">
            <Briefcase className="w-6 h-6 text-stanco-gold" />
            Client &amp; Requirement Management
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Unified Client Onboarding, Job Requirements with Deadlines &amp; Multi-Recruiter / Approved Vendor Allocations
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                onClick={() => setAddClientOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-stanco-navy text-white hover:bg-stanco-navy/90"
              >
                <Plus className="w-3.5 h-3.5 text-stanco-gold" />
                Onboard Client
              </button>
              <button
                type="button"
                onClick={() => setAddJobOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-stanco-gold text-stanco-navy hover:bg-amber-400"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Job Requirement
              </button>
            </>
          )}
        </div>
      </div>

      {/* Interactive STANCO Outline-Border KPI Summary Cards (Click to filter within the same window) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {([
          {
            key: "ALL_CLIENTS",
            targetSection: "clients",
            label: "Total Clients",
            value: totalClients,
            border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
            tone: "text-[#102840] dark:text-white",
          },
          {
            key: "ACTIVE_CLIENTS",
            targetSection: "clients",
            label: "Active Clients",
            value: activeClients,
            border: "border-2 border-[#FFCB05]",
            tone: "text-[#102840] dark:text-[#FFCB05]",
          },
          {
            key: "ALL_REQS",
            targetSection: "requirements",
            label: "Total Requirements",
            value: totalReqs,
            border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
            tone: "text-[#102840] dark:text-white",
          },
          {
            key: "OPEN_REQS",
            targetSection: "requirements",
            label: "Open Requirements",
            value: openReqs,
            border: "border-2 border-[#FFCB05]",
            tone: "text-[#102840] dark:text-[#FFCB05]",
          },
          {
            key: "CLOSED_REQS",
            targetSection: "requirements",
            label: "Closed Requirements",
            value: closedReqs,
            border: "border-2 border-[#102840] dark:border-[#FFCB05]/70",
            tone: "text-[#102840] dark:text-white",
          },
          {
            key: "OVERDUE_REQS",
            targetSection: "requirements",
            label: "Overdue Requirements",
            value: overdueReqs,
            border: "border-2 border-[#FFCB05]",
            tone: "text-[#102840] dark:text-[#FFCB05]",
          },
        ] as const).map((k) => {
          const isActive = kpiFilter === k.key;
          return (
            <button
              key={k.key}
              type="button"
              onClick={() => {
                setSection(k.targetSection);
                setKpiFilter((prev) => (prev === k.key ? "NONE" : k.key));
              }}
              className={`text-left rounded-2xl bg-white dark:bg-slate-900 p-4 shadow-card hover:shadow-float hover:scale-[1.01] transition-all cursor-pointer ${
                isActive ? "ring-2 ring-offset-2 ring-[#FFCB05]" : ""
              }`}
            >
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {k.label}
              </div>
              <div className={`text-2xl font-extrabold mt-1 tabular-nums ${k.tone}`}>{k.value}</div>
              <div className="text-[10.5px] font-semibold text-slate-500 mt-1">
                {isActive ? "Showing filtered ✓" : "Click to filter →"}
              </div>
            </button>
          );
        })}
      </div>

      {/* Section Toggle */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
        <button
          type="button"
          onClick={() => {
            setSection("clients");
            setFilterGroup({ logic: "AND", conditions: [] });
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold ${
            section === "clients"
              ? "bg-stanco-navy text-white"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
          }`}
        >
          <Building2 className="w-3.5 h-3.5" />
          Clients ({clients.length})
        </button>
        <button
          type="button"
          onClick={() => {
            setSection("requirements");
            setFilterGroup({ logic: "AND", conditions: [] });
          }}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold ${
            section === "requirements"
              ? "bg-stanco-navy text-white"
              : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          Job Requirements ({jobs.length})
        </button>
      </div>

      {/* Main Table Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-4">
        <AdvancedFilterBar
          search={search}
          onSearchChange={setSearch}
          searchPlaceholder={
            section === "clients"
              ? "Search clients by name, industry, location, contact..."
              : "Search requirements by client, code, title, department, salary..."
          }
          fields={section === "clients" ? clientFilterFields : jobFilterFields}
          filterGroup={filterGroup}
          onFilterGroupChange={setFilterGroup}
          onExport={handleExport}
          exportSource="clients_requirements"
          onOpenReportBuilder={() => setReportOpen(true)}
        />

        {section === "clients" ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-stanco-navy text-white">
                <tr>
                  <th className="px-3 py-2.5 text-left font-bold">Client</th>
                  <th className="px-3 py-2.5 text-left font-bold">Location</th>
                  <th className="px-3 py-2.5 text-left font-bold">Contact</th>
                  <th className="px-3 py-2.5 text-left font-bold">Assigned Recruiters</th>
                  <th className="px-3 py-2.5 text-left font-bold">Assigned Approved Vendors</th>
                  <th className="px-3 py-2.5 text-right font-bold">Reqs</th>
                  <th className="px-3 py-2.5 text-right font-bold">Sourced</th>
                  <th className="px-3 py-2.5 text-left font-bold">Status</th>
                  {canEdit && <th className="px-3 py-2.5 text-center font-bold">Allocate</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredClients.slice(0, 10).map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-800 dark:text-slate-100">{c.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.industry}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-slate-700 dark:text-slate-300 font-medium">
                      {c.location || "—"}
                    </td>
                    <td className="px-3 py-2.5">
                      <div>{c.contactPerson || "—"}</div>
                      <div className="text-[11px] text-slate-500">{c.phone || c.email}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {c.recruiters.length === 0 ? (
                          <span className="text-slate-400">None</span>
                        ) : (
                          c.recruiters.map((r) => (
                            <span
                              key={r.id}
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-stanco-navy/10 dark:bg-stanco-gold/15 text-stanco-navy dark:text-stanco-gold"
                            >
                              {r.name}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {c.vendors.length === 0 ? (
                          <span className="text-slate-400">None</span>
                        ) : (
                          c.vendors.map((v) => (
                            <span
                              key={v.id}
                              className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-emerald-100 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300"
                            >
                              {v.name}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                      {c.requirementsCount}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-stanco-navy dark:text-stanco-gold">
                      {c.candidatesCount}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-sky-100 text-sky-700">
                        {c.status}
                      </span>
                    </td>
                    {canEdit && (
                      <td className="px-3 py-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            setAllocClient(c);
                            setSelectedRecIds(c.recruiters.map((r) => r.id));
                            setSelectedVenIds(c.vendors.map((v) => v.id));
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-stanco-navy hover:text-white font-semibold"
                        >
                          <Users className="w-3 h-3" />
                          Assign
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-xs">
              <thead className="bg-stanco-navy text-white">
                <tr>
                  <th className="px-3 py-2.5 text-left font-bold">Requirement</th>
                  <th className="px-3 py-2.5 text-left font-bold">Salary &amp; Benefits</th>
                  <th className="px-3 py-2.5 text-left font-bold">Qual / Exp</th>
                  <th className="px-3 py-2.5 text-right font-bold">Openings</th>
                  <th className="px-3 py-2.5 text-left font-bold">Deadline</th>
                  <th className="px-3 py-2.5 text-left font-bold">Assigned Team &amp; Vendors</th>
                  {canEdit && <th className="px-3 py-2.5 text-center font-bold">Allocate</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredJobs.slice(0, 10).map((j) => {
                  const isOverdue = j.status === "OPEN" && Boolean(j.deadline && j.deadline < today);
                  return (
                    <tr
                      key={j.id}
                      className={
                        isOverdue
                          ? "bg-rose-50/60 dark:bg-rose-950/20 hover:bg-rose-50"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }
                    >
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-slate-800 dark:text-slate-100">
                          {j.jobCode} · {j.title}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {j.clientName} {j.department ? `· ${j.department}` : ""} · {j.location}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold">{j.salary || "—"}</div>
                        <div className="text-[11px] text-slate-500">{j.employeeBenefits || "—"}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{j.qualification || "—"}</div>
                        <div className="text-[11px] text-slate-500">{j.experience || "—"}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold">{j.openings}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        {j.deadline ? (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                              isOverdue
                                ? "bg-rose-100 text-rose-700"
                                : "bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {isOverdue && <AlertTriangle className="w-3 h-3" />}
                            {j.deadline} {isOverdue ? "(OVERDUE)" : ""}
                          </span>
                        ) : (
                          <span className="text-slate-400">No deadline</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {j.recruiters.map((r) => (
                            <span
                              key={r.id}
                              className="px-1.5 py-0.5 rounded bg-stanco-navy/10 text-[10px] font-semibold text-stanco-navy dark:text-stanco-gold"
                            >
                              {r.name}
                            </span>
                          ))}
                          {j.vendors.map((v) => (
                            <span
                              key={v.id}
                              className="px-1.5 py-0.5 rounded bg-emerald-100 text-[10px] font-semibold text-emerald-700"
                            >
                              V: {v.name}
                            </span>
                          ))}
                        </div>
                      </td>
                      {canEdit && (
                        <td className="px-3 py-2.5 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setAllocJob(j);
                              setSelectedRecIds(j.recruiters.map((r) => r.id));
                              setSelectedVenIds(j.vendors.map((v) => v.id));
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-stanco-navy hover:text-white font-semibold"
                          >
                            <Users className="w-3 h-3" />
                            Assign
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Onboard Client Modal (Clean — NO Salary/Designation/ActiveCount/CurrentReq/Benefits) */}
      {addClientOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateClient}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 bg-stanco-navy text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">Onboard New Client</h3>
              <button type="button" onClick={() => setAddClientOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={cForm.name}
                onChange={(e) => setCForm({ ...cForm, name: e.target.value })}
                placeholder="Client Name *"
                className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
              <input
                value={cForm.industry}
                onChange={(e) => setCForm({ ...cForm, industry: e.target.value })}
                placeholder="Industry"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                value={cForm.location}
                onChange={(e) => setCForm({ ...cForm, location: e.target.value })}
                placeholder="Location *"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
              <input
                value={cForm.contactPerson}
                onChange={(e) => setCForm({ ...cForm, contactPerson: e.target.value })}
                placeholder="Primary Contact Person"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                value={cForm.phone}
                onChange={(e) => setCForm({ ...cForm, phone: e.target.value })}
                placeholder="Contact Phone"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                type="email"
                value={cForm.email}
                onChange={(e) => setCForm({ ...cForm, email: e.target.value })}
                placeholder="Contact Email"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <select
                value={cForm.status}
                onChange={(e) => setCForm({ ...cForm, status: e.target.value })}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="ACTIVE">Active</option>
                <option value="URGENT_HIRING">Urgent Hiring</option>
                <option value="ON_HOLD">On Hold</option>
              </select>
              <textarea
                value={cForm.commercialTerms}
                onChange={(e) => setCForm({ ...cForm, commercialTerms: e.target.value })}
                placeholder="Commercials / Fee Structure (e.g. 8.33% of CTC, 30-day replacement guarantee...)"
                rows={3}
                className="sm:col-span-2 px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 resize-y"
              />
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Commercials File Attachment (PDF, DOC, DOCX, XLS, XLSX, PNG, JPG)
                </label>
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg"
                  onChange={(e) => setClientCommercialFile(e.target.files?.[0] || null)}
                  className="w-full text-xs file:mr-3 file:px-3 file:py-1.5 file:rounded-lg file:border-0 file:bg-stanco-navy file:text-white file:font-semibold file:cursor-pointer rounded-xl border border-slate-200 dark:border-slate-700 p-1.5 bg-white dark:bg-slate-800"
                />
                {clientCommercialFile && (
                  <p className="text-[11px] text-emerald-600 font-semibold mt-1">
                    Attached: {clientCommercialFile.name}
                  </p>
                )}
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddClientOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-stanco-navy text-white"
              >
                {saving ? "Saving..." : "Save Client"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Job Requirement Modal */}
      {addJobOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleCreateJob}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl"
          >
            <div className="px-5 py-3.5 bg-stanco-navy text-white flex items-center justify-between sticky top-0">
              <h3 className="text-sm font-bold">Add Job Requirement</h3>
              <button type="button" onClick={() => setAddJobOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={jForm.clientId}
                onChange={(e) => setJForm({ ...jForm, clientId: e.target.value })}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              >
                <option value="">Select Client *</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <input
                value={jForm.title}
                onChange={(e) => setJForm({ ...jForm, title: e.target.value })}
                placeholder="Role / Designation *"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
              <input
                value={jForm.department}
                onChange={(e) => setJForm({ ...jForm, department: e.target.value })}
                placeholder="Department (e.g. Production, Quality)"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                value={jForm.location}
                onChange={(e) => setJForm({ ...jForm, location: e.target.value })}
                placeholder="Work Location *"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                required
              />
              <input
                type="number"
                min={1}
                value={jForm.openings}
                onChange={(e) => setJForm({ ...jForm, openings: e.target.value })}
                placeholder="Openings *"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                value={jForm.salary}
                onChange={(e) => setJForm({ ...jForm, salary: e.target.value })}
                placeholder="Salary (e.g. ₹18,000 - ₹24,000 / mo)"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                value={jForm.employeeBenefits}
                onChange={(e) => setJForm({ ...jForm, employeeBenefits: e.target.value })}
                placeholder="Employee Benefits (PF, ESIC, Food, Transport)"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                value={jForm.qualification}
                onChange={(e) => setJForm({ ...jForm, qualification: e.target.value })}
                placeholder="Qualification (e.g. Diploma / B.E / ITI)"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <input
                value={jForm.experience}
                onChange={(e) => setJForm({ ...jForm, experience: e.target.value })}
                placeholder="Experience (e.g. 0–3 Years)"
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              />
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-0.5">
                  Requirement Deadline
                </label>
                <input
                  type="date"
                  value={jForm.deadline}
                  onChange={(e) => setJForm({ ...jForm, deadline: e.target.value })}
                  className="w-full px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
              </div>
              <select
                value={jForm.priority}
                onChange={(e) => setJForm({ ...jForm, priority: e.target.value })}
                className="px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              >
                <option value="LOW">Priority: Low</option>
                <option value="MEDIUM">Priority: Medium</option>
                <option value="HIGH">Priority: High</option>
                <option value="URGENT">Priority: Urgent</option>
              </select>
              <div className="sm:col-span-2">
                <label className="block text-[10.5px] font-bold text-slate-500 mb-1">
                  JD Image / PDF Attachment (Optional)
                </label>
                <input
                  type="file"
                  accept=".png,.jpg,.jpeg,.webp,.pdf"
                  onChange={(e) => setJdFile(e.target.files?.[0] || null)}
                  className="text-xs"
                />
              </div>

              {/* Multi-Recruiter Checkboxes */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Allocate Recruiters ({jRecruiterIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                  {allRecruiters.map((r) => (
                    <label
                      key={r.id}
                      className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={jRecruiterIds.includes(r.id)}
                        onChange={() => toggleId(jRecruiterIds, r.id, setJRecruiterIds)}
                      />
                      {r.name}
                    </label>
                  ))}
                </div>
              </div>

              {/* Multi-Vendor Checkboxes (Approved Active Vendors Only) */}
              <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Allocate Approved Vendors ({jVendorIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                  {approvedVendors.map((v) => (
                    <label
                      key={v.id}
                      className="inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={jVendorIds.includes(v.id)}
                        onChange={() => toggleId(jVendorIds, v.id, setJVendorIds)}
                      />
                      {v.name}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddJobOpen(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-stanco-navy text-white"
              >
                {saving ? "Creating..." : "Create Requirement"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Allocation Modal (Client or Job) */}
      {(allocClient || allocJob) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-stanco-navy text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                Allocate Recruiters &amp; Approved Vendors —{" "}
                {allocClient ? allocClient.name : `${allocJob?.jobCode} ${allocJob?.title}`}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setAllocClient(null);
                  setAllocJob(null);
                }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <div className="text-xs font-bold mb-2">
                  Recruiters ({selectedRecIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                  {allRecruiters.map((r) => (
                    <label
                      key={r.id}
                      className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedRecIds.includes(r.id)}
                        onChange={() => toggleId(selectedRecIds, r.id, setSelectedRecIds)}
                      />
                      {r.name}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold mb-2">
                  Approved Active Vendors ({selectedVenIds.length} selected)
                </div>
                <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto">
                  {approvedVendors.map((v) => (
                    <label
                      key={v.id}
                      className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/30 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedVenIds.includes(v.id)}
                        onChange={() => toggleId(selectedVenIds, v.id, setSelectedVenIds)}
                      />
                      {v.name}
                    </label>
                  ))}
                </div>
              </div>
            </div>
            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setAllocClient(null);
                  setAllocJob(null);
                }}
                className="px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={allocClient ? saveClientAllocations : saveJobAllocations}
                className="px-4 py-2 text-xs font-bold rounded-xl bg-stanco-navy text-white"
              >
                {saving ? "Saving..." : "Save Allocations"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ReportBuilderModal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        defaultSource="clients_requirements"
        userRole={userRole}
      />
    </div>
  );
}
