from django.conf import settings
from django.db import models
from apps.accounts.models import Manager, TeamMember
from apps.core.models import TimeStampedModel


class DailyReport(TimeStampedModel):
    class Status(models.TextChoices):
        DRAFT = "DRAFT", "Draft"
        PENDING = "PENDING", "Pending Verification"
        APPROVED = "APPROVED", "Approved"
        RETURNED = "RETURNED", "Returned for Correction"

    report_date = models.DateField(db_index=True)
    recruiter = models.ForeignKey(TeamMember, on_delete=models.PROTECT, related_name="daily_reports")
    manager = models.ForeignKey(Manager, on_delete=models.PROTECT, related_name="team_daily_reports")
    total_sourced = models.PositiveIntegerField(default=0)
    direct_sourced = models.PositiveIntegerField(default=0)
    vendor_sourced = models.PositiveIntegerField(default=0)
    interviews_scheduled = models.PositiveIntegerField(default=0)
    selected = models.PositiveIntegerField(default=0)
    rejected = models.PositiveIntegerField(default=0)
    pending = models.PositiveIntegerField(default=0)
    joined = models.PositiveIntegerField(default=0)
    daily_target = models.PositiveIntegerField(default=0)
    achievement_pct = models.DecimalField(max_digits=6, decimal_places=2, default=0)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.DRAFT, db_index=True)
    is_locked = models.BooleanField(default=False)
    submitted_at = models.DateTimeField(null=True, blank=True)
    verified_at = models.DateTimeField(null=True, blank=True)
    remarks = models.TextField(blank=True)
    manager_remarks = models.TextField(blank=True)

    class Meta:
        db_table = "daily_reports"
        ordering = ["-report_date", "-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["recruiter", "report_date"], name="uniq_daily_report_recruiter_date")
        ]

    def __str__(self):
        return f"{self.recruiter} - {self.report_date} ({self.status})"


class ReportApproval(models.Model):
    class Action(models.TextChoices):
        SUBMITTED = "SUBMITTED", "Submitted"
        APPROVED = "APPROVED", "Approved"
        RETURNED = "RETURNED", "Returned"
        REOPENED = "REOPENED", "Reopened"

    daily_report = models.ForeignKey(DailyReport, on_delete=models.CASCADE, related_name="approvals")
    action = models.CharField(max_length=16, choices=Action.choices)
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="report_actions")
    remarks = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "report_approvals"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.daily_report} -> {self.action}"
