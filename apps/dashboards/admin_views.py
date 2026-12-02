from django.contrib import messages
from django.db.models import Count
from django.shortcuts import redirect, render
from django.views.decorators.http import require_POST

from apps.accounts.models import Manager, Role, Team, TeamMember, User
from apps.accounts.permissions import role_required
from apps.candidates.models import Candidate
from apps.clients.models import Client
from apps.core.models import AuditLog
from apps.interviews.models import Interview


@role_required(Role.Code.SUPER_ADMIN)
def admin_overall_selections(request):
    total_selected = Candidate.objects.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
    total_joined = Candidate.objects.filter(status=Candidate.Status.JOINED).count()
    total_cvs = Candidate.objects.count()
    total_interviews = Interview.objects.exclude(status=Interview.Status.CANCELLED).count()
    total_teams = Team.objects.filter(is_active=True).count()
    total_clients = Client.objects.count()

    teams_qs = Team.objects.select_related("manager__user", "lead_user").annotate(
        member_count=Count("members", distinct=True),
    )

    team_rows = []
    team_totals = {"members": 0, "cvs": 0, "interviews": 0, "selected": 0, "joined": 0}
    for team in teams_qs:
        member_ids = list(TeamMember.objects.filter(team=team).values_list("id", flat=True))
        cands = Candidate.objects.filter(recruiter_id__in=member_ids)
        ivs = Interview.objects.filter(scheduled_by_id__in=member_ids).exclude(status=Interview.Status.CANCELLED).count()
        sel = cands.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
        joined = cands.filter(status=Candidate.Status.JOINED).count()
        cvs = cands.count()
        lead_display = team.lead_user.full_name if team.lead_user else team.manager.user.full_name
        team_rows.append(
            {
                "id": team.id,
                "name": team.name,
                "category": team.get_category_display(),
                "manager_name": lead_display,
                "lead_role": team.get_lead_role_display(),
                "members": team.member_count,
                "cvs_sourced": cvs,
                "interviews": ivs,
                "selected": sel,
                "joined": joined,
                "is_active": team.is_active,
            }
        )
        team_totals["members"] += team.member_count
        team_totals["cvs"] += cvs
        team_totals["interviews"] += ivs
        team_totals["selected"] += sel
        team_totals["joined"] += joined

    managers = list(Manager.objects.select_related("user").order_by("user__full_name"))
    employees = list(TeamMember.objects.select_related("user").order_by("user__full_name"))
    business_heads = list(
        User.objects.filter(role__code=Role.Code.SUPER_ADMIN, is_active=True).order_by("full_name")
    )

    return render(
        request,
        "dashboards/admin_overview.html",
        {
            "kpis": {
                "total_selected": total_selected,
                "total_joined": total_joined,
                "total_cvs": total_cvs,
                "total_interviews": total_interviews,
                "total_teams": total_teams,
                "total_clients": total_clients,
            },
            "team_rows": team_rows,
            "team_totals": team_totals,
            "managers": managers,
            "employees": employees,
            "business_heads": business_heads,
            "lead_roles": Team.LeadRole.choices,
        },
    )


@role_required(Role.Code.SUPER_ADMIN)
@require_POST
def onboard_team(request):
    name = (request.POST.get("name") or "").strip()
    assigned_value = (request.POST.get("assigned_lead") or request.POST.get("manager_id") or "").strip()

    if not name or not assigned_value:
        messages.error(request, "Team name and assigned lead are required.")
        return redirect("dashboards:admin_overview")

    if Team.objects.filter(name__iexact=name).exists():
        messages.error(request, f"A team named '{name}' already exists.")
        return redirect("dashboards:admin_overview")

    lead_role = Team.LeadRole.MANAGER
    lead_user = None
    manager = None

    if ":" in assigned_value:
        prefix, obj_id = assigned_value.split(":", 1)
        if prefix == "MANAGER":
            manager = Manager.objects.select_related("user").filter(pk=obj_id).first()
            lead_user = manager.user if manager else None
            lead_role = Team.LeadRole.MANAGER
        elif prefix == "EMPLOYEE":
            emp = TeamMember.objects.select_related("user", "manager").filter(pk=obj_id).first()
            if emp:
                lead_user = emp.user
                manager = emp.manager
                lead_role = Team.LeadRole.EMPLOYEE
        elif prefix == "BUSINESS_HEAD":
            bh = User.objects.filter(pk=obj_id).first()
            if bh:
                lead_user = bh
                manager = Manager.objects.first()
                lead_role = Team.LeadRole.BUSINESS_HEAD
    else:
        manager = Manager.objects.select_related("user").filter(pk=assigned_value).first()
        lead_user = manager.user if manager else None
        lead_role = Team.LeadRole.MANAGER

    if not manager:
        messages.error(request, "Selected assigned manager/lead could not be resolved.")
        return redirect("dashboards:admin_overview")

    team = Team.objects.create(
        name=name,
        category=Team.Category.GENERAL_STAFFING,
        manager=manager,
        lead_user=lead_user,
        lead_role=lead_role,
        is_active=True,
    )
    AuditLog.objects.create(
        actor=request.user,
        action="ONBOARD_TEAM",
        entity_type="Team",
        entity_id=str(team.id),
        changes_json={
            "name": team.name,
            "category": team.category,
            "lead_role": team.lead_role,
            "lead_user": lead_user.full_name if lead_user else manager.user.full_name,
        },
        ip_address=request.META.get("REMOTE_ADDR"),
    )
    messages.success(request, f"Onboarded new team '{team.name}' ({team.get_lead_role_display()}).")
    return redirect("dashboards:admin_overview")
