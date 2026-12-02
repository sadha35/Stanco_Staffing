import json
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from django.db.models import Sum
from apps.accounts.models import Manager, Role, TeamMember
from apps.accounts.permissions import role_required
from apps.clients.models import Client, RecruitmentTarget
from apps.core.models import AuditLog, Notification
from apps.dashboards.services import get_manager_dashboard_data, parse_week_range
from apps.reports.models import DailyReport, ReportApproval


def landing_page(request):
    agg = Client.objects.aggregate(
        total_active_headcount=Sum("active_count"),
        total_open_requirements=Sum("current_requirement"),
    )
    active_clients = Client.objects.exclude(status=Client.Status.CLOSED).count()
    preview_clients = list(Client.objects.order_by("-current_requirement", "name")[:4])
    return render(
        request,
        "landing.html",
        {
            "live_kpis": {
                "total_active_headcount": agg["total_active_headcount"] or 0,
                "total_open_requirements": agg["total_open_requirements"] or 0,
                "active_clients": active_clients,
            },
            "preview_clients": preview_clients,
        },
    )


@login_required
def home_redirect(request):
    user = request.user
    if user.is_super_admin:
        return redirect("dashboards:admin_overview")
    if user.is_business_head:
        return redirect("dashboards:business_head")
    if user.is_manager:
        return redirect("reports:daily_reports")
    return redirect("reports:recruiter_daily")


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
def manager_dashboard(request):
    manager = getattr(request.user, "manager_profile", None)
    if manager is None:
        manager = Manager.objects.select_related("user").first()
    if manager is None:
        messages.warning(request, "No Manager profile exists yet. Run seed_stanco to initialize data.")
        return render(request, "dashboards/manager_empty.html")

    preset = request.GET.get("preset")
    week_start, week_end, active_preset = parse_week_range(
        request.GET.get("week_start"),
        request.GET.get("week_end"),
        preset=preset,
    )

    member_id_raw = request.GET.get("member_id")
    member_id = int(member_id_raw) if (member_id_raw and member_id_raw.isdigit()) else None

    data = get_manager_dashboard_data(manager, week_start, week_end, member_id=member_id)

    context = {
        "manager": manager,
        "week_start": week_start,
        "week_end": week_end,
        "active_preset": active_preset,
        "selected_member_id": member_id,
        "chart_data_json": json.dumps(data["chart_data"]),
        **data,
    }
    return render(request, "dashboards/manager.html", context)


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
@require_POST
def verify_daily_report(request, report_id):
    report = get_object_or_404(DailyReport.objects.select_related("recruiter__user", "manager"), pk=report_id)
    if request.user.is_manager and report.manager.user_id != request.user.id:
        messages.error(request, "You can only verify reports from your assigned team.")
        return redirect("dashboards:manager")

    if report.is_locked:
        messages.warning(request, "This report is already approved and locked.")
        return redirect("dashboards:manager")

    action = request.POST.get("action")
    remarks = (request.POST.get("manager_remarks") or "").strip()

    if action == "approve":
        report.status = DailyReport.Status.APPROVED
        report.is_locked = True
        report.verified_at = timezone.now()
        report.manager_remarks = remarks or "Verified and approved."
        report.save()

        ReportApproval.objects.create(
            daily_report=report,
            action=ReportApproval.Action.APPROVED,
            actor=request.user,
            remarks=report.manager_remarks,
        )
        Notification.objects.create(
            recipient=report.recruiter.user,
            title="Daily Report Approved",
            message=f"Your daily report for {report.report_date} was approved by {request.user.full_name}.",
            category=Notification.Category.VERIFICATION,
        )
        AuditLog.objects.create(
            actor=request.user,
            action="APPROVE_DAILY_REPORT",
            entity_type="DailyReport",
            entity_id=str(report.id),
            changes_json={"status": "APPROVED", "remarks": report.manager_remarks},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.success(request, f"Approved and locked report for {report.recruiter.user.full_name}.")

    elif action == "return":
        if not remarks:
            messages.error(request, "Correction remarks are mandatory when returning a report.")
            return redirect("dashboards:manager")
        report.status = DailyReport.Status.RETURNED
        report.is_locked = False
        report.verified_at = timezone.now()
        report.manager_remarks = remarks
        report.save()

        ReportApproval.objects.create(
            daily_report=report,
            action=ReportApproval.Action.RETURNED,
            actor=request.user,
            remarks=remarks,
        )
        Notification.objects.create(
            recipient=report.recruiter.user,
            title="Daily Report Returned for Correction",
            message=f"Remarks from {request.user.full_name}: {remarks}",
            category=Notification.Category.VERIFICATION,
        )
        AuditLog.objects.create(
            actor=request.user,
            action="RETURN_DAILY_REPORT",
            entity_type="DailyReport",
            entity_id=str(report.id),
            changes_json={"status": "RETURNED", "remarks": remarks},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.info(request, f"Returned report for {report.recruiter.user.full_name} with remarks.")

    return redirect("dashboards:manager")


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
@require_POST
def assign_member_target(request):
    manager = getattr(request.user, "manager_profile", None) or Manager.objects.first()
    member_id = request.POST.get("team_member_id")
    period_type = request.POST.get("period_type", RecruitmentTarget.PeriodType.WEEKLY)
    target_date_str = request.POST.get("target_date")
    sourcing_target = int(request.POST.get("sourcing_target") or 0)
    interview_target = int(request.POST.get("interview_target") or 0)
    selection_target = int(request.POST.get("selection_target") or 0)

    member = get_object_or_404(TeamMember, pk=member_id, manager=manager)
    target_date = timezone.localdate()
    if target_date_str:
        try:
            target_date = timezone.datetime.fromisoformat(target_date_str).date()
        except ValueError:
            pass

    target, _ = RecruitmentTarget.objects.update_or_create(
        team_member=member,
        period_type=period_type,
        target_date=target_date,
        defaults={
            "manager": manager,
            "sourcing_target": max(sourcing_target, 0),
            "interview_target": max(interview_target, 0),
            "selection_target": max(selection_target, 0),
        },
    )
    AuditLog.objects.create(
        actor=request.user,
        action="ASSIGN_TARGET",
        entity_type="RecruitmentTarget",
        entity_id=str(target.id),
        changes_json={
            "team_member": member.user.full_name,
            "period_type": period_type,
            "sourcing_target": target.sourcing_target,
        },
        ip_address=request.META.get("REMOTE_ADDR"),
    )
    messages.success(
        request,
        f"Updated {period_type.title()} target for {member.user.full_name} ({target.sourcing_target} CVs).",
    )
    return redirect("dashboards:manager")


@login_required
def recruiter_placeholder(request):
    return render(request, "dashboards/recruiter_placeholder.html")
