"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  ChevronDown,
  Copy,
  Download,
  Edit2,
  FileSpreadsheet,
  Filter,
  GraduationCap,
  Handshake,
  Mail,
  MapPin,
  Phone,
  Plus,
  Power,
  Search,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  FormField,
  Input,
  KpiCard,
  Select,
  StatusBadge,
  Textarea,
} from "./ui/primitives";

export interface DirectoryEntryRow {
  id: string;
  recordType: "VENDOR" | "COLLEGE";
  name: string;
  city: string;
  state: string;
  address: string;
  contactPerson: string;
  designation: string;
  primaryPhone: string;
  alternatePhone: string;
  email: string;
  website: string;
  category: string;
  courses: string;
  serviceLocations: string;
  notes: string;
  isActive: boolean;
}

export function DirectoryClient({
  isAdmin,
  canAddCollege = isAdmin,
  initialCityFilter,
  initialTypeFilter,
  initialEntries,
  importHistory,
}: {
  isAdmin: boolean;
  canAddCollege?: boolean;
  initialCityFilter: string;
  initialTypeFilter: string;
  initialEntries: DirectoryEntryRow[];
  importHistory: Array<{
    id: string;
    fileName: string;
    totalRows: number;
    importedCount: number;
    skippedCount: number;
    failedCount: number;
    uploadedBy: string;
    createdAt: string;
  }>;
}) {
  const router = useRouter();
  const [entries, setEntries] = useState<DirectoryEntryRow[]>(initialEntries);
  const [search, setSearch] = useState(initialCityFilter);
  const [typeFilter, setTypeFilter] = useState(initialTypeFilter);
  const [cityFilter, setCityFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [courseFilter, setCourseFilter] = useState("");
  const [contactFilter, setContactFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("ACTIVE");
  const [showFilters, setShowFilters] = useState(false);

  const [detailEntry, setDetailEntry] = useState<DirectoryEntryRow | null>(null);
  const [editDrawer, setEditDrawer] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Admin Excel Import Drawer
  const [importDrawer, setImportDrawer] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [duplicateStrategy, setDuplicateStrategy] = useState<"skip" | "update">("skip");
  const [importLoading, setImportLoading] = useState(false);
  const [importPreview, setImportPreview] = useState<{
    totalRows: number;
    validCount: number;
    invalidCount: number;
    duplicateCount: number;
    rows: Array<{
      rowNumber: number;
      data: { recordType: string; name: string; city: string; primaryPhone: string };
      valid: boolean;
      isDuplicate: boolean;
      errors: string[];
    }>;
  } | null>(null);

  const [form, setForm] = useState<Omit<DirectoryEntryRow, "id">>({
    recordType: "VENDOR",
    name: "",
    city: "",
    state: "",
    address: "",
    contactPerson: "",
    designation: "",
    primaryPhone: "",
    alternatePhone: "",
    email: "",
    website: "",
    category: "",
    courses: "",
    serviceLocations: "",
    notes: "",
    isActive: true,
  });

  const availableCities = useMemo(
    () => Array.from(new Set(entries.map((e) => e.city).filter(Boolean))).sort(),
    [entries]
  );

  const availableStates = useMemo(
    () => Array.from(new Set(entries.map((e) => e.state).filter(Boolean))).sort(),
    [entries]
  );

  const availableCategories = useMemo(
    () => Array.from(new Set(entries.map((e) => e.category).filter(Boolean))).sort(),
    [entries]
  );

  const hasFilters = Boolean(
    search ||
      typeFilter ||
      cityFilter ||
      stateFilter ||
      categoryFilter ||
      courseFilter ||
      contactFilter
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const courseQ = courseFilter.trim().toLowerCase();
    return entries.filter((e) => {
      if (typeFilter && e.recordType !== typeFilter) return false;
      if (cityFilter && e.city !== cityFilter) return false;
      if (stateFilter && e.state !== stateFilter) return false;
      if (categoryFilter && e.category !== categoryFilter) return false;
      if (courseQ && !e.courses.toLowerCase().includes(courseQ)) return false;
      if (contactFilter === "HAS_PHONE" && !e.primaryPhone) return false;
      if (contactFilter === "HAS_EMAIL" && !e.email) return false;
      if (contactFilter === "HAS_WEBSITE" && !e.website) return false;
      if (statusFilter === "ACTIVE" && !e.isActive) return false;
      if (statusFilter === "INACTIVE" && e.isActive) return false;
      if (!q) return true;
      return (
        e.city.toLowerCase().includes(q) ||
        e.serviceLocations.toLowerCase().includes(q) ||
        e.name.toLowerCase().includes(q) ||
        e.contactPerson.toLowerCase().includes(q) ||
        e.primaryPhone.toLowerCase().includes(q) ||
        e.email.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.courses.toLowerCase().includes(q)
      );
    });
  }, [
    entries,
    search,
    typeFilter,
    cityFilter,
    stateFilter,
    categoryFilter,
    courseFilter,
    contactFilter,
    statusFilter,
  ]);

  function copyText(value: string, label: string) {
    if (!value) return;
    navigator.clipboard.writeText(value);
    toast.success(`Copied ${label}: ${value}`);
  }

  function openCreate(defaultType: "VENDOR" | "COLLEGE" = "VENDOR") {
    setEditingId(null);
    setForm({
      recordType: isAdmin ? defaultType : "COLLEGE",
      name: "",
      city: "",
      state: "",
      address: "",
      contactPerson: "",
      designation: "",
      primaryPhone: "",
      alternatePhone: "",
      email: "",
      website: "",
      category: "",
      courses: "",
      serviceLocations: "",
      notes: "",
      isActive: true,
    });
    setEditDrawer(true);
  }

  function openEdit(e: DirectoryEntryRow) {
    setEditingId(e.id);
    const { id: _id, ...rest } = e;
    void _id;
    setForm(rest);
    setEditDrawer(true);
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId ? `/api/directory/${editingId}` : "/api/directory";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not save directory record.");
        setSaving(false);
        return;
      }
      if (editingId) {
        setEntries((prev) => prev.map((item) => (item.id === editingId ? data.entry : item)));
        toast.success(`Updated '${data.entry.name}'.`);
      } else {
        setEntries((prev) => [data.entry, ...prev]);
        toast.success(`Added '${data.entry.name}' to directory.`);
      }
      setEditDrawer(false);
      router.refresh();
    } catch {
      toast.error("Network error saving record.");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(entry: DirectoryEntryRow) {
    try {
      const res = await fetch(`/api/directory/${entry.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !entry.isActive }),
      });
      if (!res.ok) {
        toast.error("Could not update status.");
        return;
      }
      setEntries((prev) =>
        prev.map((item) =>
          item.id === entry.id ? { ...item, isActive: !entry.isActive } : item
        )
      );
      toast.info(`${entry.name} is now ${!entry.isActive ? "Active" : "Inactive"}.`);
    } catch {
      toast.error("Network error.");
    }
  }

  async function handleDirectoryImport(mode: "preview" | "commit" | "error_workbook") {
    if (!importFile) {
      toast.error("Select an .xlsx file first.");
      return;
    }
    setImportLoading(true);
    try {
      const fd = new FormData();
      fd.append("mode", mode);
      fd.append("duplicateStrategy", duplicateStrategy);
      fd.append("file", importFile);

      const res = await fetch("/api/directory/import", { method: "POST", body: fd });
      if (mode === "error_workbook") {
        if (!res.ok) {
          toast.error("Failed to generate error workbook.");
        } else {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "stanco-directory-import-errors.xlsx";
          a.click();
          URL.revokeObjectURL(url);
        }
        setImportLoading(false);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Import failed.");
      } else if (mode === "preview") {
        setImportPreview(data);
        toast.info(
          `Preview ready: ${data.validCount} valid, ${data.duplicateCount} duplicate(s), ${data.invalidCount} invalid.`
        );
      } else {
        toast.success(
          `Imported ${data.importedCount}, skipped ${data.skippedCount}, failed ${data.failedCount}.`
        );
        setImportPreview(null);
        setImportFile(null);
        setImportDrawer(false);
        router.refresh();
      }
    } catch {
      toast.error("Network error during directory import.");
    } finally {
      setImportLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="bg-[#102840] px-5 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              STANCO SOURCING NETWORK
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">
              Vendor &amp; College Placement Directory
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Search regional vendors and college placement officers by city, specialization, or
              contact details
            </p>
          </div>

          {(isAdmin || canAddCollege) && (
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && (
                <>
                  <a
                    href="/api/directory/template"
                    download="stanco-vendor-college-directory-template.xlsx"
                  >
                    <Button
                      variant="secondary"
                      size="sm"
                      className="bg-white/10 text-white border-white/20 hover:bg-white/20"
                    >
                      <Download className="w-3.5 h-3.5 text-[#FFCB05]" />
                      Excel Template
                    </Button>
                  </a>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="bg-white/10 text-white border-white/20 hover:bg-white/20"
                    onClick={() => setImportDrawer(true)}
                  >
                    <Upload className="w-3.5 h-3.5 text-[#FFCB05]" />
                    Bulk Import Excel
                  </Button>
                  <Button variant="gold" size="sm" onClick={() => openCreate("VENDOR")}>
                    <Plus className="w-4 h-4" />
                    Add Entry
                  </Button>
                </>
              )}
              {!isAdmin && canAddCollege && (
                <Button variant="gold" size="sm" onClick={() => openCreate("COLLEGE")}>
                  <Plus className="w-4 h-4" />
                  Add College
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          label="Total Directory Contacts"
          value={entries.length}
          icon={<Building2 className="w-5 h-5" />}
          tone="navy"
        />
        <KpiCard
          label="Vendors"
          value={entries.filter((e) => e.recordType === "VENDOR").length}
          icon={<Handshake className="w-5 h-5" />}
          tone="gold"
        />
        <KpiCard
          label="Colleges & Institutions"
          value={entries.filter((e) => e.recordType === "COLLEGE").length}
          icon={<GraduationCap className="w-5 h-5" />}
          tone="emerald"
        />
      </div>

      {/* Collapsible Search & Directory Filter Bar */}
      <Card className="p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, city, service locations, contact person, phone, email..."
              className="pl-10"
            />
          </div>
          {(() => {
            const activeCount = [
              typeFilter,
              cityFilter,
              stateFilter,
              categoryFilter,
              courseFilter,
              contactFilter,
              isAdmin && statusFilter !== "ACTIVE" ? statusFilter || "ALL" : "",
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
          <span className="text-xs text-muted-foreground tabular-nums">
            Showing <strong className="text-foreground">{filtered.length}</strong> of{" "}
            {entries.length} entries
          </span>
          {hasFilters && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setSearch("");
                setTypeFilter("");
                setCityFilter("");
                setStateFilter("");
                setCategoryFilter("");
                setCourseFilter("");
                setContactFilter("");
              }}
            >
              Clear All Filters
            </Button>
          )}
        </div>

        <div
          className={`grid transition-[grid-template-rows,opacity] duration-500 ease-in-out ${
            showFilters ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
          }`}
        >
          <div className="overflow-hidden">
            <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
                <option value="">All Record Types</option>
                <option value="VENDOR">Vendors</option>
                <option value="COLLEGE">Colleges &amp; Institutions</option>
              </Select>

              <Select value={cityFilter} onChange={(e) => setCityFilter(e.target.value)}>
                <option value="">All Cities / Districts ({availableCities.length})</option>
                {availableCities.map((ct) => (
                  <option key={ct} value={ct}>
                    {ct}
                  </option>
                ))}
              </Select>

              <Select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)}>
                <option value="">All States ({availableStates.length})</option>
                {availableStates.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </Select>

              <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                <option value="">All Categories ({availableCategories.length})</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>

              <Input
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
                placeholder="Filter by course (e.g. Diploma, ITI, B.E)..."
              />

              <Select value={contactFilter} onChange={(e) => setContactFilter(e.target.value)}>
                <option value="">All Contact Channels</option>
                <option value="HAS_PHONE">Has Phone Number</option>
                <option value="HAS_EMAIL">Has Email Address</option>
                <option value="HAS_WEBSITE">Has Website</option>
              </Select>

              {isAdmin && (
                <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ACTIVE">Active Entries</option>
                  <option value="INACTIVE">Inactive Entries</option>
                  <option value="">All Status</option>
                </Select>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Directory Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#102840] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3.5 text-left font-bold text-[#FFCB05]">Name &amp; Type</th>
                <th className="px-3 py-3.5 text-left font-bold">Location</th>
                <th className="px-3 py-3.5 text-left font-bold">Contact Person</th>
                <th className="px-3 py-3.5 text-left font-bold">Phone &amp; Email</th>
                <th className="px-3 py-3.5 text-left font-bold">Category / Courses</th>
                <th className="px-4 py-3.5 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <EmptyState
                      icon={<MapPin className="w-6 h-6" />}
                      title="No directory contacts found"
                      description={
                        isAdmin
                          ? "Add a vendor/college manually or upload an Excel workbook using the official template."
                          : "Try searching another city, specialization, or contact name."
                      }
                    />
                  </td>
                </tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-[#FFCB05]/10 transition">
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setDetailEntry(e)}
                        className="text-left hover:underline font-bold text-foreground block"
                      >
                        {e.name}
                      </button>
                      <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted border border-border">
                        {e.recordType === "COLLEGE" ? (
                          <GraduationCap className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Handshake className="w-3 h-3 text-sky-600" />
                        )}
                        {e.recordType === "COLLEGE" ? "College" : "Vendor"}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="font-semibold text-foreground">{e.city}</div>
                      {e.state && <div className="text-muted-foreground">{e.state}</div>}
                    </td>
                    <td className="px-3 py-3 text-xs">
                      <div className="font-semibold text-foreground">
                        {e.contactPerson || "—"}
                      </div>
                      {e.designation && (
                        <div className="text-muted-foreground">{e.designation}</div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs space-y-1">
                      {e.primaryPhone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3 h-3 text-muted-foreground" />
                          <span className="tabular-nums font-medium">{e.primaryPhone}</span>
                          <button
                            type="button"
                            onClick={() => copyText(e.primaryPhone, "phone")}
                            className="p-0.5 text-muted-foreground hover:text-foreground"
                            title="Copy phone"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                      {e.email && (
                        <div className="flex items-center gap-1.5">
                          <Mail className="w-3 h-3 text-muted-foreground" />
                          <span className="break-all">{e.email}</span>
                          <button
                            type="button"
                            onClick={() => copyText(e.email, "email")}
                            className="p-0.5 text-muted-foreground hover:text-foreground"
                            title="Copy email"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-xs text-muted-foreground max-w-[240px] whitespace-normal break-words">
                      {e.category || e.courses || "—"}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      <Button variant="secondary" size="sm" onClick={() => setDetailEntry(e)}>
                        Details
                      </Button>
                      {isAdmin && (
                        <>
                          <Button variant="secondary" size="sm" onClick={() => openEdit(e)}>
                            <Edit2 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleToggleActive(e)}
                            title={e.isActive ? "Deactivate" : "Reactivate"}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </Button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Contact Detail Drawer */}
      <Drawer
        open={Boolean(detailEntry)}
        onClose={() => setDetailEntry(null)}
        title={detailEntry?.name || "Directory Details"}
        subtitle={
          detailEntry
            ? `${detailEntry.recordType === "COLLEGE" ? "College / Institution" : "Vendor"} • ${detailEntry.city}${detailEntry.state ? `, ${detailEntry.state}` : ""}`
            : ""
        }
      >
        {detailEntry && (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <StatusBadge status={detailEntry.isActive ? "ACTIVE" : "INACTIVE"} />
              <span className="text-xs text-muted-foreground">{detailEntry.category}</span>
            </div>

            <div className="rounded-xl bg-muted/40 border border-border p-4 space-y-2.5 text-xs">
              <div>
                <span className="text-muted-foreground">Contact Person:</span>{" "}
                <strong className="text-foreground">
                  {detailEntry.contactPerson || "—"}
                  {detailEntry.designation ? ` (${detailEntry.designation})` : ""}
                </strong>
              </div>
              {detailEntry.primaryPhone && (
                <div className="flex items-center justify-between">
                  <span>
                    <span className="text-muted-foreground">Primary Phone:</span>{" "}
                    <strong className="tabular-nums">{detailEntry.primaryPhone}</strong>
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => copyText(detailEntry.primaryPhone, "primary phone")}
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </Button>
                </div>
              )}
              {detailEntry.alternatePhone && (
                <div>
                  <span className="text-muted-foreground">Alternate Phone:</span>{" "}
                  <strong className="tabular-nums">{detailEntry.alternatePhone}</strong>
                </div>
              )}
              {detailEntry.email && (
                <div className="flex items-center justify-between">
                  <span>
                    <span className="text-muted-foreground">Email:</span>{" "}
                    <strong>{detailEntry.email}</strong>
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => copyText(detailEntry.email, "email")}
                  >
                    <Copy className="w-3 h-3" /> Copy
                  </Button>
                </div>
              )}
              {detailEntry.address && (
                <div>
                  <span className="text-muted-foreground">Address:</span> {detailEntry.address}
                </div>
              )}
              {detailEntry.courses && (
                <div>
                  <span className="text-muted-foreground">Courses / Disciplines:</span>{" "}
                  {detailEntry.courses}
                </div>
              )}
              {detailEntry.serviceLocations && (
                <div>
                  <span className="text-muted-foreground">Service Locations:</span>{" "}
                  {detailEntry.serviceLocations}
                </div>
              )}
              {detailEntry.notes && (
                <div>
                  <span className="text-muted-foreground">Notes:</span> {detailEntry.notes}
                </div>
              )}
            </div>
          </div>
        )}
      </Drawer>

      {/* Add / Edit Single Entry Drawer */}
      {(isAdmin || canAddCollege) && (
        <Drawer
          open={editDrawer}
          onClose={() => setEditDrawer(false)}
          title={
            editingId
              ? `Edit ${form.recordType === "COLLEGE" ? "College" : "Vendor"} Entry`
              : `Add Single ${form.recordType === "COLLEGE" ? "College" : "Vendor"}`
          }
          subtitle="Centralized directory with duplicate prevention"
        >
          <form onSubmit={handleSaveEntry} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Record Type" required>
                <Select
                  value={form.recordType}
                  disabled={!isAdmin}
                  onChange={(e) =>
                    setForm({ ...form, recordType: e.target.value as "VENDOR" | "COLLEGE" })
                  }
                >
                  {isAdmin && <option value="VENDOR">Vendor</option>}
                  <option value="COLLEGE">College / Institution</option>
                </Select>
              </FormField>
              <FormField label="City / Location" required>
                <Input
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  placeholder="e.g. Chennai"
                  required
                />
              </FormField>
            </div>
            <FormField
              label={form.recordType === "COLLEGE" ? "College / Institution Name" : "Vendor Name"}
              required
            >
              <Input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="State">
                <Input
                  value={form.state}
                  onChange={(e) => setForm({ ...form, state: e.target.value })}
                  placeholder="e.g. Tamil Nadu"
                />
              </FormField>
              <FormField label="Status">
                <Select
                  value={form.isActive ? "ACTIVE" : "INACTIVE"}
                  onChange={(e) => setForm({ ...form, isActive: e.target.value === "ACTIVE" })}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                </Select>
              </FormField>
            </div>
            <FormField label="Address">
              <Input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Street, area, pincode"
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Contact Person">
                <Input
                  value={form.contactPerson}
                  onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                />
              </FormField>
              <FormField label="Designation">
                <Input
                  value={form.designation}
                  onChange={(e) => setForm({ ...form, designation: e.target.value })}
                  placeholder="Placement Officer / Manager"
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Primary Phone" hint="Required if Email is blank">
                <Input
                  value={form.primaryPhone}
                  onChange={(e) => setForm({ ...form, primaryPhone: e.target.value })}
                  placeholder="+91..."
                />
              </FormField>
              <FormField label="Alternate Phone">
                <Input
                  value={form.alternatePhone}
                  onChange={(e) => setForm({ ...form, alternatePhone: e.target.value })}
                  placeholder="+91..."
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Email" hint="Required if Phone is blank">
                <Input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </FormField>
              <FormField label="Website">
                <Input
                  value={form.website}
                  onChange={(e) => setForm({ ...form, website: e.target.value })}
                  placeholder="https://..."
                />
              </FormField>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Category / Specialization">
                <Input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                />
              </FormField>
              <FormField label="Service Locations">
                <Input
                  value={form.serviceLocations}
                  onChange={(e) => setForm({ ...form, serviceLocations: e.target.value })}
                  placeholder="Cities / districts covered"
                />
              </FormField>
            </div>
            {form.recordType === "COLLEGE" && (
              <FormField label="Courses / Disciplines">
                <Input
                  value={form.courses}
                  onChange={(e) => setForm({ ...form, courses: e.target.value })}
                  placeholder="e.g. Diploma, ITI, B.E., B.Sc., Arts & Science"
                />
              </FormField>
            )}
            <FormField label="Notes">
              <Textarea
                rows={2}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </FormField>
            <div className="pt-3 border-t border-border flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setEditDrawer(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="gold" loading={saving}>
                Save {form.recordType === "COLLEGE" ? "College" : "Vendor"}
              </Button>
            </div>
          </form>
        </Drawer>
      )}

      {/* Admin Excel Import Drawer */}
      {isAdmin && (
        <Drawer
          open={importDrawer}
          onClose={() => setImportDrawer(false)}
          title="Import Vendor & College Directory (.xlsx)"
          subtitle="Preview, validate, resolve duplicates, and import"
          widthClass="max-w-2xl"
        >
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-muted/40 border border-border p-4">
              <div className="text-xs">
                <div className="font-bold text-foreground">Official Workbook Template</div>
                <div className="text-muted-foreground">
                  stanco-vendor-college-directory-template.xlsx
                </div>
              </div>
              <a
                href="/api/directory/template"
                download="stanco-vendor-college-directory-template.xlsx"
              >
                <Button variant="gold" size="sm">
                  <Download className="w-3.5 h-3.5" />
                  Download Template
                </Button>
              </a>
            </div>

            <label className="rounded-2xl border-2 border-dashed border-border hover:border-[#FFCB05] p-6 flex flex-col items-center justify-center text-center cursor-pointer transition bg-card">
              <FileSpreadsheet className="w-7 h-7 text-[#102840] dark:text-[#FFCB05] mb-2" />
              <span className="text-sm font-bold text-foreground">
                {importFile ? importFile.name : "Choose Directory Excel Workbook (.xlsx)"}
              </span>
              <input
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) => {
                  setImportFile(e.target.files?.[0] || null);
                  setImportPreview(null);
                }}
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <FormField label="If Duplicate Found" className="w-56">
                <Select
                  value={duplicateStrategy}
                  onChange={(e) => setDuplicateStrategy(e.target.value as "skip" | "update")}
                >
                  <option value="skip">Skip existing record (safe)</option>
                  <option value="update">Update existing record</option>
                </Select>
              </FormField>
              <Button
                variant="primary"
                loading={importLoading}
                onClick={() => handleDirectoryImport("preview")}
              >
                Preview &amp; Validate
              </Button>
            </div>

            {importPreview && (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div className="rounded-xl bg-muted/50 p-2.5">
                    <div className="text-muted-foreground">Total</div>
                    <div className="text-base font-bold">{importPreview.totalRows}</div>
                  </div>
                  <div className="rounded-xl bg-emerald-500/10 p-2.5">
                    <div className="text-emerald-700 dark:text-emerald-300">Valid</div>
                    <div className="text-base font-bold text-emerald-600">{importPreview.validCount}</div>
                  </div>
                  <div className="rounded-xl bg-amber-500/10 p-2.5">
                    <div className="text-amber-700 dark:text-amber-300">Duplicates</div>
                    <div className="text-base font-bold text-amber-600">{importPreview.duplicateCount}</div>
                  </div>
                  <div className="rounded-xl bg-rose-500/10 p-2.5">
                    <div className="text-rose-700 dark:text-rose-300">Invalid</div>
                    <div className="text-base font-bold text-rose-600">{importPreview.invalidCount}</div>
                  </div>
                </div>

                <div className="max-h-56 overflow-y-auto rounded-xl border border-border divide-y divide-border text-xs">
                  {importPreview.rows.map((r) => (
                    <div key={r.rowNumber} className="p-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold">
                          Row {r.rowNumber}: {r.data.name || "(Unnamed)"} ({r.data.city})
                        </span>
                        <StatusBadge
                          status={!r.valid ? "REJECTED" : r.isDuplicate ? "PENDING" : "ACTIVE"}
                          label={!r.valid ? "Invalid" : r.isDuplicate ? "Duplicate" : "Valid"}
                        />
                      </div>
                      {r.errors.length > 0 && (
                        <div className="text-rose-600 dark:text-rose-400 mt-0.5">
                          {r.errors.join(" • ")}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {importPreview.invalidCount > 0 && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleDirectoryImport("error_workbook")}
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Error Workbook
                    </Button>
                  )}
                  <Button
                    variant="gold"
                    loading={importLoading}
                    disabled={importPreview.validCount === 0}
                    onClick={() => handleDirectoryImport("commit")}
                  >
                    Confirm Import ({importPreview.validCount} valid)
                  </Button>
                </div>
              </div>
            )}

            {importHistory.length > 0 && (
              <div className="border-t border-border pt-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Recent Import History
                </div>
                <div className="divide-y divide-border rounded-xl border border-border text-xs">
                  {importHistory.map((h) => (
                    <div key={h.id} className="px-3 py-2 flex items-center justify-between">
                      <div>
                        <div className="font-semibold">{h.fileName}</div>
                        <div className="text-muted-foreground">
                          {h.uploadedBy} &middot; Imported {h.importedCount}, Skipped{" "}
                          {h.skippedCount}, Failed {h.failedCount}
                        </div>
                      </div>
                      <span className="text-[11px] text-muted-foreground tabular-nums">
                        {new Date(h.createdAt).toLocaleDateString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Drawer>
      )}
    </div>
  );
}
