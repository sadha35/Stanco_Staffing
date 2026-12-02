import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import TeamMember
from apps.clients.models import RecruitmentTarget
from apps.core.models import AuditLog, Notification
from apps.reports.models import DailyReport, ReportApproval


@pytest.mark.django_db
def test_manager_login_and_weekly_hiring_review_dashboard(client):
    call_command("seed_stanco")

    # Unauthenticated redirect to login
    resp = client.get(reverse("dashboards:manager"))
    assert resp.status_code == 302
    assert "/accounts/login/" in resp.url

    # Login as Manager via real login view (verifies Axes + email auth)
    login_resp = client.post(
        reverse("accounts:login"),
        {"username": "manager@stancosolutions.com", "password": "Stanco@123"},
    )
    assert login_resp.status_code == 302

    resp = client.get(reverse("dashboards:manager"))
    assert resp.status_code == 200
    html = resp.content.decode()

    # Header and all 6 Stanco team members rendered from DB
    assert "WEEKLY HIRING REVIEW" in html
    assert "STANCO SOLUTIONS" in html
    for member_name in ["Prakash", "Balaji", "Ram", "Shankar", "Dhakshnamoorthy", "Sivanathan"]:
        assert member_name in html

    # Verify KPI math matches seeded DB
    kpis = resp.context["kpi_dict"]
    assert kpis["total_requirement"] == 25
    assert kpis["cvs_sourced"] == 64
    assert kpis["interviews"] == 41
    assert kpis["selected"] == 16
    assert kpis["joined"] == 11
    assert kpis["pending_to_join"] == 5
    assert kpis["balance_requirement"] == 14


@pytest.mark.django_db
def test_manager_verify_report_approve_and_return(client):
    call_command("seed_stanco")
    client.post(
        reverse("accounts:login"),
        {"username": "manager@stancosolutions.com", "password": "Stanco@123"},
    )

    pending = DailyReport.objects.filter(status=DailyReport.Status.PENDING).first()
    assert pending is not None

    # Returning without remarks should fail validation and leave status pending
    resp = client.post(
        reverse("dashboards:verify_report", args=[pending.id]),
        {"action": "return", "manager_remarks": ""},
    )
    assert resp.status_code == 302
    pending.refresh_from_db()
    assert pending.status == DailyReport.Status.PENDING

    # Approving locks the report and creates approval + notification + audit log
    resp = client.post(
        reverse("dashboards:verify_report", args=[pending.id]),
        {"action": "approve", "manager_remarks": "Verified numbers."},
    )
    assert resp.status_code == 302
    pending.refresh_from_db()
    assert pending.status == DailyReport.Status.APPROVED
    assert pending.is_locked is True
    assert ReportApproval.objects.filter(daily_report=pending, action=ReportApproval.Action.APPROVED).exists()
    assert Notification.objects.filter(recipient=pending.recruiter.user, title="Daily Report Approved").exists()
    assert AuditLog.objects.filter(action="APPROVE_DAILY_REPORT", entity_id=str(pending.id)).exists()


@pytest.mark.django_db
def test_manager_assign_target_and_rbac_blocks_recruiter(client):
    call_command("seed_stanco")
    client.post(
        reverse("accounts:login"),
        {"username": "manager@stancosolutions.com", "password": "Stanco@123"},
    )

    prakash = TeamMember.objects.get(user__email="prakash@stancosolutions.com")
    resp = client.post(
        reverse("dashboards:assign_target"),
        {
            "team_member_id": prakash.id,
            "period_type": "WEEKLY",
            "target_date": "2026-12-02",
            "sourcing_target": 20,
            "interview_target": 12,
            "selection_target": 5,
        },
    )
    assert resp.status_code == 302
    t = RecruitmentTarget.objects.get(team_member=prakash, period_type="WEEKLY", target_date="2026-12-02")
    assert t.sourcing_target == 20

    # Recruiter cannot access Manager dashboard
    client.post(reverse("accounts:logout"))
    client.post(
        reverse("accounts:login"),
        {"username": "prakash@stancosolutions.com", "password": "Stanco@123"},
    )
    resp = client.get(reverse("dashboards:manager"))
    assert resp.status_code == 302
    assert resp.url == reverse("dashboards:home")
