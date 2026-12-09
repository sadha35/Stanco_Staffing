"use client";

import { useEffect, useState } from "react";
import { Loader2, Save, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

interface FeatureDef {
  key: string;
  label: string;
  description: string;
}

interface PermRow {
  featureKey: string;
  canView: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  canApprove: boolean;
  canExport: boolean;
  dataScope: "OWN" | "ASSIGNED" | "TEAM" | "ORG";
}

interface UserItem {
  id: string;
  fullName: string;
  email: string;
  role: string;
}

export function AdminPermissionsClient() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [features, setFeatures] = useState<FeatureDef[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [roleMatrices, setRoleMatrices] = useState<Record<string, Record<string, PermRow>>>({});
  const [users, setUsers] = useState<UserItem[]>([]);
  const [userOverrides, setUserOverrides] = useState<Record<string, Record<string, PermRow>>>({});
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: string; action: string; entityId: string; actorName: string; createdAt: string }>
  >([]);

  const [targetType, setTargetType] = useState<"ROLE" | "USER">("ROLE");
  const [selectedRole, setSelectedRole] = useState("RECRUITER");
  const [selectedUserId, setSelectedUserId] = useState("");
  const [draft, setDraft] = useState<Record<string, PermRow>>({});

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/permissions");
      const data = await res.json();
      if (res.ok) {
        setFeatures(data.features || []);
        setRoles(data.roles || []);
        setRoleMatrices(data.roleMatrices || {});
        setUsers(data.users || []);
        setUserOverrides(data.userOverrides || {});
        setAuditLogs(data.auditLogs || []);
        if (data.users?.[0]?.id && !selectedUserId) {
          setSelectedUserId(data.users[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (targetType === "ROLE") {
      setDraft(structuredClone(roleMatrices[selectedRole] || {}));
    } else {
      const u = users.find((x) => x.id === selectedUserId);
      const base = structuredClone(roleMatrices[u?.role || "RECRUITER"] || {});
      const ov = userOverrides[selectedUserId] || {};
      for (const k of Object.keys(ov)) {
        base[k] = { ...ov[k] };
      }
      setDraft(base);
    }
  }, [targetType, selectedRole, selectedUserId, roleMatrices, userOverrides, users]);

  const toggleFlag = (featureKey: string, flag: keyof PermRow) => {
    setDraft((prev) => ({
      ...prev,
      [featureKey]: {
        ...prev[featureKey],
        [flag]: !prev[featureKey]?.[flag],
      },
    }));
  };

  const setScope = (featureKey: string, scope: PermRow["dataScope"]) => {
    setDraft((prev) => ({
      ...prev,
      [featureKey]: {
        ...prev[featureKey],
        dataScope: scope,
      },
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const permissions = features.map((f) => draft[f.key]).filter(Boolean);
      const res = await fetch("/api/admin/permissions", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetType,
          role: targetType === "ROLE" ? selectedRole : undefined,
          userId: targetType === "USER" ? selectedUserId : undefined,
          permissions,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save permissions.");
      toast.success("Visibility & Access permissions saved and audited.");
      loadData();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
        Loading visibility &amp; access configuration...
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-stanco-navy dark:text-white flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-stanco-gold" />
            User Visibility &amp; Access Configuration
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Configure Role-level and User-level feature permissions and data visibility scopes (OWN / ASSIGNED / TEAM / ORG)
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-stanco-navy text-white hover:bg-stanco-navy/90 disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5 text-stanco-gold" />
          {saving ? "Saving..." : "Save Configuration"}
        </button>
      </div>

      {/* Target Selector */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          {(["ROLE", "USER"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTargetType(t)}
              className={`px-4 py-2 text-xs font-bold ${
                targetType === t
                  ? "bg-stanco-navy text-white"
                  : "bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300"
              }`}
            >
              {t === "ROLE" ? "Role Matrix" : "User Override"}
            </button>
          ))}
        </div>

        {targetType === "ROLE" ? (
          <select
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {r.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.fullName} ({u.role}) — {u.email}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Permissions Matrix Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="bg-stanco-navy text-white">
            <tr>
              <th className="px-4 py-3 text-left font-bold">Module / Feature</th>
              <th className="px-3 py-3 text-center font-bold">View</th>
              <th className="px-3 py-3 text-center font-bold">Create</th>
              <th className="px-3 py-3 text-center font-bold">Edit</th>
              <th className="px-3 py-3 text-center font-bold">Delete</th>
              <th className="px-3 py-3 text-center font-bold">Approve</th>
              <th className="px-3 py-3 text-center font-bold">Export</th>
              <th className="px-4 py-3 text-left font-bold">Data Visibility Scope</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {features.map((f) => {
              const row = draft[f.key];
              if (!row) return null;
              return (
                <tr key={f.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-bold text-slate-800 dark:text-slate-100">{f.label}</div>
                    <div className="text-[11px] text-slate-500">{f.description}</div>
                  </td>
                  {(
                    ["canView", "canCreate", "canEdit", "canDelete", "canApprove", "canExport"] as const
                  ).map((flag) => (
                    <td key={flag} className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={Boolean(row[flag])}
                        onChange={() => toggleFlag(f.key, flag)}
                        className="w-4 h-4 rounded border-slate-300 text-stanco-navy focus:ring-stanco-navy cursor-pointer"
                      />
                    </td>
                  ))}
                  <td className="px-4 py-3">
                    <select
                      value={row.dataScope}
                      onChange={(e) => setScope(f.key, e.target.value as PermRow["dataScope"])}
                      className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="OWN">Own Records Only</option>
                      <option value="ASSIGNED">Assigned Clients / Jobs</option>
                      <option value="TEAM">Team / Reporting Group</option>
                      <option value="ORG">Organization-Wide</option>
                    </select>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Audit History */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Permission Change Audit Log
        </h2>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-400">No permission changes logged yet.</p>
        ) : (
          <div className="space-y-1.5">
            {auditLogs.slice(0, 8).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800"
              >
                <span>
                  <strong>{log.actorName}</strong> updated <code>{log.entityId}</code>
                </span>
                <span className="text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
