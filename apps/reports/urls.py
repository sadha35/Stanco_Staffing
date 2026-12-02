from django.urls import path
from apps.reports import views

app_name = "reports"

urlpatterns = [
    path("", views.daily_reports_dashboard, name="daily_reports"),
    path("<int:report_id>/verify/", views.verify_report, name="verify_report"),
    path("my-daily/", views.recruiter_daily_reports, name="recruiter_daily"),
]
