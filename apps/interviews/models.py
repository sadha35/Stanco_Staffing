from django.db import models
from apps.accounts.models import TeamMember
from apps.candidates.models import Candidate
from apps.clients.models import Client, JobRequirement
from apps.core.models import TimeStampedModel


class Interview(TimeStampedModel):
    class Mode(models.TextChoices):
        IN_PERSON = "IN_PERSON", "In-Person"
        VIDEO = "VIDEO", "Video Call"
        PHONE = "PHONE", "Telephonic"

    class Status(models.TextChoices):
        SCHEDULED = "SCHEDULED", "Scheduled"
        RESCHEDULED = "RESCHEDULED", "Rescheduled"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"

    class Result(models.TextChoices):
        PENDING = "PENDING", "Pending"
        SELECTED = "SELECTED", "Selected"
        REJECTED = "REJECTED", "Rejected"
        ON_HOLD = "ON_HOLD", "On Hold"

    candidate = models.ForeignKey(Candidate, on_delete=models.CASCADE, related_name="interviews")
    client = models.ForeignKey(Client, on_delete=models.PROTECT, related_name="interviews")
    job_requirement = models.ForeignKey(JobRequirement, on_delete=models.PROTECT, related_name="interviews")
    scheduled_by = models.ForeignKey(TeamMember, on_delete=models.PROTECT, related_name="scheduled_interviews")
    interview_at = models.DateTimeField(db_index=True)
    mode = models.CharField(max_length=16, choices=Mode.choices, default=Mode.IN_PERSON)
    location = models.CharField(max_length=200, blank=True)
    interviewer_name = models.CharField(max_length=120, blank=True)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.SCHEDULED, db_index=True)
    result = models.CharField(max_length=16, choices=Result.choices, default=Result.PENDING)
    reschedule_count = models.PositiveSmallIntegerField(default=0)
    history_json = models.JSONField(default=list, blank=True)
    remarks = models.TextField(blank=True)

    class Meta:
        db_table = "interviews"
        ordering = ["-interview_at"]
        indexes = [models.Index(fields=["scheduled_by", "interview_at"])]

    def __str__(self):
        return f"{self.candidate.full_name} @ {self.interview_at:%Y-%m-%d %H:%M}"
