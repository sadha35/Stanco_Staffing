from django.urls import path
from apps.dashboards import admin_views, business_head_views, views

app_name = "dashboards"

urlpatterns = [
    path("", views.landing_page, name="landing"),
    path("home/", views.home_redirect, name="home"),
    path("overview/", admin_views.admin_overall_selections, name="admin_overview"),
    path("teams/onboard/", admin_views.onboard_team, name="onboard_team"),
    path("business-head/", business_head_views.business_head_dashboard, name="business_head"),
    path("manager/", views.manager_dashboard, name="manager"),
    path("manager/reports/<int:report_id>/verify/", views.verify_daily_report, name="verify_report"),
    path("manager/targets/assign/", views.assign_member_target, name="assign_target"),
    path("recruiter/", views.recruiter_placeholder, name="recruiter"),
]
