import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const REAL_TEAM_MEMBERS: Array<[string, string, string]> = [
  ["Prakash R", "prakash.r@stancosolutions.com", "REC-001"],
  ["Balaji S", "balaji.s@stancosolutions.com", "REC-002"],
  ["Ramkumar R", "ramkumar.r@stancosolutions.com", "REC-003"],
  ["Shankar", "shankar@stancosolutions.com", "REC-004"],
  ["Dhakshnamoorthy M", "dhakshnamoorthy.m@stancosolutions.com", "REC-005"],
  ["Sivanathan", "sivanathan@stancosolutions.com", "REC-006"],
  ["Laxmi Thapa", "laxmi.thapa@stancosolutions.com", "REC-007"],
  ["Augusty Pandey", "augusty.pandey@stancosolutions.com", "REC-008"],
];

const REAL_VENDORS = ["Ragubathi", "Sathiya"];

const REAL_CLIENTS: Array<
  [string, string, string, number, number, string, string, string, string]
> = [
  ["Zebronics", "Electronics Manufacturing Industry", "Vilangattupakkam, Chennai", 43, 0, "Helper", "16000/-", "GS", "ACTIVE"],
  ["TVS SBL", "Automotive Manufacturing Industry - Madurai", "Madurai", 32, 30, "Production Trainee", "17000/- (Inc 2hrs OT)", "GS", "ACTIVE"],
  ["Intergrow", "FMCG Product Industry", "Kerala", 4, 25, "Machine Operator / Helper", "15,000/- to 16,800/-", "GS", "ACTIVE"],
  ["Emerald", "Jewel Industry - Coimbatore", "Coimbatore", 53, 100, "Production Trainee", "16,000/- (Inc DBT & Att. Bonus)", "NAPS", "ACTIVE"],
  ["Godrej", "Consumer Product Industry", "Thiruporur, Chennai", 76, 60, "Production Helper", "15,000/- NTH", "GS", "ACTIVE"],
  ["RV Forms", "Automobile Industry", "Guindy, Chennai", 2, 5, "VMC Machine Operator", "Fresher 17,000/- (Experienced salary negotiable)", "GS", "ACTIVE"],
  ["ASM Technologies", "Automobile Industry", "Sriperambudur, Chennai", 7, 0, "VMC Machine Operator", "Fresher 17,000/- (Experienced salary negotiable)", "GS", "ACTIVE"],
  ["JM Frictech", "Automotive Manufacturing Industry", "Sriperambudur, Chennai", 0, 50, "Machine Operator / Helper", "20500", "GS", "ACTIVE"],
  ["GE Tek", "Electronic Manufacturing Industry", "Oragadam, Chennai", 46, 20, "Assembly, Quality, Production, Soldering, Testing", "17000 - 23000 /- NTH", "GS", "ACTIVE"],
  ["Integra", "Automotive Manufacturing Industry", "Coimbatore", 6, 20, "Machine Operator / Assembly / Quality / Production", "16000/-", "GS", "ACTIVE"],
  ["Amrutanjan", "Pharma Industry", "Thiruporur, Chennai", 12, 6, "Production Helpers", "15336 /- (Gross)", "GS", "ACTIVE"],
  ["Cape Electric", "Electrical & Industrial", "Tharamani, Chennai", 0, 5, "Site Technician", "19000/- NTH", "GS", "ACTIVE"],
  ["Udaan", "FMCG Sales & Marketing", "Chennai", 96, 5, "Marketing Manager", "22000/- NTH", "GS - one time service Fee", "ACTIVE"],
  ["Clarion", "FMCG Product Industry", "Thiruporur, Chennai", 0, 7, "Production Assistant, Safety Officer, Tube Technician, Engg Operator", "Skill based salary", "GS", "ACTIVE"],
  ["GRB", "FMCG and Food Processing", "Hosur", 2, 5, "Store, Production and Maintenance", "Skill based salary", "GS", "ACTIVE"],
  ["TRANS ACNR", "HVAC & Refrigeration Equipment Manufacturing Industry", "Karur, Coimbatore, Bangalore, Hyderabad", 1, 50, "A/c Technician", "15000 NTH", "GS", "ACTIVE"],
  ["Gestamp Automotive Pvt Ltd", "Automotive & EV / Auto Components Manufacturing", "Pillaipakkam", 0, 200, "Production Trainee", "18000 to 19000", "GS", "ACTIVE"],
  ["HL Mando", "Automotive Industry", "Pillaipakkam", 0, 300, "Production Trainee", "17500 to 19500", "GS", "ACTIVE"],
];

async function main() {
  const existingUsers = await prisma.user.count();
  const existingClients = await prisma.client.count();
  if (existingUsers > 0 && existingClients > 0) {
    console.log("Database already populated; skipping live STANCO seed.");
    return;
  }

  const org = await prisma.organization.upsert({
    where: { slug: "stanco-solutions" },
    update: {},
    create: {
      name: "STANCO Solutions",
      slug: "stanco-solutions",
      domain: "stancosolutions.com",
      isActive: true,
    },
  });

  const passwordHash = await bcrypt.hash("Stanco@123", 10);

  await prisma.user.upsert({
    where: { email: "admin@stancosolutions.com" },
    update: {},
    create: {
      organizationId: org.id,
      email: "admin@stancosolutions.com",
      passwordHash,
      fullName: "Stanco Super Admin",
      phone: "9840100000",
      role: "SUPER_ADMIN",
      isActive: true,
    },
  });

  await prisma.user.upsert({
    where: { email: "businesshead@stancosolutions.com" },
    update: {},
    create: {
      organizationId: org.id,
      email: "businesshead@stancosolutions.com",
      passwordHash,
      fullName: "Stanco Business Head",
      phone: "9840100002",
      role: "BUSINESS_HEAD",
      isActive: true,
    },
  });

  const managerUser = await prisma.user.upsert({
    where: { email: "manager@stancosolutions.com" },
    update: {},
    create: {
      organizationId: org.id,
      email: "manager@stancosolutions.com",
      passwordHash,
      fullName: "Sadhasiva",
      phone: "9840100001",
      role: "MANAGER",
      isActive: true,
    },
  });

  const manager = await prisma.manager.upsert({
    where: { userId: managerUser.id },
    update: {},
    create: {
      organizationId: org.id,
      userId: managerUser.id,
      employeeCode: "MGR-001",
      department: "General Staffing",
    },
  });

  const team = await prisma.team.upsert({
    where: { organizationId_name: { organizationId: org.id, name: "Stanco General Staffing" } },
    update: {},
    create: {
      organizationId: org.id,
      name: "Stanco General Staffing",
      category: "GENERAL_STAFFING",
      managerId: manager.id,
      leadUserId: managerUser.id,
      leadRole: "MANAGER",
      isActive: true,
    },
  });

  for (const [fullName, email, employeeCode] of REAL_TEAM_MEMBERS) {
    const user = await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        organizationId: org.id,
        email,
        passwordHash,
        fullName,
        role: "RECRUITER",
        isActive: true,
      },
    });
    await prisma.teamMember.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        organizationId: org.id,
        userId: user.id,
        managerId: manager.id,
        teamId: team.id,
        employeeCode,
        isActive: true,
      },
    });
  }

  for (const vendorName of REAL_VENDORS) {
    await prisma.vendor.upsert({
      where: { organizationId_name: { organizationId: org.id, name: vendorName } },
      update: {},
      create: {
        organizationId: org.id,
        name: vendorName,
        status: "ACTIVE",
      },
    });
  }

  let jobCounter = 101;
  for (const [
    name,
    industry,
    location,
    activeCount,
    currentRequirement,
    designation,
    salary,
    employeeBenefits,
    status,
  ] of REAL_CLIENTS) {
    const client = await prisma.client.create({
      data: {
        organizationId: org.id,
        managerId: manager.id,
        name,
        industry,
        location,
        activeCount,
        currentRequirement,
        designation,
        salary,
        employeeBenefits,
        status,
      },
    });

    if (currentRequirement > 0) {
      await prisma.jobRequirement.create({
        data: {
          organizationId: org.id,
          clientId: client.id,
          jobCode: `JOB-${jobCounter}`,
          title: designation,
          location,
          openings: currentRequirement,
          status: "OPEN",
          assignedManagerId: manager.id,
        },
      });
      jobCounter += 1;
    }
  }

  const counts = {
    clients: await prisma.client.count(),
    jobs: await prisma.jobRequirement.count(),
    members: await prisma.teamMember.count(),
    vendors: await prisma.vendor.count(),
  };
  console.log(
    `Seeded STANCO Solutions: ${counts.clients} clients, ${counts.jobs} active job requirements, ${counts.members} team members, ${counts.vendors} vendors.`
  );
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
