from django.core.management.base import BaseCommand
from django.db import transaction

from apps.accounts.models import Manager, Role, Team, TeamMember, User
from apps.candidates.models import Candidate, SourcingRecord
from apps.clients.models import Client, JobRequirement, RecruitmentTarget
from apps.core.models import Attachment, AuditLog, Notification
from apps.interviews.models import Interview
from apps.reports.models import DailyReport, ReportApproval
from apps.vendors.models import Vendor


REAL_TEAM_MEMBERS = [
    ("Prakash R", "prakash.r@stancosolutions.com", "REC-001"),
    ("Balaji S", "balaji.s@stancosolutions.com", "REC-002"),
    ("Ramkumar R", "ramkumar.r@stancosolutions.com", "REC-003"),
    ("Shankar", "shankar@stancosolutions.com", "REC-004"),
    ("Dhakshnamoorthy M", "dhakshnamoorthy.m@stancosolutions.com", "REC-005"),
    ("Sivanathan", "sivanathan@stancosolutions.com", "REC-006"),
    ("Laxmi Thapa", "laxmi.thapa@stancosolutions.com", "REC-007"),
    ("Augusty Pandey", "augusty.pandey@stancosolutions.com", "REC-008"),
]

REAL_VENDORS = [
    "Ragubathi",
    "Sathiya",
]

# (Client Name, Industry, Location, Active Count, Current Requirement, Designation, Salary, GS/NAPS Benefit/Scheme, Status)
REAL_CLIENTS = [
    ("Zebronics", "Electronics Manufacturing Industry", "Vilangattupakkam, Chennai", 43, 0, "Helper", "16000/-", "GS", Client.Status.ACTIVE),
    ("TVS SBL", "Automotive Manufacturing Industry - Madurai", "Madurai", 32, 30, "Production Trainee", "17000/- (Inc 2hrs OT)", "GS", Client.Status.ACTIVE),
    ("Intergrow", "FMCG Product Industry", "Kerala", 4, 25, "Machine Operator / Helper", "15,000/- to 16,800/-", "GS", Client.Status.ACTIVE),
    ("Emerald", "Jewel Industry - Coimbatore", "Coimbatore", 53, 100, "Production Trainee", "16,000/- (Inc DBT & Att. Bonus)", "NAPS", Client.Status.ACTIVE),
    ("Godrej", "Consumer Product Industry", "Thiruporur, Chennai", 76, 60, "Production Helper", "15,000/- NTH", "GS", Client.Status.ACTIVE),
    ("RV Forms", "Automobile Industry", "Guindy, Chennai", 2, 5, "VMC Machine Operator", "Fresher 17,000/- (Experienced salary negotiable)", "GS", Client.Status.ACTIVE),
    ("ASM Technologies", "Automobile Industry", "Sriperambudur, Chennai", 7, 0, "VMC Machine Operator", "Fresher 17,000/- (Experienced salary negotiable)", "GS", Client.Status.ACTIVE),
    ("JM Frictech", "Automotive Manufacturing Industry", "Sriperambudur, Chennai", 0, 50, "Machine Operator / Helper", "20500", "GS", Client.Status.ACTIVE),
    ("GE Tek", "Electronic Manufacturing Industry", "Oragadam, Chennai", 46, 20, "Assembly, Quality, Production, Soldering, Testing", "17000 - 23000 /- NTH", "GS", Client.Status.ACTIVE),
    ("Integra", "Automotive Manufacturing Industry", "Coimbatore", 6, 20, "Machine Operator / Assembly / Quality / Production", "16000/-", "GS", Client.Status.ACTIVE),
    ("Amrutanjan", "Pharma Industry", "Thiruporur, Chennai", 12, 6, "Production Helpers", "15336 /- (Gross)", "GS", Client.Status.ACTIVE),
    ("Cape Electric", "Electrical & Industrial", "Tharamani, Chennai", 0, 5, "Site Technician", "19000/- NTH", "GS", Client.Status.ACTIVE),
    ("Udaan", "FMCG Sales & Marketing", "Chennai", 96, 5, "Marketing Manager", "22000/- NTH", "GS - one time service Fee", Client.Status.ACTIVE),
    ("Clarion", "FMCG Product Industry", "Thiruporur, Chennai", 0, 7, "Production Assistant, Safety Officer, Tube Technician, Engg Operator", "Skill based salary", "GS", Client.Status.ACTIVE),
    ("GRB", "FMCG and Food Processing", "Hosur", 2, 5, "Store, Production and Maintenance", "Skill based salary", "GS", Client.Status.ACTIVE),
    ("TRANS ACNR", "HVAC & Refrigeration Equipment Manufacturing Industry", "Karur, Coimbatore, Bangalore, Hyderabad", 1, 50, "A/c Technician", "15000 NTH", "GS", Client.Status.ACTIVE),
    ("Gestamp Automotive Pvt Ltd", "Automotive & EV / Auto Components Manufacturing", "Pillaipakkam", 0, 200, "Production Trainee", "18000 to 19000", "GS", Client.Status.ACTIVE),
    ("HL Mando", "Automotive Industry", "Pillaipakkam", 0, 300, "Production Trainee", "17500 to 19500", "GS", Client.Status.ACTIVE),
]


class Command(BaseCommand):
    help = "Wipe all testing/demo data and load real active Stanco Solutions Clients, Team Members, and Vendors."

    def add_arguments(self, parser):
        parser.add_argument(
            "--if-empty",
            action="store_true",
            help="Only seed data when no clients or users exist yet (safe for production redeploys).",
        )

    @transaction.atomic
    def handle(self, *args, **options):
        if options.get("if_empty") and User.objects.exists() and Client.objects.exists():
            self.stdout.write(self.style.NOTICE("Database already populated; skipping live Stanco seed."))
            return

        # 1. Wipe all testing operational & master records
        ReportApproval.objects.all().delete()
        DailyReport.objects.all().delete()
        Interview.objects.all().delete()
        SourcingRecord.objects.all().delete()
        Candidate.objects.all().delete()
        RecruitmentTarget.objects.all().delete()
        JobRequirement.objects.all().delete()
        Client.objects.all().delete()
        Vendor.objects.all().delete()
        Notification.objects.all().delete()
        Attachment.objects.all().delete()
        AuditLog.objects.all().delete()
        TeamMember.objects.all().delete()
        Team.objects.all().delete()

        # Remove old demo Managers & Recruiters, preserving Super Admin & any user-created Business Head accounts
        keep_emails = {"admin@stancosolutions.com", "manager@stancosolutions.com"}
        bh_emails = set(
            User.objects.filter(role__code=Role.Code.BUSINESS_HEAD).values_list("email", flat=True)
        )
        keep_emails |= bh_emails
        Manager.objects.exclude(user__email="manager@stancosolutions.com").delete()
        User.objects.exclude(email__in=keep_emails).delete()

        # 2. Ensure core roles exist
        role_admin, _ = Role.objects.get_or_create(code=Role.Code.SUPER_ADMIN, defaults={"name": "Super Admin"})
        Role.objects.get_or_create(code=Role.Code.BUSINESS_HEAD, defaults={"name": "Stanco Business Head"})
        role_manager, _ = Role.objects.get_or_create(code=Role.Code.MANAGER, defaults={"name": "Manager"})
        role_recruiter, _ = Role.objects.get_or_create(code=Role.Code.RECRUITER, defaults={"name": "Team Member / Recruiter"})

        # 3. Ensure Super Admin & Manager Sadhasiva exist
        admin_user, created = User.objects.get_or_create(
            email="admin@stancosolutions.com",
            defaults={"full_name": "Stanco Super Admin", "role": role_admin, "is_staff": True, "is_superuser": True},
        )
        if created:
            admin_user.set_password("Stanco@123")
            admin_user.save()

        mgr_user, created = User.objects.get_or_create(
            email="manager@stancosolutions.com",
            defaults={"full_name": "Sadhasiva", "phone": "9840100001", "role": role_manager},
        )
        if created:
            mgr_user.set_password("Stanco@123")
            mgr_user.save()

        manager, _ = Manager.objects.get_or_create(
            user=mgr_user,
            defaults={"employee_code": "MGR-001", "department": "General Staffing"},
        )

        # 4. Create Active General Staffing Team
        team = Team.objects.create(
            name="Stanco General Staffing",
            category=Team.Category.GENERAL_STAFFING,
            manager=manager,
            lead_user=mgr_user,
            lead_role=Team.LeadRole.MANAGER,
            is_active=True,
        )

        # 5. Create all 8 Real Team Member Logins
        for full_name, email, emp_code in REAL_TEAM_MEMBERS:
            u = User.objects.create_user(
                email=email,
                password="Stanco@123",
                full_name=full_name,
                role=role_recruiter,
            )
            TeamMember.objects.create(
                user=u,
                manager=manager,
                team=team,
                employee_code=emp_code,
                is_active=True,
            )

        # 6. Create Real Vendors
        for vendor_name in REAL_VENDORS:
            Vendor.objects.create(name=vendor_name, status=Vendor.Status.ACTIVE)

        # 7. Create all 18 Real Clients & Active Job Requirements (where Current Requirement > 0)
        job_counter = 101
        for name, industry, location, active_cnt, curr_req, designation, salary, scheme, status in REAL_CLIENTS:
            client_obj = Client.objects.create(
                manager=manager,
                name=name,
                industry=industry,
                location=location,
                active_count=active_cnt,
                current_requirement=curr_req,
                designation=designation,
                salary=salary,
                employee_benefits=scheme,
                status=status,
            )
            if curr_req > 0:
                JobRequirement.objects.create(
                    client=client_obj,
                    job_code=f"JOB-{job_counter}",
                    title=designation,
                    location=location,
                    openings=curr_req,
                    status=JobRequirement.Status.OPEN,
                    assigned_manager=manager,
                )
                job_counter += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Loaded live Stanco data: {Client.objects.count()} clients, "
                f"{JobRequirement.objects.count()} active job requirements, "
                f"{TeamMember.objects.count()} team members, {Vendor.objects.count()} vendors. "
                f"All testing data removed!"
            )
        )
