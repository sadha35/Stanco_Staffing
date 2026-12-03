from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.db.models import Count, Q, Sum
from django.http import HttpResponseForbidden
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from apps.accounts.models import Manager
from apps.clients.forms import ClientMasterForm, JobRequirementForm
from apps.clients.models import Client, JobRequirement
from apps.core.models import AuditLog


def _resolve_client_scope(user):
    """Return (manager, can_edit, reporting_employees) for the current user."""
    if user.is_manager:
        manager = getattr(user, "manager_profile", None)
        reporting = list(manager.team_members.select_related("user").filter(is_active=True)) if manager else []
        return manager, True, reporting
    if user.is_recruiter:
        recruiter = getattr(user, "recruiter_profile", None)
        manager = recruiter.manager if recruiter else None
        return manager, False, []
    if user.is_super_admin:
        manager = Manager.objects.select_related("user").first()
        reporting = list(manager.team_members.select_related("user").filter(is_active=True)) if manager else []
        return manager, True, reporting
    return None, False, []


@login_required
def client_master_list(request):
    manager, can_edit, reporting_employees = _resolve_client_scope(request.user)

    if request.user.is_super_admin:
        base_qs = Client.objects.select_related("manager__user").all()
    elif manager is not None:
        base_qs = Client.objects.select_related("manager__user").filter(manager=manager)
    else:
        base_qs = Client.objects.none()

    qs = base_qs

    # Search & filters
    q = (request.GET.get("q") or "").strip()
    industry = (request.GET.get("industry") or "").strip()
    location = (request.GET.get("location") or "").strip()
    status = (request.GET.get("status") or "").strip()
    sort_by = request.GET.get("sort") or "name"

    allowed_sorts = {
        "name": "name",
        "-name": "-name",
        "industry": "industry",
        "location": "location",
        "active_count": "active_count",
        "-active_count": "-active_count",
        "current_requirement": "current_requirement",
        "-current_requirement": "-current_requirement",
        "status": "status",
    }
    order_field = allowed_sorts.get(sort_by, "name")

    # Locations list before filtering by location
    available_locations = sorted(set(qs.values_list("location", flat=True)))
    available_industries = sorted(set(base_qs.values_list("industry", flat=True)))

    if q:
        qs = qs.filter(
            Q(name__icontains=q)
            | Q(designation__icontains=q)
            | Q(location__icontains=q)
            | Q(industry__icontains=q)
            | Q(salary__icontains=q)
        )
    if industry:
        qs = qs.filter(industry=industry)
    if location:
        qs = qs.filter(location=location)
    if status:
        qs = qs.filter(status=status)

    clients = list(qs.order_by(order_field))

    # Portfolio summary metrics (across scoped clients)
    agg = base_qs.aggregate(
        total_active_headcount=Sum("active_count"),
        total_open_requirements=Sum("current_requirement"),
    )

    context = {
        "clients": clients,
        "manager": manager,
        "can_edit": can_edit,
        "reporting_employees": reporting_employees,
        "total_clients": base_qs.count(),
        "total_active_headcount": agg["total_active_headcount"] or 0,
        "total_open_requirements": agg["total_open_requirements"] or 0,
        "industries": [(i, i) for i in available_industries] if available_industries else Client.Industry.choices,
        "statuses": Client.Status.choices,
        "available_locations": available_locations,
        "filters": {
            "q": q,
            "industry": industry,
            "location": location,
            "status": status,
            "sort": sort_by,
        },
        "form": ClientMasterForm(),
    }
    return render(request, "clients/client_master.html", context)


@login_required
@require_POST
def client_create(request):
    manager, can_edit, _ = _resolve_client_scope(request.user)
    if not can_edit or manager is None:
        return HttpResponseForbidden("Read-only access: Only Managers can add Client Master records.")

    form = ClientMasterForm(request.POST)
    if form.is_valid():
        client_obj = form.save(commit=False)
        client_obj.manager = manager
        client_obj.save()
        AuditLog.objects.create(
            actor=request.user,
            action="CREATE_CLIENT",
            entity_type="Client",
            entity_id=str(client_obj.id),
            changes_json={"name": client_obj.name, "manager": manager.user.full_name},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.success(request, f"Added client '{client_obj.name}' to your Client Master.")
    else:
        messages.error(request, "Please check the required client fields and try again.")
    return redirect("clients:master")


@login_required
@require_POST
def client_update(request, client_id):
    manager, can_edit, _ = _resolve_client_scope(request.user)
    if not can_edit or manager is None:
        return HttpResponseForbidden("Read-only access: Only Managers can edit Client Master records.")

    client_obj = get_object_or_404(Client, pk=client_id)
    if not request.user.is_super_admin and client_obj.manager_id != manager.id:
        return HttpResponseForbidden("You can only edit Client Master records aligned to your account.")

    form = ClientMasterForm(request.POST, instance=client_obj)
    if form.is_valid():
        updated = form.save()
        AuditLog.objects.create(
            actor=request.user,
            action="UPDATE_CLIENT",
            entity_type="Client",
            entity_id=str(updated.id),
            changes_json={"name": updated.name, "status": updated.status, "current_requirement": updated.current_requirement},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.success(request, f"Updated client '{updated.name}'.")
    else:
        messages.error(request, "Could not update client. Please verify your inputs.")
    return redirect("clients:master")


@login_required
@require_POST
def client_delete(request, client_id):
    manager, can_edit, _ = _resolve_client_scope(request.user)
    if not can_edit or manager is None:
        return HttpResponseForbidden("Read-only access: Only Managers can delete Client Master records.")

    client_obj = get_object_or_404(Client, pk=client_id)
    if not request.user.is_super_admin and client_obj.manager_id != manager.id:
        return HttpResponseForbidden("You can only delete Client Master records aligned to your account.")

    name = client_obj.name
    try:
        client_obj.delete()
        AuditLog.objects.create(
            actor=request.user,
            action="DELETE_CLIENT",
            entity_type="Client",
            entity_id=str(client_id),
            changes_json={"name": name},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.info(request, f"Removed client '{name}' from Client Master.")
    except Exception:
        messages.error(request, f"Cannot delete '{name}' because it has linked job requirements or candidates. Set its status to Closed instead.")
    return redirect("clients:master")


@login_required
def active_job_requirements(request):
    manager, can_edit, reporting_employees = _resolve_client_scope(request.user)
    if request.user.is_super_admin:
        qs = (
            JobRequirement.objects.select_related("client", "assigned_manager__user")
            .all()
            .annotate(candidate_count=Count("candidates"))
        )
        manager_clients = list(Client.objects.all().order_by("name"))
    elif manager is not None:
        qs = (
            JobRequirement.objects.select_related("client", "assigned_manager__user")
            .filter(assigned_manager=manager)
            .annotate(candidate_count=Count("candidates"))
        )
        manager_clients = list(Client.objects.filter(manager=manager).order_by("name"))
    else:
        qs = JobRequirement.objects.none()
        manager_clients = []

    q = (request.GET.get("q") or "").strip()
    status_filter = (request.GET.get("status") or "").strip()
    client_filter = (request.GET.get("client") or "").strip()

    if q:
        qs = qs.filter(
            Q(job_code__icontains=q)
            | Q(title__icontains=q)
            | Q(location__icontains=q)
            | Q(client__name__icontains=q)
        )
    if status_filter:
        qs = qs.filter(status=status_filter)
    else:
        # Default view highlights active (non-closed) requirements
        qs = qs.exclude(status=JobRequirement.Status.CLOSED)

    if client_filter and client_filter.isdigit():
        qs = qs.filter(client_id=int(client_filter))

    jobs = list(qs.order_by("-created_at"))
    total_openings = sum(j.openings for j in jobs)
    total_candidates = sum(j.candidate_count for j in jobs)

    return render(
        request,
        "clients/active_jobs.html",
        {
            "jobs": jobs,
            "manager": manager,
            "can_edit": can_edit,
            "reporting_employees": reporting_employees,
            "manager_clients": manager_clients,
            "statuses": JobRequirement.Status.choices,
            "total_jobs": len(jobs),
            "total_openings": total_openings,
            "total_candidates": total_candidates,
            "filters": {"q": q, "status": status_filter, "client": client_filter},
        },
    )


@login_required
@require_POST
def job_requirement_create(request):
    manager, can_edit, _ = _resolve_client_scope(request.user)
    if not can_edit or manager is None:
        return HttpResponseForbidden("Only Managers can create Job Requirements.")

    form = JobRequirementForm(request.POST)
    if form.is_valid():
        job = form.save(commit=False)
        job.assigned_manager = manager
        job.save()
        AuditLog.objects.create(
            actor=request.user,
            action="CREATE_JOB_REQUIREMENT",
            entity_type="JobRequirement",
            entity_id=str(job.id),
            changes_json={"job_code": job.job_code, "title": job.title, "openings": job.openings},
            ip_address=request.META.get("REMOTE_ADDR"),
        )
        messages.success(request, f"Created job requirement {job.job_code} — {job.title}.")
    else:
        messages.error(request, "Could not create job requirement. Ensure the Job Code is unique and all fields are valid.")
    return redirect("clients:active_jobs")


@login_required
def client_new_page(request):
    manager, can_edit, _ = _resolve_client_scope(request.user)
    if not can_edit or manager is None:
        return HttpResponseForbidden("Only Managers and Super Admin can add Client Master records.")

    db_industries = list(Client.objects.values_list("industry", flat=True).distinct())
    default_industries = [label for _, label in Client.Industry.choices]
    available_industries = sorted(set(db_industries + default_industries))

    return render(
        request,
        "clients/client_new.html",
        {
            "manager": manager,
            "industries": [(i, i) for i in available_industries],
            "statuses": Client.Status.choices,
        },
    )
