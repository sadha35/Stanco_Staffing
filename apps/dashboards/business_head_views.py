import json
from datetime import date, timedelta
from django.db.models import Count, Q, Sum
from django.shortcuts import render
from django.utils import timezone

from apps.accounts.models import Role, TeamMember
from apps.accounts.permissions import role_required
from apps.candidates.models import Candidate
from apps.clients.models import JobRequirement, RecruitmentTarget
from apps.interviews.models import Interview
from apps.reports.models import DailyReport


def _parse_period(start_str: str | None, end_str: str | None, preset: str | None):
    today = timezone.localdate()
    week_start = today - timedelta(days=today.weekday())
    week_end = week_start + timedelta(days=6)

    if preset == "daily":
        return today, today, "daily"
    if preset == "weekly":
        return week_start, week_end, "weekly"
    if preset == "monthly":
        month_start = today.replace(day=1)
        next_month = (month_start.replace(day=28) + timedelta(days=4)).replace(day=1)
        return month_start, next_month - timedelta(days=1), "monthly"
    if preset == "all_time":
        return date(2020, 1, 1), today + timedelta(days=365), "all_time"

    try:
        s = date.fromisoformat(start_str) if start_str else week_start
    except ValueError:
        s = week_start
    try:
        e = date.fromisoformat(end_str) if end_str else week_end
    except ValueError:
        e = week_end

    if e < s:
        s, e = e, s

    active = "weekly" if (s == week_start and e == week_end) else "custom"
    return s, e, active


@role_required(Role.Code.BUSINESS_HEAD, Role.Code.SUPER_ADMIN)
def business_head_dashboard(request):
    preset = request.GET.get("preset")
    start_date, end_date, active_preset = _parse_period(
        request.GET.get("start_date"),
        request.GET.get("end_date"),
        preset,
    )
    view_mode = request.GET.get("view", "overall")
    if view_mode not in {"overall", "employee"}:
        view_mode = "overall"

    member_id_raw = request.GET.get("member_id")
    selected_member_id = int(member_id_raw) if (member_id_raw and member_id_raw.isdigit()) else None

    all_members = list(TeamMember.objects.select_related("user", "manager__user", "team").order_by("user__full_name"))
    all_member_ids = [m.id for m in all_members]
    scoped_ids = [selected_member_id] if (selected_member_id and selected_member_id in all_member_ids) else all_member_ids

    total_requirement = (
        JobRequirement.objects.exclude(status=JobRequirement.Status.CLOSED).aggregate(total=Sum("openings"))["total"]
        or 0
    )

    cands_qs = Candidate.objects.filter(recruiter_id__in=scoped_ids, sourcing_date__range=(start_date, end_date))
    ivs_qs = Interview.objects.filter(
        scheduled_by_id__in=scoped_ids,
        interview_at__date__range=(start_date, end_date),
    ).exclude(status=Interview.Status.CANCELLED)

    cvs_sourced = cands_qs.count()
    interviews_scheduled = ivs_qs.count()
    selected_count = cands_qs.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
    joined_count = cands_qs.filter(status=Candidate.Status.JOINED).count()
    pending_to_join = max(selected_count - joined_count, 0)
    balance_requirement = max(total_requirement - joined_count, 0)
    vendor_sourcing = cands_qs.filter(source_type=Candidate.SourceType.VENDOR).count()

    period_kpis = [
        {"label": "Total Requirement", "value": total_requirement, "accent": "slate"},
        {"label": "Total CV Count", "value": cvs_sourced, "accent": "blue"},
        {"label": "Interview Scheduled", "value": interviews_scheduled, "accent": "indigo"},
        {"label": "Selected", "value": selected_count, "accent": "violet"},
        {"label": "Joining Count", "value": joined_count, "accent": "emerald"},
        {"label": "Pending to Join", "value": pending_to_join, "accent": "amber"},
        {"label": "Balance Requirement", "value": balance_requirement, "accent": "rose"},
    ]

    # Per-employee performance across ALL recruiters
    cand_by_member = {
        r["recruiter_id"]: r
        for r in Candidate.objects.filter(
            recruiter_id__in=all_member_ids,
            sourcing_date__range=(start_date, end_date),
        )
        .values("recruiter_id")
        .annotate(
            cvs_sourced=Count("id"),
            selected=Count("id", filter=Q(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED])),
            joined=Count("id", filter=Q(status=Candidate.Status.JOINED)),
        )
    }
    iv_by_member = {
        r["scheduled_by_id"]: r["cnt"]
        for r in Interview.objects.filter(
            scheduled_by_id__in=all_member_ids,
            interview_at__date__range=(start_date, end_date),
        )
        .exclude(status=Interview.Status.CANCELLED)
        .values("scheduled_by_id")
        .annotate(cnt=Count("id"))
    }

    member_rows = []
    totals = {"joined": 0, "selected": 0, "cvs_sourced": 0, "interviews": 0, "target": 0}
    for m in all_members:
        c = cand_by_member.get(m.id, {})
        m_cvs = c.get("cvs_sourced", 0)
        m_sel = c.get("selected", 0)
        m_join = c.get("joined", 0)
        m_iv = iv_by_member.get(m.id, 0)
        latest_t = RecruitmentTarget.objects.filter(team_member=m).order_by("-target_date").first()
        m_target = latest_t.sourcing_target if latest_t else 10
        ach_pct = round((m_cvs / m_target) * 100, 1) if m_target else 0

        member_rows.append(
            {
                "id": m.id,
                "name": m.user.full_name,
                "manager_name": m.manager.user.full_name,
                "joined": m_join,
                "selected": m_sel,
                "cvs_sourced": m_cvs,
                "interviews": m_iv,
                "target": m_target,
                "achievement_pct": ach_pct,
                "is_selected_filter": selected_member_id == m.id,
            }
        )
        totals["joined"] += m_join
        totals["selected"] += m_sel
        totals["cvs_sourced"] += m_cvs
        totals["interviews"] += m_iv
        totals["target"] += m_target

    recent_candidates = list(
        cands_qs.select_related("recruiter__user", "job_requirement", "client")[:8]
    )

    chart_data = {
        "member_names": [r["name"] for r in member_rows],
        "cvs_sourced": [r["cvs_sourced"] for r in member_rows],
        "interviews": [r["interviews"] for r in member_rows],
        "selected": [r["selected"] for r in member_rows],
        "joined": [r["joined"] for r in member_rows],
    }

    context = {
        "start_date": start_date,
        "end_date": end_date,
        "active_preset": active_preset,
        "view_mode": view_mode,
        "selected_member_id": selected_member_id,
        "period_kpis": period_kpis,
        "member_rows": member_rows,
        "member_totals": totals,
        "recent_candidates": recent_candidates,
        "summary_cards": {
            "joining_count": joined_count,
            "interview_scheduled": interviews_scheduled,
            "total_cv_count": cvs_sourced,
            "total_team_members": len(all_members),
            "active_recruiters": sum(1 for m in all_members if m.is_active and m.user.is_active),
            "vendor_sourcing": vendor_sourcing,
            "pending_approvals": DailyReport.objects.filter(status=DailyReport.Status.PENDING).count(),
            "approved_reports": DailyReport.objects.filter(status=DailyReport.Status.APPROVED).count(),
            "returned_reports": DailyReport.objects.filter(status=DailyReport.Status.RETURNED).count(),
        },
        "chart_data_json": json.dumps(chart_data),
    }
    return render(request, "dashboards/business_head.html", context)
