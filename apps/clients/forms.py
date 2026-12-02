from django import forms
from apps.clients.models import Client, JobRequirement


class ClientMasterForm(forms.ModelForm):
    class Meta:
        model = Client
        fields = [
            "name",
            "industry",
            "location",
            "active_count",
            "current_requirement",
            "designation",
            "salary",
            "status",
        ]
        widgets = {
            "name": forms.TextInput(attrs={"placeholder": "e.g. Apex Manufacturing Pvt Ltd", "required": True}),
            "location": forms.TextInput(attrs={"placeholder": "e.g. Chennai", "required": True}),
            "active_count": forms.NumberInput(attrs={"min": 0}),
            "current_requirement": forms.NumberInput(attrs={"min": 0}),
            "designation": forms.TextInput(attrs={"placeholder": "e.g. Warehouse Associate", "required": True}),
            "salary": forms.TextInput(attrs={"placeholder": "e.g. ₹25,000 - ₹35,000 / mo", "required": True}),
        }


class JobRequirementForm(forms.ModelForm):
    class Meta:
        model = JobRequirement
        fields = ["client", "job_code", "title", "location", "openings", "status"]
        widgets = {
            "job_code": forms.TextInput(attrs={"placeholder": "e.g. JOB-104", "required": True}),
            "title": forms.TextInput(attrs={"placeholder": "e.g. Shift Supervisor", "required": True}),
            "location": forms.TextInput(attrs={"placeholder": "e.g. Chennai", "required": True}),
            "openings": forms.NumberInput(attrs={"min": 1}),
        }
