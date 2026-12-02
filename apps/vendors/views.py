from django.contrib import messages
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404, redirect, render
from django.views.decorators.http import require_POST

from apps.accounts.models import Role
from apps.accounts.permissions import role_required
from apps.candidates.models import Candidate
from apps.core.models import AuditLog
from apps.vendors.models import Vendor


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
def vendor_onboarding(request):
    q = (request.GET.get("q") or "").strip()
    status_filter = (request.GET.get("status") or "").strip()

    qs = Vendor.objects.annotate(
        total_sourced=Count("candidates"),
        selected_count=Count(
            "candidates",
            filter=Q(candidates__status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]),
        ),
        joined_count=Count("candidates", filter=Q(candidates__status=Candidate.Status.JOINED)),
    )
    if q:
        qs = qs.filter(Q(name__icontains=q) | Q(contact_person__icontains=q) | Q(email__icontains=q))
    if status_filter in {Vendor.Status.ACTIVE, Vendor.Status.INACTIVE}:
        qs = qs.filter(status=status_filter)

    vendors = list(qs.order_by("name"))
    return render(
        request,
        "vendors/vendor_onboarding.html",
        {
            "vendors": vendors,
            "statuses": Vendor.Status.choices,
            "total_vendors": len(vendors),
            "active_vendors": sum(1 for v in vendors if v.status == Vendor.Status.ACTIVE),
            "filters": {"q": q, "status": status_filter},
        },
    )


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
@require_POST
def vendor_create(request):
    name = (request.POST.get("name") or "").strip()
    contact_person = (request.POST.get("contact_person") or "").strip()
    phone = (request.POST.get("phone") or "").strip()
    email = (request.POST.get("email") or "").strip()
    status = request.POST.get("status") or Vendor.Status.ACTIVE

    if not name:
        messages.error(request, "Vendor name is required.")
        return redirect("vendors:onboarding")

    if Vendor.objects.filter(name__iexact=name).exists():
        messages.error(request, f"Vendor '{name}' is already onboarded.")
        return redirect("vendors:onboarding")

    vendor = Vendor.objects.create(
        name=name,
        contact_person=contact_person,
        phone=phone,
        email=email,
        status=status,
    )
    AuditLog.objects.create(
        actor=request.user,
        action="ONBOARD_VENDOR",
        entity_type="Vendor",
        entity_id=str(vendor.id),
        changes_json={"name": vendor.name, "contact_person": vendor.contact_person},
        ip_address=request.META.get("REMOTE_ADDR"),
    )
    messages.success(request, f"Onboarded vendor '{vendor.name}' successfully.")
    return redirect("vendors:onboarding")


@role_required(Role.Code.MANAGER, Role.Code.SUPER_ADMIN)
@require_POST
def vendor_toggle_status(request, vendor_id):
    vendor = get_object_or_404(Vendor, pk=vendor_id)
    vendor.status = Vendor.Status.INACTIVE if vendor.status == Vendor.Status.ACTIVE else Vendor.Status.ACTIVE
    vendor.save(update_fields=["status", "updated_at"])
    messages.info(request, f"Vendor '{vendor.name}' is now {vendor.get_status_display()}.")
    return redirect("vendors:onboarding")
