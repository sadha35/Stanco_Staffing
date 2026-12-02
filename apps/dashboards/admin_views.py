import json
from django.contrib import messages
from django.db.models import Count, Q
from django.shortcuts import redirect, render
from django.views.decorators.http import require_POST

from apps.accounts.models import Manager, Role, Team, TeamMember
from apps.accounts.permissions import role_required
from apps.candidates.models import Candidate
from apps.clients.models import Client
from apps.core.models import AuditLog
from apps.interviews.models import Interview


@role_required(Role.Code.SUPER_ADMIN)
def admin_overall_selections(request):
    category_filter = (request.GET.get("category") or "").strip()
    team_filter = (request.GET.get("team") or "").strip()

    selections_qs = Candidate.objects.select_related(
        "recruiter__user",
        "recruiter__team",
        "recruiter__manager__user",
        "client",
        "job_requirement",
        "vendor",
    ).filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED])

    if category_filter:
        selections_qs = selections_qs.filter(recruiter__team__category=category_filter)
    if team_filter and team_filter.isdigit():
        selections_qs = selections_qs.filter(recruiter__team_id=int(team_filter))

    selections = list(selections_qs.order_by("-sourcing_date", "-id"))

    total_selected = Candidate.objects.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
    total_joined = Candidate.objects.filter(status=Candidate.Status.JOINED).count()
    pending_to_join = max(total_selected - total_joined, 0)
    total_cvs = Candidate.objects.count()
    total_interviews = Interview.objects.exclude(status=Interview.Status.CANCELLED).count()
    total_teams = Team.objects.filter(is_active=True).count()
    total_clients = Client.objects.count()

    # Team-wise rollup
    teams_qs = Team.objects.select_related("manager__user").annotate(
        member_count=Count("members", distinct=True),
    )
    if category_filter:
        teams_qs = teams_qs.filter(category=category_filter)

    team_rows = []
    team_totals = {"members": 0, "cvs": 0, "interviews": 0, "selected": 0, "joined": 0, "pending_join": 0}
    for team in teams_qs:
        member_ids = list(TeamMember.objects.filter(team=team).values_list("id", flat=True))
        cands = Candidate.objects.filter(recruiter_id__in=member_ids)
        ivs = Interview.objects.filter(scheduled_by_id__in=member_ids).exclude(status=Interview.Status.CANCELLED).count()
        sel = cands.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
        joined = cands.filter(status=Candidate.Status.JOINED).count()
        p_join = max(sel - joined, 0)
        cvs = cands.count()
        team_rows.append(
            {
                "id": team.id,
                "name": team.name,
                "category": team.get_category_display(),
                "category_code": team.category,
                "manager_name": team.manager.user.full_name,
                "members": team.member_count,
                "cvs_sourced": cvs,
                "interviews": ivs,
                "selected": sel,
                "joined": joined,
                "pending_join": p_join,
                "is_active": team.is_active,
            }
        )
        team_totals["members"] += team.member_count
        team_totals["cvs"] += cvs
        team_totals["interviews"] += ivs
        team_totals["selected"] += sel
        team_totals["joined"] += joined
        team_totals["pending_join"] += p_join

    chart_data = {
        "team_names": [t["name"] for t in team_rows],
        "selected": [t["selected"] for t in team_rows],
        "joined": [t["joined"] for t in team_rows],
        "cvs": [t["cvs_sourced"] for t in team_rows],
    }

    return render(
        request,
        "dashboards/admin_overview.html",
        {
            "kpis": {
                "total_selected": total_selected,
                "total_joined": total_joined,
                "pending_to_join": pending_to_join,
                "total_cvs": total_cvs,
                "total_interviews": total_interviews,
                "total_teams": total_teams,
                "total_clients": total_clients,
            },
            "selections": selections,
            "team_rows": team_rows,
            "team_totals": team_totals,
            "all_teams": Team.objects.select_related("manager__user").all(),
            "categories": Team.Category.choices,
            "managers": Manager.objects.select_related("user").all(),
            "filters": {"category": category_filter, "team": team_filter},
            "chart_data_json": json.dumps(chart_data),
        },
    )


@role_required(Role.Code.SUPER_ADMIN)
@require_POST
def onboard_team(request):
    name = (request.POST.get("name") or "").strip()
    category = request.POST.get("category") or Team.Category.GENERAL_STAFFING
    manager_id = request.POST.get("manager_id")

    if not name or not manager_id:
        messages.error(request, "Team name and assigned manager are required.")
        return redirect("dashboards:admin_overview")

    if Team.objects.filter(name__iexact=name).exists():
        messages.error(request, f"A team named '{name}' already exists.")
        return redirect("dashboards:admin_overview")

    manager = Manager.objects.filter(pk=manager_id).first()
    if not manager:
        messages.error(request, "Selected manager does not exist.")
        return redirect("dashboards:admin_overview")

    # Force mandatory General Staffing category
    team = Team.objects.create(
        name=name,
        category=Team.Category.GENERAL_STAFFING,
        manager=manager,
        is_active=True,
    )
    AuditLog.objects.create(
        actor=request.user,
        action="ONBOARD_TEAM",
        entity_type="Team",
        entity_id=str(team.id),
        changes_json={"name": team.name, "category": team.category, "manager": manager.user.full_name},
        ip_address=request.META.get("REMOTE_ADDR"),
    )
    messages.success(request, f"Onboarded new team '{team.name}' ({team.get_category_display()}).")
    return redirect("dashboards:admin_overview")
