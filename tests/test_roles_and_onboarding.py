import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.accounts.models import Manager, Team
from apps.candidates.models import Candidate
from apps.clients.models import Client
from apps.vendors.models import Vendor


def _login(client, email, password="Stanco@123"):
    resp = client.post(reverse("accounts:login"), {"username": email, "password": password})
    assert resp.status_code == 302


@pytest.mark.django_db
def test_super_admin_overall_selections_teams_and_vendor_onboarding(client):
    call_command("seed_stanco")
    _login(client, "admin@stancosolutions.com")

    # Overall Selections & Team-Wise view (Mandatory General Staffing only)
    resp = client.get(reverse("dashboards:admin_overview"))
    assert resp.status_code == 200
    html = resp.content.decode()
    assert "A Stanco Solutions App" not in html
    assert "General Staffing" in html
    assert "Daily Joining Count" in html
    assert "Interview Count" in html
    assert "Total CV" in html
    for removed_cat in ["IT Team", "Non IT", "PEM Non IT"]:
        assert removed_cat not in html

    # Onboard a new team (always General Staffing)
    mgr = Manager.objects.first()
    t_resp = client.post(
        reverse("dashboards:onboard_team"),
        {"name": "Bengaluru Staffing Squad", "category": Team.Category.GENERAL_STAFFING, "manager_id": mgr.id},
    )
    assert t_resp.status_code == 302
    assert Team.objects.filter(name="Bengaluru Staffing Squad", category=Team.Category.GENERAL_STAFFING).exists()

    # Vendor Onboarding
    v_resp = client.post(
        reverse("vendors:create"),
        {"name": "PrimeHire Partners", "contact_person": "Anand", "phone": "9840999999", "email": "anand@primehire.in"},
    )
    assert v_resp.status_code == 302
    assert Vendor.objects.filter(name="PrimeHire Partners").exists()

    # Dedicated New Client Master page
    assert client.get(reverse("clients:new")).status_code == 200


@pytest.mark.django_db
def test_recruiter_daily_reports_with_vendor_source(client):
    call_command("seed_stanco")
    _login(client, "prakash@stancosolutions.com")

    resp = client.get(reverse("reports:recruiter_daily"))
    assert resp.status_code == 200
    html = resp.content.decode()
    assert "Candidate Name" in html
    assert "Client Name" in html
    assert "Interview Date" in html
    assert "Work Location" in html
    assert "Source Type" in html

    apex = Client.objects.get(name="Apex Manufacturing Pvt Ltd")
    vendor = Vendor.objects.first()

    add_resp = client.post(
        reverse("reports:recruiter_daily"),
        {
            "form_action": "add_entry",
            "candidate_name": "Karthikeyan S",
            "client_id": apex.id,
            "interview_date": "2026-12-03",
            "work_location": "Chennai",
            "source_type": Candidate.SourceType.VENDOR,
            "vendor_id": vendor.id,
        },
    )
    assert add_resp.status_code == 302
    cand = Candidate.objects.get(full_name="Karthikeyan S")
    assert cand.vendor_id == vendor.id
    assert cand.work_location == "Chennai"


@pytest.mark.django_db
def test_super_admin_sidebar_user_creation_and_manager_reassignment(client):
    call_command("seed_stanco")
    _login(client, "admin@stancosolutions.com")

    # Super Admin sidebar removes Client Master, Active Job Requirements, Vendor Onboarding, etc.
    overview = client.get(reverse("dashboards:admin_overview"))
    assert overview.status_code == 200
    html = overview.content.decode()
    assert "Overall Selections — Team-Wise Numbers" in html
    assert "Overall Selections Directory" not in html
    assert "Team Selections vs Joining" not in html
    assert "Pending to Join" not in html
    assert "Assigned Manager / Lead" not in html

    # Users & Manager Assignment includes Employee, Manager, Stanco Business Head + mandatory General Staffing
    users_page = client.get(reverse("accounts:user_management"))
    assert users_page.status_code == 200
    u_html = users_page.content.decode()
    assert "Employee" in u_html
    assert "Manager" in u_html
    assert "Stanco Business Head" in u_html
    assert "General Staffing" in u_html
    for removed in [
        "Client Master",
        "Active Job Requirements",
        "Vendor Onboarding",
        "New Client Master",
        "Daily Reports",
        "Weekly Hiring Review",
    ]:
        assert removed not in html

    # Super Admin creates a new Manager login and a new Employee login
    mgr_create = client.post(
        reverse("accounts:user_create"),
        {
            "full_name": "Kavitha Manager",
            "email": "kavitha.mgr@stancosolutions.com",
            "password": "StrongPass@123",
            "role_code": "MANAGER",
            "department": "IT Staffing",
        },
    )
    assert mgr_create.status_code == 302
    new_mgr = Manager.objects.get(user__email="kavitha.mgr@stancosolutions.com")

    emp_create = client.post(
        reverse("accounts:user_create"),
        {
            "full_name": "Deepak Recruiter",
            "email": "deepak.rec@stancosolutions.com",
            "password": "StrongPass@123",
            "role_code": "RECRUITER",
            "manager_id": new_mgr.id,
        },
    )
    assert emp_create.status_code == 302

    # Reassign Deepak to Sadhasiva (Manager A)
    from apps.accounts.models import TeamMember
    deepak = TeamMember.objects.get(user__email="deepak.rec@stancosolutions.com")
    sadhasiva = Manager.objects.get(user__email="manager@stancosolutions.com")
    reassign = client.post(
        reverse("accounts:assign_employee_manager", args=[deepak.id]),
        {"manager_id": sadhasiva.id},
    )
    assert reassign.status_code == 302
    deepak.refresh_from_db()
    assert deepak.manager_id == sadhasiva.id


@pytest.mark.django_db
def test_employee_daily_report_appears_in_manager_notification_and_pending_verification(client):
    from apps.core.models import Notification
    from apps.reports.models import DailyReport

    call_command("seed_stanco")

    # Even if Ram's report was previously APPROVED & locked, submitting again moves it to PENDING & notifies Manager
    _login(client, "ram@stancosolutions.com")
    submit = client.post(
        reverse("reports:recruiter_daily"),
        {"form_action": "submit_daily", "remarks": "Updated evening numbers"},
    )
    assert submit.status_code == 302

    ram_report = DailyReport.objects.get(recruiter__user__email="ram@stancosolutions.com")
    assert ram_report.status == DailyReport.Status.PENDING
    assert ram_report.is_locked is False

    # Manager logs in and sees Ram in Pending Verification AND in unread Notifications
    client.post(reverse("accounts:logout"))
    _login(client, "manager@stancosolutions.com")
    rep_page = client.get(reverse("reports:daily_reports"))
    assert rep_page.status_code == 200
    pending_ids = [r.id for r in rep_page.context["pending_reports"]]
    assert ram_report.id in pending_ids
    assert Notification.objects.filter(
        recipient__email="manager@stancosolutions.com",
        is_read=False,
        title__icontains="Ram",
    ).exists()


@pytest.mark.django_db
def test_business_head_login_dashboard_and_overall_user_edit_delete(client):
    from apps.accounts.models import User

    call_command("seed_stanco")
    _login(client, "admin@stancosolutions.com")

    # 1. Super Admin creates a Stanco Business Head login
    create_bh = client.post(
        reverse("accounts:user_create"),
        {
            "full_name": "Vikram Head",
            "email": "vikram.head@stancosolutions.com",
            "password": "HeadPass@123",
            "role_code": "BUSINESS_HEAD",
            "department": "General Staffing",
        },
    )
    assert create_bh.status_code == 302
    bh_user = User.objects.get(email="vikram.head@stancosolutions.com")
    assert bh_user.is_business_head is True
    assert bh_user.is_super_admin is False

    # 2. Super Admin can edit a user login from Overall Login List
    upd = client.post(
        reverse("accounts:user_update", args=[bh_user.id]),
        {
            "full_name": "Vikram Business Head",
            "email": "vikram.head@stancosolutions.com",
            "phone": "9840111222",
            "role_code": "BUSINESS_HEAD",
            "is_active": "1",
        },
    )
    assert upd.status_code == 302
    bh_user.refresh_from_db()
    assert bh_user.full_name == "Vikram Business Head"

    # 3. Business Head logs in -> lands on Business Head Dashboard (NOT Super Admin)
    client.post(reverse("accounts:logout"))
    login_resp = client.post(
        reverse("accounts:login"),
        {"username": "vikram.head@stancosolutions.com", "password": "HeadPass@123"},
    )
    assert login_resp.status_code == 302
    assert login_resp.url == reverse("dashboards:business_head")

    bh_page = client.get(reverse("dashboards:business_head") + "?preset=monthly&view=employee")
    assert bh_page.status_code == 200
    html = bh_page.content.decode()
    for expected in [
        "Joining Count",
        "Interview Scheduled",
        "Total CV Count",
        "Overall View",
        "Employee-Wise View",
        "Daily",
        "Weekly",
        "Monthly",
        "All Time",
    ]:
        assert expected in html
    for forbidden in [
        "Client Master",
        "Vendor Onboarding",
        "Active Job Requirements",
        "New Client Master",
        "Users &amp; Manager Assignment",
        "Pending to Join",
        "Employee-Wise Performance",
        "Recent Candidates",
    ]:
        assert forbidden not in html

    # Business Head Daily Reports hides Pending Queue, Status, and Manager Remarks
    bh_reports = client.get(reverse("reports:daily_reports"))
    assert bh_reports.status_code == 200
    bh_rep_html = bh_reports.content.decode()
    assert "Pending Daily Report Verification Queue" not in bh_rep_html
    assert "Manager Remarks" not in bh_rep_html

    # Business Head cannot access Super Admin Users page
    assert client.get(reverse("accounts:user_management")).status_code == 302

    # 4. Super Admin can delete the Business Head login
    client.post(reverse("accounts:logout"))
    _login(client, "admin@stancosolutions.com")
    del_resp = client.post(reverse("accounts:user_delete", args=[bh_user.id]))
    assert del_resp.status_code == 302
    assert not User.objects.filter(pk=bh_user.id).exists()
