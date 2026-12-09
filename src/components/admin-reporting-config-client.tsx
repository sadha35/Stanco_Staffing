"use client";

import { useEffect, useState } from "react";
import { Clock, Loader2, Save } from "lucide-react";
import { toast } from "sonner";

interface ConfigData {
  cutoffTime: string;
  timeZone: string;
  effectiveFrom: string;
  gracePeriodMinutes: number;
  lateSubmissionPolicy: "ALLOW_WITH_REMARK" | "FLAG_LATE" | "BLOCK";
  reminderLeadMinutes: number;
  isActive: boolean;
}

export function AdminReportingConfigClient() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<ConfigData>({
    cutoffTime: "19:00",
    timeZone: "Asia/Kolkata",
    effectiveFrom: "2026-01-01",
    gracePeriodMinutes: 15,
    lateSubmissionPolicy: "ALLOW_WITH_REMARK",
    reminderLeadMinutes: 30,
    isActive: true,
  });
  const [auditLogs, setAuditLogs] = useState<
    Array<{ id: string; actorName: string; changesJson: string; createdAt: string }>
  >([]);

  const loadConfig = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/reporting-config");
      const data = await res.json();
      if (res.ok && data.config) {
        setForm({
          cutoffTime: data.config.cutoffTime || "19:00",
          timeZone: data.config.timeZone || "Asia/Kolkata",
          effectiveFrom: data.config.effectiveFrom || "2026-01-01",
          gracePeriodMinutes: data.config.gracePeriodMinutes ?? 15,
          lateSubmissionPolicy: data.config.lateSubmissionPolicy || "ALLOW_WITH_REMARK",
          reminderLeadMinutes: data.config.reminderLeadMinutes ?? 30,
          isActive: data.config.isActive ?? true,
        });
        setAuditLogs(data.auditLogs || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/reporting-config", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          gracePeriodMinutes: Number(form.gracePeriodMinutes) || 0,
          reminderLeadMinutes: Number(form.reminderLeadMinutes) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save reporting configuration.");
      toast.success("Daily Report cut-off configuration updated and audited.");
      loadConfig();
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
        Loading reporting configuration...
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-2xl font-extrabold text-stanco-navy dark:text-white flex items-center gap-2.5">
          <Clock className="w-6 h-6 text-stanco-gold" />
          Daily Report Cut-Off Configuration
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          Configure organization-wide Daily Report submission cut-off time, timezone, grace period, and late-submission policy
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Daily Report Cut-Off Time (24-Hour HH:mm)
            </label>
            <input
              type="time"
              value={form.cutoffTime}
              onChange={(e) => setForm({ ...form, cutoffTime: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Organization Time Zone
            </label>
            <select
              value={form.timeZone}
              onChange={(e) => setForm({ ...form, timeZone: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="Asia/Kolkata">Asia/Kolkata (IST, UTC+05:30)</option>
              <option value="UTC">UTC</option>
              <option value="Asia/Dubai">Asia/Dubai (GST, UTC+04:00)</option>
              <option value="Asia/Singapore">Asia/Singapore (SGT, UTC+08:00)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Effective From Date
            </label>
            <input
              type="date"
              value={form.effectiveFrom}
              onChange={(e) => setForm({ ...form, effectiveFrom: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Grace Period (Minutes)
            </label>
            <input
              type="number"
              min={0}
              max={240}
              value={form.gracePeriodMinutes}
              onChange={(e) =>
                setForm({ ...form, gracePeriodMinutes: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Late Submission Policy
            </label>
            <select
              value={form.lateSubmissionPolicy}
              onChange={(e) =>
                setForm({
                  ...form,
                  lateSubmissionPolicy: e.target.value as ConfigData["lateSubmissionPolicy"],
                })
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            >
              <option value="ALLOW_WITH_REMARK">Allow Late with Mandatory Remark</option>
              <option value="FLAG_LATE">Allow &amp; Flag as Late</option>
              <option value="BLOCK">Block Late Submissions</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Reminder Lead Time (Minutes Before Cut-Off)
            </label>
            <input
              type="number"
              min={0}
              max={240}
              value={form.reminderLeadMinutes}
              onChange={(e) =>
                setForm({ ...form, reminderLeadMinutes: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            className="w-4 h-4 rounded border-slate-300 text-stanco-navy"
          />
          Enforce Daily Report Cut-Off Policy
        </label>

        <div className="pt-2 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-stanco-navy text-white hover:bg-stanco-navy/90 disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-stanco-gold" />
            {saving ? "Saving..." : "Save Cut-Off Policy"}
          </button>
        </div>
      </form>

      {/* Audit History */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Configuration Audit History
        </h2>
        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-400">No configuration updates recorded yet.</p>
        ) : (
          <div className="space-y-1.5">
            {auditLogs.slice(0, 10).map((log) => (
              <div
                key={log.id}
                className="flex items-center justify-between text-xs px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800"
              >
                <span>
                  <strong>{log.actorName}</strong> updated reporting cut-off settings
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
