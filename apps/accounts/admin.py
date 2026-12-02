from django.contrib import admin
from apps.accounts.models import Manager, Role, Team, TeamMember, User

admin.site.register(Role)
admin.site.register(User)
admin.site.register(Manager)
admin.site.register(Team)
admin.site.register(TeamMember)
