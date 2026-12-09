"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, Plus, UserCog } from "lucide-react";
import { toast } from "sonner";
import { Button, Card, Drawer, FormField, Input, Select } from "./ui/primitives";
import type { LifecycleStageMetric } from "@/lib/lifecycle";

interface TeamRow {
  id: string;
  name: string;
  category: string;
  leadName: string;
  leadRole: string;
  members: number;
  cvsSourced: number;
  interviews: number;
  selected: number;
  joined: number;
  isActive: boolean;
}

export function AdminDashboardClient({
  kpis: _kpis,
  lifecycleStages: _lifecycleStages,
  teamRows: _teamRows,
  managers,
  auditLogs,
}: {
  kpis: {
    totalJoined: number;
    totalInterviews: number;
    totalCvs: number;
    totalSelected: number;
    totalTeams: number;
    totalClients: number;
  };
  lifecycleStages: LifecycleStageMetric[];
  teamRows: TeamRow[];
  managers: Array<{ id: string; name: string }>;
  auditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    actorName: string;
    createdAt: string;
  }>;
}) {
  void _kpis;
  void _lifecycleStages;
  void _teamRows;

  const router = useRouter();
  const [teamDrawer, setTeamDrawer] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamCategory, setTeamCategory] = useState("GENERAL_STAFFING");
  const [managerId, setManagerId] = useState(managers[0]?.id || "");
  const [saving, setSaving] = useState(false);

  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: teamName, category: teamCategory, managerId }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Unable to create team.");
      } else {
        toast.success(`Onboarded team '${data.team.name}'.`);
        setTeamName("");
        setTeamDrawer(false);
        router.refresh();
      }
    } catch {
      toast.error("Network error while creating team.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact Governance Header */}
      <Card className="overflow-hidden">
        <div className="bg-[#102840] px-5 py-3.5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#FFCB05]">
              SUPER ADMIN CONSOLE &middot; GOVERNANCE
            </div>
            <h2 className="text-xl font-extrabold mt-0.5">
              User Governance, Teams &amp; Audit Trail
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/admin/users">
              <Button
                variant="secondary"
                size="sm"
                className="bg-white/10 text-white border-white/20 hover:bg-white/20"
              >
                <UserCog className="w-4 h-4 text-[#FFCB05]" />
                Manage Users &amp; Managers
              </Button>
            </Link>
            <Button variant="gold" size="sm" onClick={() => setTeamDrawer(true)}>
              <Plus className="w-4 h-4" />
              Onboard New Team
            </Button>
          </div>
        </div>
      </Card>

      {/* Recent Audit Trail */}
      <Card className="overflow-hidden">
        <div className="px-5 py-4 border-b border-border flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#FFCB05]" />
          <h3 className="text-sm font-bold text-foreground">Recent Audit Trail</h3>
        </div>
        <div className="divide-y divide-border max-h-[520px] overflow-y-auto">
          {auditLogs.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No audit events logged yet.
            </div>
          ) : (
            auditLogs.map((log) => (
              <div key={log.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-foreground break-words">
                    {log.action.replace(/_/g, " ")}
                  </div>
                  <div className="text-muted-foreground">
                    {log.actorName} &middot; {log.entityType}
                  </div>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums shrink-0">
                  {new Date(log.createdAt).toLocaleTimeString("en-IN", {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </span>
              </div>
            ))
          )}
        </div>
      </Card>

      {/* Onboard Team Drawer */}
      <Drawer
        open={teamDrawer}
        onClose={() => setTeamDrawer(false)}
        title="Onboard New Team"
        subtitle="Create a General Staffing team squad"
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <FormField label="Team Name" required>
            <Input
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              placeholder="e.g. Chennai General Staffing Squad"
              required
            />
          </FormField>
          <FormField label="Team Category" required>
            <Select
              value={teamCategory}
              onChange={(e) => setTeamCategory(e.target.value)}
              required
            >
              <option value="GENERAL_STAFFING">General Staffing</option>
              <option value="IT_STAFFING">IT Staffing</option>
              <option value="TECHNICAL_ENGINEERING">Technical &amp; Engineering</option>
              <option value="VOLUME_NAPS">Volume / NAPS Staffing</option>
            </Select>
          </FormField>
          <FormField label="Assigned Manager" required>
            <Select value={managerId} onChange={(e) => setManagerId(e.target.value)} required>
              {managers.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </Select>
          </FormField>
          <div className="pt-4 border-t border-border flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setTeamDrawer(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gold" loading={saving}>
              Create Team
            </Button>
          </div>
        </form>
      </Drawer>
    </div>
  );
}
