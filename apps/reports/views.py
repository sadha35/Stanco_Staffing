import json
from django.contrib import messages
from django.db.models import Sum
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST

from apps.accounts.models import Manager, Role
from apps.accounts.permissions import role_required
from apps.core.models import AuditLog, Notification
from apps.reports.models import DailyReport, ReportApproval


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
def daily_reports_dashboard(request):
    manager = getattr(request.user, "manager_profile", None) or Manager.objects.select_related("user").first()
    if manager is None:
        return render(request, "dashboards/manager_empty.html")

    status_filter = (request.GET.get("status") or "").strip()
    base_qs = DailyReport.objects.select_related("recruiter__user").filter(manager=manager)

    pending_reports = list(base_qs.filter(status=DailyReport.Status.PENDING))
    approved_count = base_qs.filter(status=DailyReport.Status.APPROVED).count()
    returned_count = base_qs.filter(status=DailyReport.Status.RETURNED).count()
    pending_count = len(pending_reports)
    total_cvs_reported = base_qs.aggregate(total=Sum("total_sourced"))["total"] or 0

    filtered_qs = base_qs
    if status_filter in {DailyReport.Status.PENDING, DailyReport.Status.APPROVED, DailyReport.Status.RETURNED}:
        filtered_qs = filtered_qs.filter(status=status_filter)

    all_reports = list(filtered_qs)

    chart_payload = {
        "status_labels": ["Pending Verification", "Approved & Locked", "Returned"],
        "status_values": [pending_count, approved_count, returned_count],
        "recruiter_names": [r.recruiter.user.full_name for r in base_qs[:10]],
        "sourced_values": [r.total_sourced for r in base_qs[:10]],
        "target_values": [r.daily_target for r in base_qs[:10]],
        "interviews_values": [r.interviews_scheduled for r in base_qs[:10]],
    }

    context = {
        "manager": manager,
        "pending_reports": pending_reports,
        "all_reports": all_reports,
        "status_filter": status_filter,
        "summary": {
            "pending": pending_count,
            "approved": approved_count,
            "returned": returned_count,
            "total_cvs": total_cvs_reported,
        },
        "chart_payload_json": json.dumps(chart_payload),
    }
    return render(request, "reports/daily_reports.html", context)


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
@require_POST
def verify_report(request, report_id):
    report = get_object_or_404(DailyReport.objects.select_related("recruiter__user", "manager"), pk=report_id)
    if request.user.is_manager and report.manager.user_id != request.user.id:
        messages.error(request, "You can only verify reports from your assigned team.")
        return redirect("reports:daily_reports")

    if report.is_locked:
        messages.warning(request, "This report is already approved and locked.")
        return redirect("reports:daily_reports")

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
        Notification.objects.filter(
            recipient=request.user,
            is_read=False,
            title__icontains=report.recruiter.user.full_name,
        ).update(is_read=True)
        messages.success(request, f"Approved and locked report for {report.recruiter.user.full_name}.")

    elif action == "return":
        if not remarks:
            messages.error(request, "Correction remarks are mandatory when returning a report.")
            return redirect("reports:daily_reports")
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
            link_url="/reports/my-daily/",
        )
        Notification.objects.filter(
            recipient=request.user,
            is_read=False,
            title__icontains=report.recruiter.user.full_name,
        ).update(is_read=True)
        AuditLog.objects.create(
            actor=request.user,
            action="RETURN_DAILY_REPORT",
            entity_type="DailyReport",
            entity_id=str(report.id),
            changes_json={"status": "RETURNED", "remarks": remarks},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.info(request, f"Returned report for {report.recruiter.user.full_name} with remarks.")

    return redirect("reports:daily_reports")


@role_required(Role.Code.RECRUITER)
def recruiter_daily_reports(request):
    from apps.candidates.models import Candidate, SourcingRecord
    from apps.clients.models import Client, JobRequirement
    from apps.interviews.models import Interview
    from apps.vendors.models import Vendor

    recruiter = getattr(request.user, "recruiter_profile", None)
    if recruiter is None:
        messages.warning(request, "Recruiter profile not found.")
        return redirect("clients:master")

    manager = recruiter.manager
    clients = list(Client.objects.filter(manager=manager).order_by("name"))
    vendors = list(Vendor.objects.filter(status=Vendor.Status.ACTIVE).order_by("name"))

    if request.method == "POST":
        action = request.POST.get("form_action")
        if action == "add_entry":
            cand_name = (request.POST.get("candidate_name") or "").strip()
            mobile = (request.POST.get("mobile") or "9000000000").strip()
            client_id = request.POST.get("client_id")
            interview_date_str = request.POST.get("interview_date")
            work_location = (request.POST.get("work_location") or "").strip()
            source_type = request.POST.get("source_type") or Candidate.SourceType.JOB_PORTAL
            vendor_id = request.POST.get("vendor_id") or None

            if not cand_name or not client_id or not interview_date_str:
                messages.error(request, "Candidate Name, Client Name, and Interview Date are required.")
                return redirect("reports:recruiter_daily")

            client_obj = get_object_or_404(Client, pk=client_id, manager=manager)
            job_obj = (
                JobRequirement.objects.filter(client=client_obj).first()
                or JobRequirement.objects.filter(assigned_manager=manager).first()
            )
            if job_obj is None:
                job_obj = JobRequirement.objects.create(
                    client=client_obj,
                    job_code=f"JOB-{client_obj.id:03d}",
                    title=client_obj.designation or "General Staffing Role",
                    location=work_location or client_obj.location,
                    openings=max(client_obj.current_requirement, 1),
                    assigned_manager=manager,
                )

            vendor_obj = None
            if source_type == Candidate.SourceType.VENDOR and vendor_id:
                vendor_obj = Vendor.objects.filter(pk=vendor_id).first()

            cand = Candidate.objects.create(
                full_name=cand_name,
                mobile=mobile,
                job_requirement=job_obj,
                client=client_obj,
                work_location=work_location or client_obj.location,
                source_type=source_type,
                vendor=vendor_obj,
                recruiter=recruiter,
                status=Candidate.Status.INTERVIEW_SCHEDULED,
                sourcing_date=timezone.localdate(),
            )
            SourcingRecord.objects.create(
                candidate=cand,
                recruiter=recruiter,
                vendor=vendor_obj,
                job_requirement=job_obj,
                source_type=source_type,
                sourced_at=timezone.localdate(),
                stage=Candidate.Status.INTERVIEW_SCHEDULED,
            )
            iv_date = timezone.datetime.fromisoformat(interview_date_str).date()
            iv_dt = timezone.make_aware(
                timezone.datetime.combine(iv_date, timezone.datetime.min.time())
            ) + timezone.timedelta(hours=11)
            Interview.objects.create(
                candidate=cand,
                client=client_obj,
                job_requirement=job_obj,
                scheduled_by=recruiter,
                interview_at=iv_dt,
                location=work_location or client_obj.location,
                status=Interview.Status.SCHEDULED,
            )
            messages.success(request, f"Logged daily report entry for {cand.full_name}.")
            return redirect("reports:recruiter_daily")

        elif action == "submit_daily":
            today = timezone.localdate()
            my_cands = Candidate.objects.filter(recruiter=recruiter, sourcing_date=today)
            total_s = my_cands.count()
            vendor_s = my_cands.filter(source_type=Candidate.SourceType.VENDOR).count()
            direct_s = total_s - vendor_s
            iv_s = Interview.objects.filter(scheduled_by=recruiter, created_at__date=today).count()
            sel_s = my_cands.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
            join_s = my_cands.filter(status=Candidate.Status.JOINED).count()

            rep, _ = DailyReport.objects.update_or_create(
                recruiter=recruiter,
                report_date=today,
                defaults={
                    "manager": manager,
                    "total_sourced": total_s,
                    "direct_sourced": direct_s,
                    "vendor_sourced": vendor_s,
                    "interviews_scheduled": iv_s,
                    "selected": sel_s,
                    "joined": join_s,
                    "daily_target": 10,
                    "achievement_pct": round((total_s / 10) * 100, 2),
                    "status": DailyReport.Status.PENDING,
                    "is_locked": False,
                    "verified_at": None,
                    "submitted_at": timezone.now(),
                    "remarks": (request.POST.get("remarks") or "Daily report submitted.").strip(),
                },
            )
            ReportApproval.objects.create(
                daily_report=rep,
                action=ReportApproval.Action.SUBMITTED,
                actor=request.user,
                remarks=rep.remarks,
            )
            Notification.objects.create(
                recipient=manager.user,
                title=f"Daily Report Pending: {request.user.full_name}",
                message=f"{request.user.full_name} submitted today's report ({total_s} CVs sourced, {iv_s} interviews).",
                category=Notification.Category.REPORT,
                link_url="/reports/",
            )
            messages.success(request, f"Submitted today's Daily Report to {manager.user.full_name} for Pending Verification.")
            return redirect("reports:recruiter_daily")

    interviews = list(
        Interview.objects.select_related("candidate", "candidate__vendor", "client")
        .filter(scheduled_by=recruiter)
        .order_by("-interview_at")
    )
    my_reports = list(DailyReport.objects.filter(recruiter=recruiter).order_by("-report_date")[:7])

    source_choices = [
        (Candidate.SourceType.JOB_PORTAL, "Job Portal"),
        (Candidate.SourceType.REFERRAL, "Referral"),
        (Candidate.SourceType.DIRECT, "Direct"),
        (Candidate.SourceType.VENDOR, "Vendor"),
    ]

    return render(
        request,
        "reports/recruiter_daily_reports.html",
        {
            "recruiter": recruiter,
            "clients": clients,
            "vendors": vendors,
            "interviews": interviews,
            "my_reports": my_reports,
            "source_choices": source_choices,
            "today": timezone.localdate(),
        },
    )
