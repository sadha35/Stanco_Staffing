from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone

from apps.accounts.models import Manager, Role, Team, TeamMember, User
from apps.candidates.models import Candidate, SourcingRecord
from apps.clients.models import Client, JobRequirement, RecruitmentTarget
from apps.core.models import Notification
from apps.interviews.models import Interview
from apps.reports.models import DailyReport, ReportApproval
from apps.vendors.models import Vendor


class Command(BaseCommand):
    help = "Seed Stanco Solutions realistic staffing data across 2 managers and 10 clients (idempotent)."

    def handle(self, *args, **options):
        today = timezone.localdate()
        week_start = today - timedelta(days=today.weekday())

        # 1. Roles
        role_admin, _ = Role.objects.get_or_create(code=Role.Code.SUPER_ADMIN, defaults={"name": "Super Admin"})
        role_bh, _ = Role.objects.get_or_create(code=Role.Code.BUSINESS_HEAD, defaults={"name": "Stanco Business Head"})
        role_manager, _ = Role.objects.get_or_create(code=Role.Code.MANAGER, defaults={"name": "Manager"})
        role_recruiter, _ = Role.objects.get_or_create(code=Role.Code.RECRUITER, defaults={"name": "Team Member / Recruiter"})

        # 2. Super Admin & Manager A (Sadhasiva) + Manager B (Arjun Mehta)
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
            defaults={"employee_code": "MGR-001", "department": "General Staffing — South"},
        )
        team_a, _ = Team.objects.update_or_create(
            name="Stanco Core Staffing",
            defaults={"manager": manager, "category": Team.Category.GENERAL_STAFFING},
        )

        mgr_b_user, created = User.objects.get_or_create(
            email="arjun.manager@stancosolutions.com",
            defaults={"full_name": "Arjun Mehta", "phone": "9840100002", "role": role_manager},
        )
        if created:
            mgr_b_user.set_password("Stanco@123")
            mgr_b_user.save()

        manager_b, _ = Manager.objects.get_or_create(
            user=mgr_b_user,
            defaults={"employee_code": "MGR-002", "department": "Enterprise Operations — West & North"},
        )
        team_b, _ = Team.objects.update_or_create(
            name="Stanco Enterprise Staffing",
            defaults={"manager": manager_b, "category": Team.Category.GENERAL_STAFFING},
        )
        # Clean up legacy vertical teams and ensure mandatory General Staffing category
        for legacy_name in ("Stanco IT Hiring", "Stanco Non-IT Operations", "Stanco PEM Non-IT"):
            legacy = Team.objects.filter(name=legacy_name).first()
            if legacy:
                fallback = team_b if legacy.manager_id == manager_b.id else team_a
                TeamMember.objects.filter(team=legacy).update(team=fallback)
                legacy.delete()
        Team.objects.exclude(category=Team.Category.GENERAL_STAFFING).update(
            category=Team.Category.GENERAL_STAFFING
        )

        # 3. 6 Team Members under Manager A (from Stanco Weekly Hiring Review)
        recruiter_specs = [
            ("Prakash", "prakash@stancosolutions.com", "REC-001", 14, 9, 4, 3),
            ("Balaji", "balaji@stancosolutions.com", "REC-002", 12, 8, 3, 2),
            ("Ram", "ram@stancosolutions.com", "REC-003", 10, 6, 3, 2),
            ("Shankar", "shankar@stancosolutions.com", "REC-004", 11, 7, 2, 1),
            ("Dhakshnamoorthy", "dhakshnamoorthy@stancosolutions.com", "REC-005", 9, 6, 2, 2),
            ("Sivanathan", "sivanathan@stancosolutions.com", "REC-006", 8, 5, 2, 1),
        ]
        members = {}
        for name, email, emp_code, *_ in recruiter_specs:
            u, created = User.objects.get_or_create(
                email=email,
                defaults={"full_name": name, "role": role_recruiter},
            )
            if created:
                u.set_password("Stanco@123")
                u.save()
            tm, _ = TeamMember.objects.get_or_create(
                user=u,
                defaults={"manager": manager, "team": team_a, "employee_code": emp_code},
            )
            members[name] = tm

        # Reporting Employee under Manager B (Arjun Mehta)
        priya_user, created = User.objects.get_or_create(
            email="priya.nair@stancosolutions.com",
            defaults={"full_name": "Priya Nair", "role": role_recruiter},
        )
        if created:
            priya_user.set_password("Stanco@123")
            priya_user.save()
        TeamMember.objects.get_or_create(
            user=priya_user,
            defaults={"manager": manager_b, "team": team_b, "employee_code": "REC-007"},
        )

        # 4. 10 Realistic Client Master Records (6 under Manager A, 4 under Manager B)
        client_specs_a = [
            ("Apex Manufacturing Pvt Ltd", Client.Industry.MANUFACTURING, "Chennai", 48, 10, "Production Supervisor", "₹28,000 - ₹36,000 / mo", Client.Status.URGENT_HIRING, "Karthik R", "hr@apexmfg.in"),
            ("Metro Logistics India", Client.Industry.LOGISTICS, "Sriperumbudur", 62, 8, "Warehouse Associate", "₹18,000 - ₹24,000 / mo", Client.Status.ACTIVE, "Priya S", "talent@metrologistics.in"),
            ("Southern Retail Corp", Client.Industry.RETAIL, "Coimbatore", 35, 7, "Store Operations Associate", "₹20,000 - ₹26,000 / mo", Client.Status.ACTIVE, "Arun Kumar", "hiring@southernretail.in"),
            ("Vanguard Auto Components", Client.Industry.MANUFACTURING, "Hosur", 54, 12, "CNC Machine Operator", "₹22,000 - ₹30,000 / mo", Client.Status.URGENT_HIRING, "Senthil V", "ops@vanguardauto.in"),
            ("MedCare Diagnostics", Client.Industry.HEALTHCARE, "Chennai", 29, 0, "Lab Technician", "₹24,000 - ₹32,000 / mo", Client.Status.ON_HOLD, "Dr. Meenakshi", "careers@medcare.in"),
            ("FinTrust Capital Services", Client.Industry.BFSI, "Madurai", 18, 4, "Field Sales Executive", "₹25,000 - ₹35,000 / mo", Client.Status.ACTIVE, "Raghavendra", "hr@fintrust.in"),
        ]
        client_specs_b = [
            ("CloudPeak Technologies", Client.Industry.IT_SOFTWARE, "Bengaluru", 40, 6, "Java Developer", "₹8.5 LPA - ₹12.0 LPA", Client.Status.URGENT_HIRING, "Neha Verma", "jobs@cloudpeak.io"),
            ("Western Freight Express", Client.Industry.LOGISTICS, "Pune", 75, 15, "Shift Supervisor", "₹30,000 - ₹40,000 / mo", Client.Status.ACTIVE, "Rohit Deshmukh", "staffing@westernfreight.in"),
            ("BuildRight Infra Projects", Client.Industry.CONSTRUCTION, "Hyderabad", 44, 5, "Site Safety Engineer", "₹5.5 LPA - ₹7.0 LPA", Client.Status.ACTIVE, "Vikram Reddy", "hr@buildright.in"),
            ("NovaHealth Pharma", Client.Industry.HEALTHCARE, "Mumbai", 22, 0, "Quality Assurance Analyst", "₹4.8 LPA", Client.Status.CLOSED, "Anjali Joshi", "talent@novahealth.in"),
        ]

        clients_a = []
        for name, industry, loc, active_cnt, curr_req, desig, sal, status, contact, email in client_specs_a:
            c, _ = Client.objects.update_or_create(
                name=name,
                defaults={
                    "manager": manager,
                    "industry": industry,
                    "location": loc,
                    "active_count": active_cnt,
                    "current_requirement": curr_req,
                    "designation": desig,
                    "salary": sal,
                    "status": status,
                    "contact_person": contact,
                    "email": email,
                },
            )
            clients_a.append(c)

        for name, industry, loc, active_cnt, curr_req, desig, sal, status, contact, email in client_specs_b:
            Client.objects.update_or_create(
                name=name,
                defaults={
                    "manager": manager_b,
                    "industry": industry,
                    "location": loc,
                    "active_count": active_cnt,
                    "current_requirement": curr_req,
                    "designation": desig,
                    "salary": sal,
                    "status": status,
                    "contact_person": contact,
                    "email": email,
                },
            )

        # 5. Job Requirements for Manager A (Total Requirement = 25 for Weekly Hiring Review)
        jobs = [
            JobRequirement.objects.get_or_create(
                job_code="JOB-101",
                defaults={"client": clients_a[0], "title": "Production Supervisor", "location": "Chennai", "openings": 10, "assigned_manager": manager},
            )[0],
            JobRequirement.objects.get_or_create(
                job_code="JOB-102",
                defaults={"client": clients_a[1], "title": "Warehouse Executive", "location": "Sriperumbudur", "openings": 8, "assigned_manager": manager},
            )[0],
            JobRequirement.objects.get_or_create(
                job_code="JOB-103",
                defaults={"client": clients_a[2], "title": "Store Operations Associate", "location": "Coimbatore", "openings": 7, "assigned_manager": manager},
            )[0],
        ]

        # 6. Vendors
        v1, _ = Vendor.objects.get_or_create(
            name="TalentBridge Consultants",
            defaults={"contact_person": "Suresh M", "phone": "9840200011", "email": "suresh@talentbridge.in"},
        )
        v2, _ = Vendor.objects.get_or_create(
            name="QuickHire Manpower",
            defaults={"contact_person": "Meena K", "phone": "9840200022", "email": "meena@quickhire.in"},
        )
        vendors = [v1, v2]

        # 7. Targets for Manager A's team members
        for name, _, _, _, _, _, _ in recruiter_specs:
            RecruitmentTarget.objects.update_or_create(
                team_member=members[name],
                period_type=RecruitmentTarget.PeriodType.DAILY,
                target_date=today,
                defaults={"manager": manager, "sourcing_target": 10, "interview_target": 6, "selection_target": 2},
            )
            RecruitmentTarget.objects.update_or_create(
                team_member=members[name],
                period_type=RecruitmentTarget.PeriodType.WEEKLY,
                target_date=week_start,
                defaults={"manager": manager, "sourcing_target": 12, "interview_target": 8, "selection_target": 3},
            )

        # 8. Seed candidates & interviews if none exist yet
        if Candidate.objects.count() == 0:
            sources = [
                Candidate.SourceType.JOB_PORTAL,
                Candidate.SourceType.DIRECT,
                Candidate.SourceType.REFERRAL,
                Candidate.SourceType.VENDOR,
                Candidate.SourceType.WALK_IN,
                Candidate.SourceType.SOCIAL_MEDIA,
            ]
            cand_counter = 1
            for r_idx, (name, _, _, cv_count, iv_count, sel_count, join_count) in enumerate(recruiter_specs):
                tm = members[name]
                for i in range(cv_count):
                    day_offset = i % max((today - week_start).days + 1, 1)
                    s_date = week_start + timedelta(days=day_offset)
                    job = jobs[(r_idx + i) % len(jobs)]
                    src = sources[(r_idx + i) % len(sources)]
                    vendor = vendors[i % len(vendors)] if src == Candidate.SourceType.VENDOR else None

                    if i < join_count:
                        status = Candidate.Status.JOINED
                        joined_dt = s_date
                    elif i < sel_count:
                        status = Candidate.Status.SELECTED
                        joined_dt = None
                    elif i < iv_count:
                        status = Candidate.Status.INTERVIEW_SCHEDULED
                        joined_dt = None
                    else:
                        status = Candidate.Status.SOURCED
                        joined_dt = None

                    cand = Candidate.objects.create(
                        full_name=f"Candidate {name[:3].upper()}-{cand_counter:02d}",
                        mobile=f"98{r_idx}{cand_counter:07d}"[:10],
                        email=f"candidate{cand_counter}@example.com",
                        job_requirement=job,
                        client=job.client,
                        work_location=job.location,
                        experience_years=round(1.5 + (i % 5) * 0.8, 1),
                        qualification="B.E / Graduate",
                        source_type=src,
                        vendor=vendor,
                        recruiter=tm,
                        status=status,
                        sourcing_date=s_date,
                        joined_date=joined_dt,
                        remarks="Sourced during weekly hiring drive.",
                    )
                    SourcingRecord.objects.create(
                        candidate=cand,
                        recruiter=tm,
                        vendor=vendor,
                        job_requirement=job,
                        source_type=src,
                        sourced_at=s_date,
                        stage=status,
                    )

                    if i < iv_count:
                        iv_dt = timezone.make_aware(
                            timezone.datetime.combine(s_date, timezone.datetime.min.time())
                        ) + timedelta(hours=10 + (i % 6))
                        iv_result = (
                            Interview.Result.SELECTED
                            if status in (Candidate.Status.SELECTED, Candidate.Status.JOINED)
                            else Interview.Result.PENDING
                        )
                        iv_status = (
                            Interview.Status.COMPLETED
                            if iv_result == Interview.Result.SELECTED
                            else Interview.Status.SCHEDULED
                        )
                        Interview.objects.create(
                            candidate=cand,
                            client=job.client,
                            job_requirement=job,
                            scheduled_by=tm,
                            interview_at=iv_dt,
                            mode=Interview.Mode.IN_PERSON if i % 2 == 0 else Interview.Mode.VIDEO,
                            location=job.location,
                            interviewer_name=job.client.contact_person or "Hiring Panel",
                            status=iv_status,
                            result=iv_result,
                        )
                    cand_counter += 1

        # 9. Seed Daily Reports for Manager Verification Queue
        report_statuses = [
            ("Prakash", DailyReport.Status.PENDING),
            ("Balaji", DailyReport.Status.PENDING),
            ("Ram", DailyReport.Status.APPROVED),
            ("Shankar", DailyReport.Status.APPROVED),
            ("Dhakshnamoorthy", DailyReport.Status.RETURNED),
            ("Sivanathan", DailyReport.Status.PENDING),
        ]
        for name, rep_status in report_statuses:
            tm = members[name]
            tm_cands = Candidate.objects.filter(recruiter=tm)
            total_s = tm_cands.count()
            vendor_s = tm_cands.filter(source_type=Candidate.SourceType.VENDOR).count()
            direct_s = total_s - vendor_s
            iv_s = Interview.objects.filter(scheduled_by=tm).count()
            sel_s = tm_cands.filter(status__in=[Candidate.Status.SELECTED, Candidate.Status.JOINED]).count()
            join_s = tm_cands.filter(status=Candidate.Status.JOINED).count()
            target_val = 10
            ach = round((total_s / target_val) * 100, 2) if target_val else 0

            rep, created = DailyReport.objects.get_or_create(
                recruiter=tm,
                report_date=today,
                defaults={
                    "manager": manager,
                    "total_sourced": total_s,
                    "direct_sourced": direct_s,
                    "vendor_sourced": vendor_s,
                    "interviews_scheduled": iv_s,
                    "selected": sel_s,
                    "rejected": 0,
                    "pending": max(iv_s - sel_s, 0),
                    "joined": join_s,
                    "daily_target": target_val,
                    "achievement_pct": ach,
                    "status": rep_status,
                    "is_locked": rep_status == DailyReport.Status.APPROVED,
                    "submitted_at": timezone.now(),
                    "verified_at": timezone.now() if rep_status in (DailyReport.Status.APPROVED, DailyReport.Status.RETURNED) else None,
                    "remarks": f"Daily recruitment summary submitted by {name}.",
                    "manager_remarks": "Please verify vendor candidate contact numbers." if rep_status == DailyReport.Status.RETURNED else "",
                },
            )
            if created:
                ReportApproval.objects.create(
                    daily_report=rep,
                    action=ReportApproval.Action.SUBMITTED,
                    actor=tm.user,
                    remarks="Submitted daily report for verification.",
                )
                if rep_status == DailyReport.Status.PENDING:
                    Notification.objects.create(
                        recipient=mgr_user,
                        title=f"Daily Report Pending: {name}",
                        message=f"{name} submitted a daily report ({total_s} CVs sourced, {iv_s} interviews).",
                        category=Notification.Category.REPORT,
                        link_url="/manager/",
                    )

        self.stdout.write(self.style.SUCCESS("Seeded Stanco Solutions data (2 Managers, 7 Employees, 10 Clients)!"))
