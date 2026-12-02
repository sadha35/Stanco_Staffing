from django.contrib import admin
from apps.clients.models import Client, JobRequirement, RecruitmentTarget

admin.site.register(Client)
admin.site.register(JobRequirement)
admin.site.register(RecruitmentTarget)
