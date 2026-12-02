from django.db import models
from django.utils import timezone
from apps.accounts.models import TeamMember
from apps.clients.models import Client, JobRequirement
from apps.core.models import TimeStampedModel
from apps.vendors.models import Vendor


class Candidate(TimeStampedModel):
    class SourceType(models.TextChoices):
        JOB_PORTAL = "JOB_PORTAL", "Job Portal"
        REFERRAL = "REFERRAL", "Referral"
        WALK_IN = "WALK_IN", "Walk-in"
        DIRECT = "DIRECT", "Direct Sourcing"
        VENDOR = "VENDOR", "Vendor"
        SOCIAL_MEDIA = "SOCIAL_MEDIA", "Social Media"
        OTHER = "OTHER", "Other"

    class Status(models.TextChoices):
        SOURCED = "SOURCED", "Sourced"
        SHORTLISTED = "SHORTLISTED", "Shortlisted"
        INTERVIEW_SCHEDULED = "INTERVIEW_SCHEDULED", "Interview Scheduled"
        SELECTED = "SELECTED", "Selected"
        JOINED = "JOINED", "Joined"
        REJECTED = "REJECTED", "Rejected"
        ON_HOLD = "ON_HOLD", "On Hold"

    candidate_code = models.CharField(max_length=24, unique=True, editable=False)
    full_name = models.CharField(max_length=160)
    mobile = models.CharField(max_length=20, db_index=True)
    email = models.EmailField(blank=True, db_index=True)
    job_requirement = models.ForeignKey(JobRequirement, on_delete=models.PROTECT, related_name="candidates")
    client = models.ForeignKey(Client, on_delete=models.PROTECT, related_name="candidates")
    work_location = models.CharField(max_length=120, blank=True)
    experience_years = models.DecimalField(max_digits=4, decimal_places=1, default=0)
    qualification = models.CharField(max_length=120, blank=True)
    source_type = models.CharField(max_length=24, choices=SourceType.choices, default=SourceType.JOB_PORTAL)
    vendor = models.ForeignKey(Vendor, on_delete=models.SET_NULL, null=True, blank=True, related_name="candidates")
    recruiter = models.ForeignKey(TeamMember, on_delete=models.PROTECT, related_name="candidates")
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.SOURCED, db_index=True)
    sourcing_date = models.DateField(default=timezone.localdate, db_index=True)
    joined_date = models.DateField(null=True, blank=True)
    remarks = models.TextField(blank=True)

    class Meta:
        db_table = "candidates"
        ordering = ["-sourcing_date", "-created_at"]
        indexes = [
            models.Index(fields=["recruiter", "sourcing_date"]),
            models.Index(fields=["status", "sourcing_date"]),
        ]

    def save(self, *args, **kwargs):
        if not self.candidate_code:
            last = Candidate.objects.order_by("-id").first()
            next_num = (last.id + 1) if last else 1
            self.candidate_code = f"CND-{next_num:05d}"
        if not self.client_id and self.job_requirement_id:
            self.client_id = self.job_requirement.client_id
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.candidate_code} - {self.full_name}"


class SourcingRecord(TimeStampedModel):
    candidate = models.ForeignKey(Candidate, on_delete=models.CASCADE, related_name="sourcing_records")
    recruiter = models.ForeignKey(TeamMember, on_delete=models.PROTECT, related_name="sourcing_records")
    vendor = models.ForeignKey(Vendor, on_delete=models.SET_NULL, null=True, blank=True, related_name="sourcing_records")
    job_requirement = models.ForeignKey(JobRequirement, on_delete=models.PROTECT, related_name="sourcing_records")
    source_type = models.CharField(max_length=24, choices=Candidate.SourceType.choices)
    sourced_at = models.DateField(default=timezone.localdate, db_index=True)
    stage = models.CharField(max_length=24, choices=Candidate.Status.choices, default=Candidate.Status.SOURCED)
    remarks = models.TextField(blank=True)

    class Meta:
        db_table = "sourcing_records"
        ordering = ["-sourced_at", "-created_at"]

    def __str__(self):
        return f"{self.candidate.candidate_code} ({self.source_type})"
