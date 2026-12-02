from django.contrib.auth.base_user import AbstractBaseUser, BaseUserManager
from django.contrib.auth.models import PermissionsMixin
from django.db import models
from apps.core.models import TimeStampedModel


class Role(TimeStampedModel):
    class Code(models.TextChoices):
        SUPER_ADMIN = "SUPER_ADMIN", "Super Admin"
        BUSINESS_HEAD = "BUSINESS_HEAD", "Stanco Business Head"
        MANAGER = "MANAGER", "Manager"
        RECRUITER = "RECRUITER", "Team Member / Recruiter"

    code = models.CharField(max_length=24, choices=Code.choices, unique=True)
    name = models.CharField(max_length=80)
    permissions_json = models.JSONField(default=dict, blank=True)

    class Meta:
        db_table = "roles"

    def __str__(self):
        return self.name


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, email, password, **extra_fields):
        if not email:
            raise ValueError("Email address is required.")
        email = self.normalize_email(email).lower()
        user = self.model(email=email, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(email, password, **extra_fields)

    def create_superuser(self, email, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        role, _ = Role.objects.get_or_create(
            code=Role.Code.SUPER_ADMIN,
            defaults={"name": "Super Admin"},
        )
        extra_fields.setdefault("role", role)
        return self._create_user(email, password, **extra_fields)


class User(AbstractBaseUser, PermissionsMixin, TimeStampedModel):
    email = models.EmailField(unique=True, db_index=True)
    full_name = models.CharField(max_length=150)
    phone = models.CharField(max_length=20, blank=True)
    role = models.ForeignKey(Role, on_delete=models.PROTECT, related_name="users", null=True, blank=True)
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    objects = UserManager()

    USERNAME_FIELD = "email"
    REQUIRED_FIELDS = ["full_name"]

    class Meta:
        db_table = "users"
        ordering = ["full_name"]

    def __str__(self):
        return f"{self.full_name} ({self.email})"

    @property
    def role_code(self):
        return self.role.code if self.role else ""

    @property
    def is_super_admin(self):
        return self.is_superuser or self.role_code == Role.Code.SUPER_ADMIN

    @property
    def is_business_head(self):
        return self.role_code == Role.Code.BUSINESS_HEAD

    @property
    def is_manager(self):
        return self.role_code == Role.Code.MANAGER

    @property
    def is_recruiter(self):
        return self.role_code == Role.Code.RECRUITER


class Manager(TimeStampedModel):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="manager_profile")
    employee_code = models.CharField(max_length=32, unique=True)
    department = models.CharField(max_length=100, default="General Staffing")

    class Meta:
        db_table = "managers"

    def __str__(self):
        return f"{self.user.full_name} ({self.employee_code})"


class Team(TimeStampedModel):
    class Category(models.TextChoices):
        GENERAL_STAFFING = "GENERAL_STAFFING", "General Staffing"

    class LeadRole(models.TextChoices):
        EMPLOYEE = "EMPLOYEE", "Employee"
        MANAGER = "MANAGER", "Manager"
        BUSINESS_HEAD = "BUSINESS_HEAD", "Business Head"

    name = models.CharField(max_length=120, unique=True)
    category = models.CharField(
        max_length=24,
        choices=Category.choices,
        default=Category.GENERAL_STAFFING,
        db_index=True,
    )
    manager = models.ForeignKey(Manager, on_delete=models.PROTECT, related_name="teams")
    lead_user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="led_teams",
    )
    lead_role = models.CharField(
        max_length=20,
        choices=LeadRole.choices,
        default=LeadRole.MANAGER,
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "teams"
        ordering = ["name"]

    def __str__(self):
        return f"{self.name} ({self.get_category_display()})"


class TeamMember(TimeStampedModel):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="recruiter_profile")
    manager = models.ForeignKey(Manager, on_delete=models.PROTECT, related_name="team_members")
    team = models.ForeignKey(Team, on_delete=models.SET_NULL, null=True, blank=True, related_name="members")
    employee_code = models.CharField(max_length=32, unique=True)
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "team_members"
        ordering = ["user__full_name"]

    def __str__(self):
        return self.user.full_name
