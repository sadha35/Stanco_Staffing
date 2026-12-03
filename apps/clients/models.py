from django.db import models
from apps.accounts.models import Manager, TeamMember
from apps.core.models import TimeStampedModel


class Client(TimeStampedModel):
    class Industry(models.TextChoices):
        IT_SOFTWARE = "IT & Software", "IT & Software"
        MANUFACTURING = "Manufacturing", "Manufacturing"
        LOGISTICS = "Logistics & Supply Chain", "Logistics & Supply Chain"
        HEALTHCARE = "Healthcare", "Healthcare"
        RETAIL = "Retail", "Retail"
        BFSI = "BFSI", "BFSI"
        CONSTRUCTION = "Construction", "Construction"

    class Status(models.TextChoices):
        ACTIVE = "ACTIVE", "Active"
        ON_HOLD = "ON_HOLD", "On Hold"
        URGENT_HIRING = "URGENT_HIRING", "Urgent Hiring"
        CLOSED = "CLOSED", "Closed"

    manager = models.ForeignKey(
        Manager,
        on_delete=models.PROTECT,
        related_name="clients",
        null=True,
        blank=True,
        help_text="Manager who owns this client account; visible read-only to their reporting employees.",
    )
    name = models.CharField(max_length=160, db_index=True)
    industry = models.CharField(max_length=64, choices=Industry.choices, default=Industry.MANUFACTURING, db_index=True)
    location = models.CharField(max_length=120, default="Chennai", db_index=True)
    active_count = models.PositiveIntegerField(default=0)
    current_requirement = models.PositiveIntegerField(default=0)
    designation = models.CharField(max_length=160, default="Operations Executive")
    salary = models.CharField(max_length=80, default="₹25,000 - ₹35,000 / mo")
    employee_benefits = models.CharField(max_length=255, blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.ACTIVE, db_index=True)
    contact_person = models.CharField(max_length=120, blank=True)
    email = models.EmailField(blank=True)
    phone = models.CharField(max_length=20, blank=True)

    class Meta:
        db_table = "clients"
        ordering = ["name"]
        indexes = [
            models.Index(fields=["manager", "status"]),
            models.Index(fields=["manager", "industry"]),
        ]

    def __str__(self):
        return f"{self.name} — {self.designation} ({self.location})"


class JobRequirement(TimeStampedModel):
    class Status(models.TextChoices):
        OPEN = "OPEN", "Open"
        ON_HOLD = "ON_HOLD", "On Hold"
        CLOSED = "CLOSED", "Closed"

    client = models.ForeignKey(Client, on_delete=models.PROTECT, related_name="job_requirements")
    job_code = models.CharField(max_length=32, unique=True, blank=True)
    title = models.CharField(max_length=160)
    location = models.CharField(max_length=120)
    openings = models.PositiveIntegerField(default=1)
    status = models.CharField(max_length=16, choices=Status.choices, default=Status.OPEN)
    assigned_manager = models.ForeignKey(
        Manager,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="job_requirements",
    )

    class Meta:
        db_table = "job_requirements"
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["status", "assigned_manager"])]

    def save(self, *args, **kwargs):
        if not self.job_code:
            last = JobRequirement.objects.order_by("-id").first()
            next_num = (last.id + 101) if last else 101
            candidate_code = f"JOB-{next_num}"
            while JobRequirement.objects.filter(job_code=candidate_code).exists():
                next_num += 1
                candidate_code = f"JOB-{next_num}"
            self.job_code = candidate_code
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.job_code} - {self.title} ({self.client.name})"


class RecruitmentTarget(TimeStampedModel):
    class PeriodType(models.TextChoices):
        DAILY = "DAILY", "Daily"
        WEEKLY = "WEEKLY", "Weekly"
        MONTHLY = "MONTHLY", "Monthly"

    manager = models.ForeignKey(Manager, on_delete=models.PROTECT, related_name="assigned_targets")
    team_member = models.ForeignKey(TeamMember, on_delete=models.CASCADE, related_name="targets")
    period_type = models.CharField(max_length=16, choices=PeriodType.choices, default=PeriodType.DAILY)
    target_date = models.DateField(db_index=True)
    sourcing_target = models.PositiveIntegerField(default=0)
    interview_target = models.PositiveIntegerField(default=0)
    selection_target = models.PositiveIntegerField(default=0)

    class Meta:
        db_table = "recruitment_targets"
        ordering = ["-target_date"]
        constraints = [
            models.UniqueConstraint(
                fields=["team_member", "period_type", "target_date"],
                name="uniq_target_member_period_date",
            )
        ]

    def __str__(self):
        return f"{self.team_member} - {self.period_type} ({self.target_date})"
