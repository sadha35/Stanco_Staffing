from apps.core.models import Notification


def global_ui_context(request):
    unread_count = 0
    recent_notifications = []
    if request.user.is_authenticated:
        qs = Notification.objects.filter(recipient=request.user).order_by("is_read", "-created_at")
        unread_count = qs.filter(is_read=False).count()
        recent_notifications = list(qs[:8])
    return {
        "COMPANY_NAME": "STANCO SOLUTIONS",
        "unread_notifications_count": unread_count,
        "recent_notifications": recent_notifications,
    }
