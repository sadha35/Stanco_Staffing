from django.urls import path
from apps.vendors import views

app_name = "vendors"

urlpatterns = [
    path("", views.vendor_onboarding, name="onboarding"),
    path("create/", views.vendor_create, name="create"),
    path("<int:vendor_id>/toggle/", views.vendor_toggle_status, name="toggle"),
]
