from django.urls import path
from apps.accounts.views import (
    StaffLoginView,
    StaffLogoutView,
    assign_employee_manager,
    mark_notifications_read,
    user_create,
    user_delete,
    user_management,
    user_update,
)

app_name = "accounts"

urlpatterns = [
    path("login/", StaffLoginView.as_view(), name="login"),
    path("logout/", StaffLogoutView.as_view(), name="logout"),
    path("notifications/read/", mark_notifications_read, name="mark_notifications_read"),
    path("users/", user_management, name="user_management"),
    path("users/create/", user_create, name="user_create"),
    path("users/<int:user_id>/update/", user_update, name="user_update"),
    path("users/<int:user_id>/delete/", user_delete, name="user_delete"),
    path("users/employees/<int:member_id>/assign-manager/", assign_employee_manager, name="assign_employee_manager"),
]
