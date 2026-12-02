from datetime import date, timedelta
from django.db.models import Count, Q, Sum
from django.utils import timezone

from apps.accounts.models import Manager, TeamMember
from apps.candidates.models import Candidate
from apps.clients.models import JobRequirement, RecruitmentTarget
from apps.interviews.models import Interview
from apps.reports.models import DailyReport


def parse_week_range(start_str: str | None, end_str: str | None, preset: str | None = None):
    today = timezone.localdate()
    default_start = today - timedelta(days=today.weekday())
    default_end = default_start + timedelta(days=6)

    if preset == "last_week":
        s = default_start - timedelta(days=7)
        return s, s + timedelta(days=6), "last_week"
    if preset == "this_month":
        s = today.replace(day=1)
        next_month = (s.replace(day=28) + timedelta(days=4)).replace(day=1)
        return s, next_month - timedelta(days=1), "this_month"
    if preset == "all_time":
        return date(2020, 1, 1), today + timedelta(days=365), "all_time"

    try:
        week_start = date.fromisoformat(start_str) if start_str else default_start
    except ValueError:
        week_start = default_start

    try:
        week_end = date.fromisoformat(end_str) if end_str else default_end
    except ValueError:
        week_end = default_end

    if week_end < week_start:
        week_start, week_end = week_end, week_start

    active_preset = "this_week" if (week_start == default_start and week_end == default_end) else "custom"
    return week_start, week_end, active_preset


def get_manager_dashboard_data(manager: Manager, week_start: date, week_end: date, member_id: int | None = None):
    team_members_qs = TeamMember.objects.select_related("user", "team").filter(manager=manager).order_by("id")
    all_members = list(team_members_qs)
    member_ids = [m.id for m in all_members]

    filtered_member_ids = [member_id] if (member_id and member_id in member_ids) else member_ids

    # Active job requirements assigned to this manager
    jobs_qs = JobRequirement.objects.filter(assigned_manager=manager).exclude(status=JobRequirement.Status.CLOSED)
    total_requirement = jobs_qs.aggregate(total=Sum("openings"))["total"] or 0

    # Candidates & Interviews in selected week range
    cands_qs = Candidate.objects.filter(
        recruiter_id__in=filtered_member_ids,
        sourcing_date__range=(week_start, week_end),
    )
    interviews_qs = Interview.objects.filter(
        scheduled_by_id__in=filtered_member_ids,
        interview_at__date__range=(week_start, week_end),
    ).exclude(status=Interview.Status.CANCELLED)

    cvs_sourced = cands_qs.count()
    interviews_count = interviews_qs.count()
    selected_count = cands_qs.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
    joined_count = cands_qs.filter(status=Candidate.Status.JOINED).count()
    pending_to_join = max(selected_count - joined_count, 0)
    balance_requirement = max(total_requirement - joined_count, 0)
    vendor_sourcing = cands_qs.filter(source_type=Candidate.SourceType.VENDOR).count()

    weekly_kpis = [
        {"label": "Total Requirement", "value": total_requirement, "accent": "slate"},
        {"label": "CVs Sourced", "value": cvs_sourced, "accent": "blue"},
        {"label": "Interviews", "value": interviews_count, "accent": "indigo"},
        {"label": "Selected", "value": selected_count, "accent": "violet"},
        {"label": "Joined", "value": joined_count, "accent": "emerald"},
        {"label": "Pending to Join", "value": pending_to_join, "accent": "amber"},
        {"label": "Balance Requirement", "value": balance_requirement, "accent": "rose"},
    ]

    # Per-team-member breakdown (always show all assigned members for comparison)
    cand_by_member = {
        row["recruiter_id"]: row
        for row in Candidate.objects.filter(
            recruiter_id__in=member_ids,
            sourcing_date__range=(week_start, week_end),
        )
        .values("recruiter_id")
        .annotate(
            cvs_sourced=Count("id"),
            selected=Count("id", filter=Q(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED])),
            joined=Count("id", filter=Q(status=Candidate.Status.JOINED)),
            vendor_sourced=Count("id", filter=Q(source_type=Candidate.SourceType.VENDOR)),
        )
    }

    iv_by_member = {
        row["scheduled_by_id"]: row["cnt"]
        for row in Interview.objects.filter(
            scheduled_by_id__in=member_ids,
            interview_at__date__range=(week_start, week_end),
        )
        .exclude(status=Interview.Status.CANCELLED)
        .values("scheduled_by_id")
        .annotate(cnt=Count("id"))
    }

    targets_by_member = {}
    for t in RecruitmentTarget.objects.filter(
        team_member_id__in=member_ids,
        period_type=RecruitmentTarget.PeriodType.WEEKLY,
        target_date__range=(week_start, week_end),
    ):
        targets_by_member[t.team_member_id] = t.sourcing_target

    # Fallback to latest daily/weekly target if none matches exact week_start
    for m in all_members:
        if m.id not in targets_by_member:
            latest = RecruitmentTarget.objects.filter(team_member=m).order_by("-target_date").first()
            targets_by_member[m.id] = latest.sourcing_target if latest else 10

    member_rows = []
    totals = {"joined": 0, "selected": 0, "cvs_sourced": 0, "interviews": 0, "target": 0}
    for m in all_members:
        c = cand_by_member.get(m.id, {})
        m_cvs = c.get("cvs_sourced", 0)
        m_sel = c.get("selected", 0)
        m_join = c.get("joined", 0)
        m_iv = iv_by_member.get(m.id, 0)
        m_target = targets_by_member.get(m.id, 10)
        ach_pct = round((m_cvs / m_target) * 100, 1) if m_target > 0 else 0

        member_rows.append(
            {
                "id": m.id,
                "name": m.user.full_name,
                "employee_code": m.employee_code,
                "is_active": m.is_active and m.user.is_active,
                "joined": m_join,
                "selected": m_sel,
                "cvs_sourced": m_cvs,
                "interviews": m_iv,
                "vendor_sourced": c.get("vendor_sourced", 0),
                "target": m_target,
                "achievement_pct": ach_pct,
                "is_selected_filter": member_id == m.id,
            }
        )
        totals["joined"] += m_join
        totals["selected"] += m_sel
        totals["cvs_sourced"] += m_cvs
        totals["interviews"] += m_iv
        totals["target"] += m_target

    # Sourcing channel breakdown for Chart.js
    source_label_map = dict(Candidate.SourceType.choices)
    source_rows = list(
        cands_qs.values("source_type").annotate(cnt=Count("id")).order_by("-cnt")
    )
    source_chart = {
        "labels": [source_label_map.get(r["source_type"], r["source_type"]) for r in source_rows],
        "values": [r["cnt"] for r in source_rows],
    }

    # Daily Reports for Manager Verification
    reports_qs = DailyReport.objects.select_related("recruiter__user").filter(manager=manager)
    pending_reports = list(reports_qs.filter(status=DailyReport.Status.PENDING))
    approved_reports_count = reports_qs.filter(status=DailyReport.Status.APPROVED).count()
    returned_reports_count = reports_qs.filter(status=DailyReport.Status.RETURNED).count()

    # Recent candidates in scope (for drill-down)
    recent_candidates = list(
        cands_qs.select_related("recruiter__user", "client", "job_requirement", "vendor")[:12]
    )

    return {
        "weekly_kpis": weekly_kpis,
        "kpi_dict": {
            "total_requirement": total_requirement,
            "cvs_sourced": cvs_sourced,
            "interviews": interviews_count,
            "selected": selected_count,
            "joined": joined_count,
            "pending_to_join": pending_to_join,
            "balance_requirement": balance_requirement,
        },
        "member_rows": member_rows,
        "member_totals": totals,
        "all_members": all_members,
        "summary_cards": {
            "total_team_members": len(all_members),
            "active_recruiters": sum(1 for m in all_members if m.is_active and m.user.is_active),
            "vendor_sourcing": vendor_sourcing,
            "pending_approvals": len(pending_reports),
            "approved_reports": approved_reports_count,
            "returned_reports": returned_reports_count,
        },
        "pending_reports": pending_reports,
        "recent_candidates": recent_candidates,
        "jobs": list(jobs_qs.select_related("client")),
        "chart_data": {
            "member_names": [r["name"] for r in member_rows],
            "cvs_sourced": [r["cvs_sourced"] for r in member_rows],
            "interviews": [r["interviews"] for r in member_rows],
            "selected": [r["selected"] for r in member_rows],
            "joined": [r["joined"] for r in member_rows],
            "source_labels": source_chart["labels"],
            "source_values": source_chart["values"],
        },
    }
