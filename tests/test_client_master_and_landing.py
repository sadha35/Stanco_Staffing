import pytest
from django.core.management import call_command
from django.urls import reverse

from apps.clients.models import Client, JobRequirement
from apps.reports.models import DailyReport


def _login(client, email, password="Stanco@123"):
    resp = client.post(reverse("accounts:login"), {"username": email, "password": password})
    assert resp.status_code == 302


@pytest.mark.django_db
def test_landing_page_and_email_only_login(client):
    call_command("seed_stanco")

    resp = client.get(reverse("dashboards:landing"))
    assert resp.status_code == 200
    html = resp.content.decode()
    assert "Accelerate Growth." in html
    assert "Deployed Faster." in html
    assert "Launch Manager Portal" in html
    assert "Employee Dashboard" in html
    assert "demo-switch" not in html
    assert resp.context["live_kpis"]["active_clients"] == 9


@pytest.mark.django_db
def test_client_master_and_active_jobs_manager_vs_employee(client):
    call_command("seed_stanco")

    # 1. Manager A logs in with email & password
    _login(client, "manager@stancosolutions.com")
    resp = client.get(reverse("clients:master"))
    assert resp.status_code == 200
    html = resp.content.decode()
    assert "Landing Page" not in html  # Removed from sidebar
    assert "Django Admin" not in html  # Removed from sidebar
    assert "Daily Reports" in html
    assert "Active Job Requirements" in html
    assert len(resp.context["clients"]) == 6
    assert resp.context["can_edit"] is True

    # Manager A views Active Job Requirements and creates a new job
    jobs_resp = client.get(reverse("clients:active_jobs"))
    assert jobs_resp.status_code == 200
    assert len(jobs_resp.context["jobs"]) == 3

    apex = Client.objects.get(name="Apex Manufacturing Pvt Ltd")
    create_job = client.post(
        reverse("clients:job_create"),
        {
            "client": apex.id,
            "job_code": "JOB-104",
            "title": "Shift Lead",
            "location": "Chennai",
            "openings": 4,
            "status": JobRequirement.Status.OPEN,
        },
    )
    assert create_job.status_code == 302
    assert JobRequirement.objects.filter(job_code="JOB-104").exists()

    # Manager A views Daily Reports page (Daily Joining Count, Interview Count, Total CV; no old charts)
    rep_resp = client.get(reverse("reports:daily_reports"))
    assert rep_resp.status_code == 200
    rep_html = rep_resp.content.decode()
    assert "Daily Joining Count" in rep_html
    assert "Interview Count" in rep_html
    assert "Total CV" in rep_html
    assert "dailyReportsBarChart" not in rep_html
    assert "reportStatusDoughnut" not in rep_html

    pending = DailyReport.objects.filter(status=DailyReport.Status.PENDING).first()
    verify_resp = client.post(
        reverse("reports:verify_report", args=[pending.id]),
        {"action": "approve", "manager_remarks": "Verified from Daily Reports."},
    )
    assert verify_resp.status_code == 302
    pending.refresh_from_db()
    assert pending.status == DailyReport.Status.APPROVED

    # 2. Reporting Employee (Prakash) logs in with email & password
    client.post(reverse("accounts:logout"))
    _login(client, "prakash@stancosolutions.com")

    emp_clients = client.get(reverse("clients:master"))
    assert emp_clients.status_code == 200
    assert len(emp_clients.context["clients"]) == 6
    assert emp_clients.context["can_edit"] is False
    assert "Read-Only Access" in emp_clients.content.decode()
    assert client.post(reverse("clients:create"), {"name": "Blocked"}).status_code == 403

    # Employee sees Active Job Requirements (including JOB-104) read-only
    emp_jobs = client.get(reverse("clients:active_jobs"))
    assert emp_jobs.status_code == 200
    assert len(emp_jobs.context["jobs"]) == 4
    assert "JOB-104" in emp_jobs.content.decode()
    assert client.post(reverse("clients:job_create"), {"job_code": "JOB-999"}).status_code == 403

    # 3. Employee B (Priya Nair, reports to Arjun Mehta) sees only Manager B's 4 clients
    client.post(reverse("accounts:logout"))
    _login(client, "priya.nair@stancosolutions.com")
    emp_b_resp = client.get(reverse("clients:master"))
    assert emp_b_resp.status_code == 200
    assert len(emp_b_resp.context["clients"]) == 4
    assert "CloudPeak Technologies" in emp_b_resp.content.decode()
    assert "Apex Manufacturing Pvt Ltd" not in emp_b_resp.content.decode()
