"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Briefcase, Edit2, Eye, EyeOff, Plus, Trash2, UserCheck, UserCog, Users } from "lucide-react";
import { toast } from "sonner";
import { ROLE_LABELS } from "@/lib/utils";
import {
  Button,
  Card,
  ConfirmDialog,
  Drawer,
  FormField,
  Input,
  KpiCard,
  Select,
  StatusBadge,
} from "./ui/primitives";

interface UserRow {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  role: string;
  isActive: boolean;
}

interface EmployeeRow {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  employeeCode: string;
  managerId: string;
  teamId: string;
}

export function UsersManagementClient({
  currentUserId,
  users,
  managers,
  teams,
  employees,
}: {
  currentUserId: string;
  users: UserRow[];
  managers: Array<{ id: string; name: string; employeeCode: string }>;
  teams: Array<{ id: string; name: string }>;
  employees: EmployeeRow[];
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  const [createForm, setCreateForm] = useState({
    fullName: "",
    email: "",
    password: "",
    phone: "",
    role: "RECRUITER",
    employeeCode: "",
    managerId: managers[0]?.id || "",
    teamId: teams[0]?.id || "",
  });

  const [editForm, setEditForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    role: "RECRUITER",
    isActive: true,
    password: "",
  });

  const [empAssign, setEmpAssign] = useState<Record<string, { managerId: string; teamId: string }>>(
    () =>
      Object.fromEntries(
        employees.map((e) => [e.userId, { managerId: e.managerId, teamId: e.teamId }])
      )
  );

  function openEdit(u: UserRow) {
    setEditUser(u);
    setEditForm({
      fullName: u.fullName,
      email: u.email,
      phone: u.phone,
      role: u.role,
      isActive: u.isActive,
      password: "",
    });
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not create login.");
      } else {
        toast.success(`Created login for ${data.user.fullName}.`);
        setCreateOpen(false);
        setCreateForm({
          fullName: "",
          email: "",
          password: "",
          phone: "",
          role: "RECRUITER",
          employeeCode: "",
          managerId: managers[0]?.id || "",
          teamId: teams[0]?.id || "",
        });
        router.refresh();
      }
    } catch {
      toast.error("Network error creating user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!editUser) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/users/${editUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editForm),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not update user.");
      } else {
        toast.success("Login details updated.");
        setEditUser(null);
        router.refresh();
      }
    } catch {
      toast.error("Network error updating user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/users/${deleteTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not delete login.");
      } else {
        toast.success(
          data.mode === "deactivated"
            ? `${deleteTarget.fullName} has linked records and was safely deactivated.`
            : `Deleted login for ${deleteTarget.fullName}.`
        );
        setDeleteTarget(null);
        router.refresh();
      }
    } catch {
      toast.error("Network error deleting user.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAssignment(userId: string, fullName: string) {
    const val = empAssign[userId];
    if (!val) return;
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ managerId: val.managerId, teamId: val.teamId }),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error || "Failed to update reporting assignment.");
      } else {
        toast.success(`Updated reporting assignment for ${fullName}.`);
        router.refresh();
      }
    } catch {
      toast.error("Network error.");
    }
  }

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <div className="bg-[#102840] px-6 py-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              SUPER ADMIN &middot; USER ACCESS &amp; RBAC
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">Overall Login List &amp; Manager Assignment</h2>
          </div>
          <Button variant="gold" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="w-4 h-4" />
            Add New Login
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard label="Total Logins" value={users.length} icon={<Users className="w-5 h-5" />} tone="navy" />
        <KpiCard
          label="Business Heads"
          value={users.filter((u) => u.role === "BUSINESS_HEAD").length}
          icon={<Briefcase className="w-5 h-5" />}
          tone="emerald"
        />
        <KpiCard label="Managers" value={managers.length} icon={<UserCog className="w-5 h-5" />} tone="sky" />
        <KpiCard label="Recruiters" value={employees.length} icon={<UserCheck className="w-5 h-5" />} tone="gold" />
      </div>

      {/* Users Table */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4 border-b border-border flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold">Overall Login Directory</h3>
            <p className="text-xs text-muted-foreground">Manage roles, activation status, and credentials</p>
          </div>
          <span className="text-xs font-semibold text-muted-foreground">{users.length} Accounts</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#102840] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-[#FFCB05]">Full Name</th>
                <th className="px-3 py-3 text-left font-bold">Email</th>
                <th className="px-3 py-3 text-left font-bold">Phone</th>
                <th className="px-3 py-3 text-left font-bold">Role</th>
                <th className="px-3 py-3 text-left font-bold">Status</th>
                <th className="px-5 py-3 text-right font-bold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {users.slice(0, 10).map((u) => (
                <tr key={u.id} className="hover:bg-[#FFCB05]/10 transition">
                  <td className="px-5 py-3 font-semibold text-foreground">{u.fullName}</td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">{u.email}</td>
                  <td className="px-3 py-3 text-xs tabular-nums text-muted-foreground">{u.phone || "—"}</td>
                  <td className="px-3 py-3">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-muted border border-border">
                      {ROLE_LABELS[u.role] || u.role}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={u.isActive ? "ACTIVE" : "INACTIVE"} />
                  </td>
                  <td className="px-5 py-3 text-right whitespace-nowrap space-x-1.5">
                    <Button variant="secondary" size="sm" onClick={() => openEdit(u)}>
                      <Edit2 className="w-3.5 h-3.5" />
                      Edit
                    </Button>
                    {u.id !== currentUserId && (
                      <Button variant="destructive" size="sm" onClick={() => setDeleteTarget(u)}>
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Reporting Assignment */}
      <Card className="overflow-hidden">
        <div className="px-6 py-4 border-b border-border">
          <h3 className="text-base font-bold">Assign Manager &amp; Team to Employees</h3>
          <p className="text-xs text-muted-foreground">Changes take effect immediately across Client Master, Jobs, and Daily Reports.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#102840] text-white text-[11px] uppercase tracking-wider">
              <tr>
                <th className="px-5 py-3 text-left font-bold text-[#FFCB05]">Employee</th>
                <th className="px-3 py-3 text-left font-bold">Email</th>
                <th className="px-3 py-3 text-left font-bold">Code</th>
                <th className="px-5 py-3 text-left font-bold">Reporting Manager &amp; Team</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {employees.map((e) => (
                <tr key={e.id} className="hover:bg-[#FFCB05]/10 transition">
                  <td className="px-5 py-3 font-semibold">{e.fullName}</td>
                  <td className="px-3 py-3 text-xs text-muted-foreground">{e.email}</td>
                  <td className="px-3 py-3 text-xs tabular-nums text-muted-foreground">{e.employeeCode}</td>
                  <td className="px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Select
                        className="w-44 h-9 text-xs"
                        value={empAssign[e.userId]?.managerId || e.managerId}
                        onChange={(ev) =>
                          setEmpAssign((prev) => ({
                            ...prev,
                            [e.userId]: { ...prev[e.userId], managerId: ev.target.value },
                          }))
                        }
                      >
                        {managers.map((m) => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </Select>
                      <Select
                        className="w-52 h-9 text-xs"
                        value={empAssign[e.userId]?.teamId || e.teamId}
                        onChange={(ev) =>
                          setEmpAssign((prev) => ({
                            ...prev,
                            [e.userId]: { ...prev[e.userId], teamId: ev.target.value },
                          }))
                        }
                      >
                        <option value="">No Team</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </Select>
                      <Button
                        variant="gold"
                        size="sm"
                        onClick={() => handleSaveAssignment(e.userId, e.fullName)}
                      >
                        Save
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Create User Drawer */}
      <Drawer open={createOpen} onClose={() => setCreateOpen(false)} title="Create New User Login">
        <form onSubmit={handleCreate} className="space-y-4">
          <FormField label="Full Name" required>
            <Input
              value={createForm.fullName}
              onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
              placeholder="e.g. Suresh Kumar"
              required
            />
          </FormField>
          <FormField label="Email Address" required>
            <Input
              type="email"
              value={createForm.email}
              onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
              placeholder="suresh@stancosolutions.com"
              required
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Password" required>
              <div className="relative">
                <Input
                  type={showPwd ? "text" : "password"}
                  value={createForm.password}
                  onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                  placeholder="Min 8 chars"
                  minLength={8}
                  required
                  className="pr-9"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </FormField>
            <FormField label="Phone">
              <Input
                value={createForm.phone}
                onChange={(e) => setCreateForm({ ...createForm, phone: e.target.value })}
                placeholder="9840000000"
              />
            </FormField>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Role" required>
              <Select
                value={createForm.role}
                onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
              >
                <option value="RECRUITER">Recruiter</option>
                <option value="MANAGER">Manager</option>
                <option value="BUSINESS_HEAD">Business Head</option>
                <option value="SUPER_ADMIN">Super Admin</option>
              </Select>
            </FormField>
            <FormField label="Employee Code">
              <Input
                value={createForm.employeeCode}
                onChange={(e) => setCreateForm({ ...createForm, employeeCode: e.target.value })}
                placeholder="Auto if blank"
              />
            </FormField>
          </div>
          {createForm.role === "RECRUITER" && (
            <div className="space-y-3">
              <FormField label="Assign Reporting Manager" required>
                <Select
                  value={createForm.managerId}
                  onChange={(e) => setCreateForm({ ...createForm, managerId: e.target.value })}
                >
                  {managers.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.employeeCode})</option>
                  ))}
                </Select>
              </FormField>
              <FormField label="Assign Team">
                <Select
                  value={createForm.teamId}
                  onChange={(e) => setCreateForm({ ...createForm, teamId: e.target.value })}
                >
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </Select>
              </FormField>
            </div>
          )}
          <div className="pt-4 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="gold" loading={saving}>Create Login</Button>
          </div>
        </form>
      </Drawer>

      {/* Edit User Drawer */}
      <Drawer open={Boolean(editUser)} onClose={() => setEditUser(null)} title="Edit User Login">
        <form onSubmit={handleUpdate} className="space-y-4">
          <FormField label="Full Name" required>
            <Input
              value={editForm.fullName}
              onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
              required
            />
          </FormField>
          <FormField label="Email" required>
            <Input
              type="email"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              required
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Phone">
              <Input
                value={editForm.phone}
                onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              />
            </FormField>
            <FormField label="Status">
              <Select
                value={editForm.isActive ? "1" : "0"}
                onChange={(e) => setEditForm({ ...editForm, isActive: e.target.value === "1" })}
              >
                <option value="1">Active</option>
                <option value="0">Inactive</option>
              </Select>
            </FormField>
          </div>
          <FormField label="Role" required>
            <Select
              value={editForm.role}
              onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
            >
              <option value="RECRUITER">Recruiter</option>
              <option value="MANAGER">Manager</option>
              <option value="BUSINESS_HEAD">Business Head</option>
              <option value="SUPER_ADMIN">Super Admin</option>
            </Select>
          </FormField>
          <FormField label="Reset Password (optional)" hint="Leave blank to keep current password">
            <Input
              type="password"
              value={editForm.password}
              onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
              placeholder="Optional new password (min 8 chars)"
            />
          </FormField>
          <div className="pt-4 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditUser(null)}>Cancel</Button>
            <Button type="submit" variant="gold" loading={saving}>Save Changes</Button>
          </div>
        </form>
      </Drawer>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete User Login?"
        description={`Are you sure you want to delete ${deleteTarget?.fullName || ""}? If linked operational history exists, the account will be safely deactivated.`}
        loading={saving}
      />
    </div>
  );
}
