from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import LoginView, LogoutView
from django.db.models import ProtectedError
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse_lazy
from django.views.decorators.http import require_POST

from apps.accounts.forms import EmailAuthenticationForm
from apps.accounts.models import Manager, Role, Team, TeamMember, User
from apps.accounts.permissions import role_required
from apps.core.models import AuditLog, Notification


class StaffLoginView(LoginView):
    template_name = "auth/login.html"
    authentication_form = EmailAuthenticationForm
    redirect_authenticated_user = True

    def get_success_url(self):
        if self.request.user.is_super_admin:
            return reverse_lazy("dashboards:admin_overview")
        if self.request.user.is_business_head:
            return reverse_lazy("dashboards:business_head")
        if self.request.user.is_recruiter:
            return reverse_lazy("reports:recruiter_daily")
        return reverse_lazy("reports:daily_reports")


class StaffLogoutView(LogoutView):
    next_page = reverse_lazy("accounts:login")


@login_required
@require_POST
def mark_notifications_read(request):
    Notification.objects.filter(recipient=request.user, is_read=False).update(is_read=True)
    return redirect(request.META.get("HTTP_REFERER") or "dashboards:home")


@role_required(Role.Code.SUPER_ADMIN)
def user_management(request):
    all_users = list(User.objects.select_related("role").order_by("full_name"))
    managers = list(Manager.objects.select_related("user").order_by("user__full_name"))
    employees = list(TeamMember.objects.select_related("user", "manager__user", "team").order_by("user__full_name"))
    teams = list(Team.objects.select_related("manager__user").order_by("name"))
    roles = Role.objects.all().order_by("code")

    return render(
        request,
        "accounts/user_management.html",
        {
            "all_users": all_users,
            "managers": managers,
            "employees": employees,
            "teams": teams,
            "roles": roles,
            "total_users": len(all_users),
        },
    )


@role_required(Role.Code.SUPER_ADMIN)
@require_POST
def user_create(request):
    full_name = (request.POST.get("full_name") or "").strip()
    email = (request.POST.get("email") or "").strip().lower()
    password = request.POST.get("password") or ""
    phone = (request.POST.get("phone") or "").strip()
    role_code = request.POST.get("role_code") or Role.Code.RECRUITER
    employee_code = (request.POST.get("employee_code") or "").strip()
    department = (request.POST.get("department") or "General Staffing").strip()
    manager_id = request.POST.get("manager_id")
    team_id = request.POST.get("team_id") or None

    if not full_name or not email or not password:
        messages.error(request, "Full Name, Email, and Password are required.")
        return redirect("accounts:user_management")

    if User.objects.filter(email=email).exists():
        messages.error(request, f"A user with email '{email}' already exists.")
        return redirect("accounts:user_management")

    role_name_map = dict(Role.Code.choices)
    role_obj, _ = Role.objects.get_or_create(
        code=role_code,
        defaults={"name": role_name_map.get(role_code, role_code.replace("_", " ").title())},
    )

    user = User.objects.create_user(
        email=email,
        password=password,
        full_name=full_name,
        phone=phone,
        role=role_obj,
        is_staff=(role_code == Role.Code.SUPER_ADMIN),
        is_superuser=(role_code == Role.Code.SUPER_ADMIN),
    )

    if role_code == Role.Code.MANAGER:
        code = employee_code or f"MGR-{Manager.objects.count() + 1:03d}"
        Manager.objects.create(user=user, employee_code=code, department=department)
    elif role_code == Role.Code.RECRUITER:
        mgr = Manager.objects.filter(pk=manager_id).first() or Manager.objects.first()
        if mgr is None:
            messages.error(request, "Please create a Manager first before adding a reporting employee.")
            user.delete()
            return redirect("accounts:user_management")
        team_obj = Team.objects.filter(pk=team_id).first() if team_id else Team.objects.filter(manager=mgr).first()
        code = employee_code or f"REC-{TeamMember.objects.count() + 1:03d}"
        TeamMember.objects.create(user=user, manager=mgr, team=team_obj, employee_code=code)

    AuditLog.objects.create(
        actor=request.user,
        action="CREATE_USER_LOGIN",
        entity_type="User",
        entity_id=str(user.id),
        changes_json={"email": email, "role": role_code},
        ip_address=request.META.get("REMOTE_ADDR"),
    )
    messages.success(request, f"Created new {role_obj.name} login for {full_name} ({email}).")
    return redirect("accounts:user_management")


@role_required(Role.Code.SUPER_ADMIN)
@require_POST
def user_update(request, user_id):
    target_user = get_object_or_404(User.objects.select_related("role"), pk=user_id)
    full_name = (request.POST.get("full_name") or "").strip()
    email = (request.POST.get("email") or "").strip().lower()
    phone = (request.POST.get("phone") or "").strip()
    role_code = request.POST.get("role_code") or target_user.role_code
    new_password = (request.POST.get("password") or "").strip()
    is_active = request.POST.get("is_active") == "1"

    if not full_name or not email:
        messages.error(request, "Full Name and Email are required.")
        return redirect("accounts:user_management")

    if User.objects.filter(email=email).exclude(pk=target_user.pk).exists():
        messages.error(request, f"Another user already uses email '{email}'.")
        return redirect("accounts:user_management")

    role_name_map = dict(Role.Code.choices)
    role_obj, _ = Role.objects.get_or_create(
        code=role_code,
        defaults={"name": role_name_map.get(role_code, role_code.replace("_", " ").title())},
    )

    target_user.full_name = full_name
    target_user.email = email
    target_user.phone = phone
    target_user.role = role_obj
    if target_user.pk != request.user.pk:
        target_user.is_active = is_active
        target_user.is_staff = role_code == Role.Code.SUPER_ADMIN
        target_user.is_superuser = role_code == Role.Code.SUPER_ADMIN
    if new_password:
        target_user.set_password(new_password)
    target_user.save()

    # Ensure role profile exists if promoted to Manager or Employee
    if role_code == Role.Code.MANAGER and not hasattr(target_user, "manager_profile"):
        Manager.objects.create(
            user=target_user,
            employee_code=f"MGR-{Manager.objects.count() + 1:03d}",
            department="General Staffing",
        )
    elif role_code == Role.Code.RECRUITER and not hasattr(target_user, "recruiter_profile"):
        mgr = Manager.objects.first()
        if mgr:
            TeamMember.objects.create(
                user=target_user,
                manager=mgr,
                team=Team.objects.filter(manager=mgr).first(),
                employee_code=f"REC-{TeamMember.objects.count() + 1:03d}",
            )

    AuditLog.objects.create(
        actor=request.user,
        action="UPDATE_USER_LOGIN",
        entity_type="User",
        entity_id=str(target_user.id),
        changes_json={"email": email, "role": role_code, "is_active": target_user.is_active},
        ip_address=request.META.get("REMOTE_ADDR"),
    )
    messages.success(request, f"Updated login for {target_user.full_name}.")
    return redirect("accounts:user_management")


@role_required(Role.Code.SUPER_ADMIN)
@require_POST
def user_delete(request, user_id):
    target_user = get_object_or_404(User, pk=user_id)
    if target_user.pk == request.user.pk:
        messages.error(request, "You cannot delete your own active Super Admin account.")
        return redirect("accounts:user_management")

    name = target_user.full_name
    email = target_user.email
    try:
        target_user.delete()
        AuditLog.objects.create(
            actor=request.user,
            action="DELETE_USER_LOGIN",
            entity_type="User",
            entity_id=str(user_id),
            changes_json={"email": email, "full_name": name},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.info(request, f"Deleted login '{name}' ({email}).")
    except ProtectedError:
        target_user.is_active = False
        target_user.save(update_fields=["is_active", "updated_at"])
        messages.warning(
            request,
            f"'{name}' has linked recruitment records and could not be hard-deleted, so the login has been deactivated instead.",
        )
    return redirect("accounts:user_management")


@role_required(Role.Code.SUPER_ADMIN)
@require_POST
def assign_employee_manager(request, member_id):
    member = get_object_or_404(TeamMember.objects.select_related("user", "manager__user"), pk=member_id)
    new_manager_id = request.POST.get("manager_id")
    new_team_id = request.POST.get("team_id") or None

    new_manager = get_object_or_404(Manager.objects.select_related("user"), pk=new_manager_id)
    old_manager_name = member.manager.user.full_name
    member.manager = new_manager
    if new_team_id:
        member.team = Team.objects.filter(pk=new_team_id).first()
    member.save(update_fields=["manager", "team", "updated_at"])

    AuditLog.objects.create(
        actor=request.user,
        action="ASSIGN_EMPLOYEE_MANAGER",
        entity_type="TeamMember",
        entity_id=str(member.id),
        changes_json={
            "employee": member.user.full_name,
            "from_manager": old_manager_name,
            "to_manager": new_manager.user.full_name,
        },
        ip_address=request.META.get("REMOTE_ADDR"),
    )
    messages.success(
        request,
        f"Assigned {member.user.full_name} to report to Manager {new_manager.user.full_name}.",
    )
    return redirect("accounts:user_management")
