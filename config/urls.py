from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path("admin/", admin.site.urls),
    path("accounts/", include("apps.accounts.urls")),
    path("clients/", include("apps.clients.urls")),
    path("vendors/", include("apps.vendors.urls")),
    path("reports/", include("apps.reports.urls")),
    path("", include("apps.dashboards.urls")),
]
