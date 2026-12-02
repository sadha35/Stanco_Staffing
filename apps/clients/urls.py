from django.urls import path
from apps.clients import views

app_name = "clients"

urlpatterns = [
    path("", views.client_master_list, name="master"),
    path("new/", views.client_new_page, name="new"),
    path("create/", views.client_create, name="create"),
    path("<int:client_id>/update/", views.client_update, name="update"),
    path("<int:client_id>/delete/", views.client_delete, name="delete"),
    path("jobs/", views.active_job_requirements, name="active_jobs"),
    path("jobs/create/", views.job_requirement_create, name="job_create"),
]
