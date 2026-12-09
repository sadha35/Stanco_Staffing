import { PrismaClient } from "@prisma/client";
import fs from "fs/promises";
import path from "path";
import ExcelJS from "exceljs";
import { v4 as uuidv4 } from "uuid";

const prisma = new PrismaClient();

function fmtDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return fmtDate(d);
}

function getSunSatStart(): string {
  const d = new Date();
  d.setDate(d.getDate() - d.getDay());
  return fmtDate(d);
}

// 1x1 STANCO Navy/Gold sample PNG for JD poster & vendor MSA attachment
const SAMPLE_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000004000000040802000000269309290000001549444154789c631028408001ffcb054006600000004a52024964f04f7f0000000049454e44ae426082",
  "hex"
);

function buildSampleCvPdf(name: string, mobile: string, email: string, city: string, exp: string) {
  const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const lines = [
    name.toUpperCase(),
    `Email: ${email}`,
    `Mobile: +91 ${mobile}`,
    `Gender: Male`,
    `Age: 25`,
    `Total Experience: ${exp} years`,
    `Qualification: Diploma Mechanical Engineering`,
    `Address: ${city}, Tamil Nadu - 600032`,
  ];
  const ops = [
    "BT",
    "/F1 11 Tf",
    "50 750 Td",
    "16 TL",
    ...lines.map((l, i) => (i === 0 ? `(${esc(l)}) Tj` : `T* (${esc(l)}) Tj`)),
    "ET",
  ].join("\n");

  const objs = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(ops, "utf8")} >>\nstream\n${ops}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];
  let pdf = "%PDF-1.4\n";
  const off = [0];
  for (const o of objs) {
    off.push(Buffer.byteLength(pdf, "utf8"));
    pdf += o;
  }
  const xr = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < off.length; i++) {
    pdf += `${String(off[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF\n`;
  return Buffer.from(pdf, "utf8");
}

async function saveMedia(orgId: string, folder: string, ext: string, buf: Buffer): Promise<string> {
  const safeOrg = orgId.replace(/[^a-zA-Z0-9_-]/g, "");
  const dir = path.join(process.cwd(), "protected_media", folder, safeOrg);
  await fs.mkdir(dir, { recursive: true });
  const fileName = `${uuidv4()}${ext}`;
  await fs.writeFile(path.join(dir, fileName), buf);
  return fileName;
}

async function main() {
  const org = await prisma.organization.findFirst();
  if (!org) throw new Error("No organization found. Run prisma/seed.ts first.");

  const managerUser = await prisma.user.findFirst({
    where: { organizationId: org.id, role: "MANAGER" },
    include: { managerProfile: true },
  });
  const recruiters = await prisma.teamMember.findMany({
    where: { organizationId: org.id, isActive: true },
    include: { user: true },
    orderBy: { employeeCode: "asc" },
  });
  const clients = await prisma.client.findMany({
    where: { organizationId: org.id, NOT: { status: "CLOSED" } },
    orderBy: { name: "asc" },
  });

  if (!managerUser?.managerProfile || recruiters.length === 0 || clients.length === 0) {
    throw new Error("Missing seeded manager, recruiters, or clients.");
  }

  const managerId = managerUser.managerProfile.id;
  const primaryRecruiter =
    recruiters.find((r) => r.user.email === "prakash.r@stancosolutions.com") || recruiters[0];
  const secondRecruiter = recruiters.find((r) => r.id !== primaryRecruiter.id) || primaryRecruiter;
  const thirdRecruiter =
    recruiters.find((r) => r.id !== primaryRecruiter.id && r.id !== secondRecruiter.id) ||
    secondRecruiter;

  const today = shiftDays(0);
  const yesterday = shiftDays(-1);
  const twoDaysAgo = shiftDays(-2);
  const weekStart = getSunSatStart();

  // 1. Upsert IncentiveConfig & ReferralConfig
  await prisma.incentiveConfig.upsert({
    where: { organizationId: org.id },
    update: {
      isActive: true,
      presetName: "Weekly Target Exceeded Bonus",
      incentiveAmount: 1500,
      perExtraCandidate: 100,
      currency: "INR",
      description:
        "Credited automatically with monthly payroll when weekly sourced candidates exceed your assigned Sun–Sat weekly target.",
      updatedById: managerUser.id,
    },
    create: {
      organizationId: org.id,
      isActive: true,
      presetName: "Weekly Target Exceeded Bonus",
      incentiveAmount: 1500,
      perExtraCandidate: 100,
      currency: "INR",
      description:
        "Credited automatically with monthly payroll when weekly sourced candidates exceed your assigned Sun–Sat weekly target.",
      updatedById: managerUser.id,
    },
  });

  await prisma.referralConfig.upsert({
    where: { organizationId: org.id },
    update: {
      eligibilityDaysAfterDoj: 30,
      paymentAmount: 2000,
      currency: "INR",
      reminderLeadDays: 3,
      isActive: true,
      notes: "Internal employee referral bonus payable 30 days after confirmed DOJ.",
      updatedById: managerUser.id,
    },
    create: {
      organizationId: org.id,
      eligibilityDaysAfterDoj: 30,
      paymentAmount: 2000,
      currency: "INR",
      reminderLeadDays: 3,
      isActive: true,
      notes: "Internal employee referral bonus payable 30 days after confirmed DOJ.",
      updatedById: managerUser.id,
    },
  });

  // 2. Ensure Weekly Targets exist for recruiters (set Prakash's weekly target to 5 so sample data exceeds it and unlocks incentive!)
  for (const r of recruiters) {
    const targetVal = r.id === primaryRecruiter.id ? 5 : 10;
    await prisma.recruitmentTarget.upsert({
      where: {
        teamMemberId_periodType_targetDate: {
          teamMemberId: r.id,
          periodType: "WEEKLY",
          targetDate: weekStart,
        },
      },
      update: { sourcingTarget: targetVal, interviewTarget: 4, selectionTarget: 2 },
      create: {
        organizationId: org.id,
        managerId,
        teamMemberId: r.id,
        periodType: "WEEKLY",
        targetDate: weekStart,
        sourcingTarget: targetVal,
        interviewTarget: 4,
        selectionTarget: 2,
      },
    });
  }

  // 3. Ensure Active Job Requirements exist + attach a JD image to the first job
  const clientA = clients[0];
  const clientB = clients[1] || clients[0];
  const clientC = clients[2] || clients[0];

  const jdFileName = await saveMedia(org.id, "jds", ".png", SAMPLE_PNG);
  let jobA = await prisma.jobRequirement.findFirst({
    where: { organizationId: org.id, clientId: clientA.id },
  });
  if (!jobA) {
    jobA = await prisma.jobRequirement.create({
      data: {
        organizationId: org.id,
        clientId: clientA.id,
        jobCode: "JOB-DEMO-101",
        title: "Production & Quality Associate",
        location: clientA.location || "Chennai",
        openings: 15,
        status: "OPEN",
        assignedManagerId: managerId,
        description: "Full-time general staffing production & quality control role with PF/ESI benefits.",
        jdAttachmentFileName: jdFileName,
        jdAttachmentOriginalName: "stanco-jd-poster.png",
        jdAttachmentMimeType: "image/png",
        jdAttachmentSizeBytes: SAMPLE_PNG.length,
      },
    });
  } else if (!jobA.jdAttachmentFileName) {
    jobA = await prisma.jobRequirement.update({
      where: { id: jobA.id },
      data: {
        jdAttachmentFileName: jdFileName,
        jdAttachmentOriginalName: "stanco-jd-poster.png",
        jdAttachmentMimeType: "image/png",
        jdAttachmentSizeBytes: SAMPLE_PNG.length,
      },
    });
  }

  let jobB = await prisma.jobRequirement.findFirst({
    where: { organizationId: org.id, clientId: clientB.id },
  });
  if (!jobB) {
    jobB = await prisma.jobRequirement.create({
      data: {
        organizationId: org.id,
        clientId: clientB.id,
        jobCode: "JOB-DEMO-102",
        title: "Warehouse & Dispatch Operator",
        location: clientB.location || "Coimbatore",
        openings: 10,
        status: "OPEN",
        assignedManagerId: managerId,
        description: "Warehouse operations, inventory scanning, and dispatch coordination.",
      },
    });
  }

  let jobC = await prisma.jobRequirement.findFirst({
    where: { organizationId: org.id, clientId: clientC.id },
  });
  if (!jobC) {
    jobC = await prisma.jobRequirement.create({
      data: {
        organizationId: org.id,
        clientId: clientC.id,
        jobCode: "JOB-DEMO-103",
        title: "Assembly Line Technician",
        location: clientC.location || "Hosur",
        openings: 12,
        status: "OPEN",
        assignedManagerId: managerId,
        description: "ITI/Diploma assembly line technician with shift allowance and canteen.",
      },
    });
  }

  // 4. Sample Vendors across approval workflow (Approved with attachment, Submitted pending review, Rejected with remarks)
  const msaFileName = await saveMedia(org.id, "vendors", ".png", SAMPLE_PNG);
  const approvedVendor = await prisma.vendor.upsert({
    where: { organizationId_name: { organizationId: org.id, name: "Apex Manpower Partners" } },
    update: {
      approvalStatus: "APPROVED",
      status: "ACTIVE",
      attachmentFileName: msaFileName,
      attachmentOriginalName: "apex-signed-msa.png",
      attachmentMimeType: "image/png",
      attachmentSizeBytes: SAMPLE_PNG.length,
    },
    create: {
      organizationId: org.id,
      name: "Apex Manpower Partners",
      contactPerson: "Senthil Nathan",
      phone: "9840112233",
      email: "senthil@apexmanpower.in",
      city: "Chennai",
      address: "Ambattur Industrial Estate, Chennai",
      commercialTerms:
        "Service Fee: ₹3,500 per confirmed joining. Payment Terms: Net 30 days from invoice. Replacement Guarantee: 45 days free replacement.",
      attachmentFileName: msaFileName,
      attachmentOriginalName: "apex-signed-msa.png",
      attachmentMimeType: "image/png",
      attachmentSizeBytes: SAMPLE_PNG.length,
      invoiceableDays: 45,
      status: "ACTIVE",
      approvalStatus: "APPROVED",
      submittedById: primaryRecruiter.userId,
      reviewedById: managerUser.id,
      submittedAt: new Date(),
      reviewedAt: new Date(),
    },
  });

  await prisma.vendor.upsert({
    where: { organizationId_name: { organizationId: org.id, name: "Southern Skill Staffing" } },
    update: {},
    create: {
      organizationId: org.id,
      name: "Southern Skill Staffing",
      contactPerson: "Kavitha Raj",
      phone: "9789223344",
      email: "kavitha@southernskill.in",
      city: "Coimbatore",
      address: "Peelamedu, Coimbatore",
      commercialTerms:
        "Service Fee: 8.33% of monthly CTC x 1. Payment Terms: Net 30 days. Free replacement within 30 days.",
      invoiceableDays: 30,
      status: "INACTIVE",
      approvalStatus: "SUBMITTED",
      submittedById: primaryRecruiter.userId,
      submittedAt: new Date(),
    },
  });

  await prisma.vendor.upsert({
    where: { organizationId_name: { organizationId: org.id, name: "QuickHire Local Agency" } },
    update: {},
    create: {
      organizationId: org.id,
      name: "QuickHire Local Agency",
      contactPerson: "Murali V",
      phone: "9443556677",
      email: "murali@quickhire.in",
      city: "Trichy",
      address: "Thillai Nagar, Trichy",
      commercialTerms: "Flat ₹6,000 per candidate upfront.",
      invoiceableDays: 15,
      status: "INACTIVE",
      approvalStatus: "REJECTED",
      submittedById: primaryRecruiter.userId,
      reviewedById: managerUser.id,
      submittedAt: new Date(),
      reviewedAt: new Date(),
      rejectionRemarks: "Upfront fee not acceptable; renegotiate to 30-day post-joining billing.",
    },
  });

  // 5. Diverse Vendor & College Directory Entries for multi-filter testing
  const dirSeeds = [
    {
      recordType: "VENDOR",
      name: "Apex Manpower Partners",
      city: "Chennai",
      state: "Tamil Nadu",
      contactPerson: "Senthil Nathan",
      designation: "Director",
      primaryPhone: "9840112233",
      email: "senthil@apexmanpower.in",
      website: "https://apexmanpower.in",
      category: "Manufacturing Staffing",
      serviceLocations: "Chennai, Sriperumbudur, Oragadam",
    },
    {
      recordType: "COLLEGE",
      name: "PSG Polytechnic College",
      city: "Coimbatore",
      state: "Tamil Nadu",
      contactPerson: "Dr. Arul Murugan",
      designation: "Placement Officer",
      primaryPhone: "9842211009",
      email: "placements@psgpoly.edu.in",
      website: "https://psgpoly.edu.in",
      category: "Polytechnic / Diploma",
      courses: "Diploma Mechanical, EEE, ECE, Mechatronics",
    },
    {
      recordType: "COLLEGE",
      name: "Government ITI Guindy",
      city: "Chennai",
      state: "Tamil Nadu",
      contactPerson: "R. Balasubramanian",
      designation: "Training & Placement Coordinator",
      primaryPhone: "9444012398",
      email: "tpo@itiguindy.tn.gov.in",
      website: "",
      category: "ITI / Vocational",
      courses: "ITI Fitter, Electrician, Welder, CNC Operator",
    },
    {
      recordType: "COLLEGE",
      name: "Thiagarajar Polytechnic College",
      city: "Salem",
      state: "Tamil Nadu",
      contactPerson: "Prof. S. Lakshmi",
      designation: "Placement Head",
      primaryPhone: "9894099887",
      email: "placement@tpt.edu.in",
      website: "https://tpt.edu.in",
      category: "Polytechnic / Diploma",
      courses: "Diploma Mechanical, Production, Electrical",
    },
  ];
  for (const d of dirSeeds) {
    const exists = await prisma.directoryEntry.findFirst({
      where: { organizationId: org.id, name: d.name, recordType: d.recordType },
    });
    if (!exists) {
      await prisma.directoryEntry.create({
        data: { organizationId: org.id, ...d, isActive: true, createdById: managerUser.id },
      });
    }
  }

  // 6. Realistic Candidates covering ALL 6 Lifecycle Stages, ALL 5 Sourcing Channels, CVs, Manager-sourced, & Internal Referral
  const candidateSeeds = [
    {
      code: "CND-DEMO-01",
      fullName: "Arjun Kumar S",
      mobile: "9840700101",
      email: "arjun.kumar@example.com",
      gender: "Male",
      age: 24,
      exp: 2,
      qualification: "Diploma Mechanical",
      address: "Ambattur, Chennai",
      clientId: clientA.id,
      jobId: jobA.id,
      recruiterId: primaryRecruiter.id,
      sourcedByUserId: primaryRecruiter.userId,
      sourceType: "FIELD_SOURCING",
      sourceDetail: "",
      status: "SOURCED",
      lifecycleStage: "SOURCED",
      sourcingDate: today,
      joinedDate: null,
      billedAt: null,
      withCv: true,
    },
    {
      code: "CND-DEMO-02",
      fullName: "Divya Bharathi M",
      mobile: "9840700102",
      email: "divya.b@example.com",
      gender: "Female",
      age: 22,
      exp: 0.5,
      qualification: "B.Sc Electronics",
      address: "Porur, Chennai",
      clientId: clientA.id,
      jobId: jobA.id,
      recruiterId: primaryRecruiter.id,
      sourcedByUserId: primaryRecruiter.userId,
      sourceType: "SOCIAL_MEDIA",
      sourceDetail: "WhatsApp",
      status: "TO_BE_INTERVIEWED",
      lifecycleStage: "TO_BE_INTERVIEWED",
      sourcingDate: today,
      joinedDate: null,
      billedAt: null,
      withCv: true,
    },
    {
      code: "CND-DEMO-03",
      fullName: "Vigneshwaran R",
      mobile: "9840700103",
      email: "vignesh.r@example.com",
      gender: "Male",
      age: 26,
      exp: 3.5,
      qualification: "ITI Fitter",
      address: "Avadi, Chennai",
      clientId: clientA.id,
      jobId: jobA.id,
      recruiterId: primaryRecruiter.id,
      sourcedByUserId: primaryRecruiter.userId,
      sourceType: "CAMPUS",
      sourceDetail: "Govt ITI Guindy",
      status: "INTERVIEWED",
      lifecycleStage: "INTERVIEWED",
      sourcingDate: yesterday,
      joinedDate: null,
      billedAt: null,
      withCv: false,
    },
    {
      code: "CND-DEMO-04",
      fullName: "Deepika Narayanan",
      mobile: "9840700104",
      email: "deepika.n@example.com",
      gender: "Female",
      age: 23,
      exp: 1,
      qualification: "B.Com",
      address: "Velachery, Chennai",
      clientId: clientB.id,
      jobId: jobB.id,
      recruiterId: primaryRecruiter.id,
      sourcedByUserId: primaryRecruiter.userId,
      sourceType: "DRIVE",
      sourceDetail: "Guindy Job Fair",
      status: "TO_BE_JOINED",
      lifecycleStage: "TO_BE_JOINED",
      sourcingDate: yesterday,
      joinedDate: null,
      billedAt: null,
      withCv: false,
    },
    {
      code: "CND-DEMO-05",
      fullName: "Karthik Raja P",
      mobile: "9840700105",
      email: "karthik.raja@example.com",
      gender: "Male",
      age: 25,
      exp: 2.5,
      qualification: "Diploma EEE",
      address: "Tambaram, Chennai",
      clientId: clientA.id,
      jobId: jobA.id,
      recruiterId: primaryRecruiter.id,
      sourcedByUserId: primaryRecruiter.userId,
      sourceType: "INTERNAL_REFERRAL",
      sourceDetail: "Internal Referral",
      status: "JOINED",
      lifecycleStage: "JOINED",
      sourcingDate: twoDaysAgo,
      joinedDate: today,
      billedAt: null,
      withCv: false,
    },
    {
      code: "CND-DEMO-06",
      fullName: "Manikandan V",
      mobile: "9840700106",
      email: "manikandan.v@example.com",
      gender: "Male",
      age: 27,
      exp: 4,
      qualification: "B.E Mechanical",
      address: "Sriperumbudur, Chennai",
      clientId: clientA.id,
      jobId: jobA.id,
      recruiterId: primaryRecruiter.id,
      sourcedByUserId: primaryRecruiter.userId,
      sourceType: "VENDOR",
      sourceDetail: "",
      vendorId: approvedVendor.id,
      status: "BILLED",
      lifecycleStage: "BILLED",
      sourcingDate: twoDaysAgo,
      joinedDate: yesterday,
      billedAt: new Date(),
      withCv: false,
    },
    {
      code: "CND-DEMO-07",
      fullName: "Priyadharshini K",
      mobile: "9840700107",
      email: "priya.k@example.com",
      gender: "Female",
      age: 24,
      exp: 1.5,
      qualification: "BBA",
      address: "RS Puram, Coimbatore",
      clientId: clientB.id,
      jobId: jobB.id,
      recruiterId: secondRecruiter.id,
      sourcedByUserId: secondRecruiter.userId,
      sourceType: "SOCIAL_MEDIA",
      sourceDetail: "Instagram",
      status: "JOINED",
      lifecycleStage: "JOINED",
      sourcingDate: yesterday,
      joinedDate: yesterday,
      billedAt: null,
      withCv: false,
    },
    {
      code: "CND-DEMO-08",
      fullName: "Saravanan Murugesan",
      mobile: "9840700108",
      email: "saravanan.m@example.com",
      gender: "Male",
      age: 28,
      exp: 5,
      qualification: "Diploma Production",
      address: "Hosur, Tamil Nadu",
      clientId: clientC.id,
      jobId: jobC.id,
      recruiterId: thirdRecruiter.id,
      sourcedByUserId: managerUser.id, // Directly sourced by Manager!
      sourceType: "DRIVE",
      sourceDetail: "Hosur Industrial Drive",
      status: "TO_BE_JOINED",
      lifecycleStage: "TO_BE_JOINED",
      sourcingDate: today,
      joinedDate: null,
      billedAt: null,
      withCv: false,
    },
  ];

  const createdCandMap = new Map<string, string>();
  for (const cs of candidateSeeds) {
    const existing = await prisma.candidate.findFirst({
      where: { organizationId: org.id, mobile: cs.mobile },
    });
    if (existing) {
      createdCandMap.set(cs.code, existing.id);
      continue;
    }
    const created = await prisma.candidate.create({
      data: {
        organizationId: org.id,
        candidateCode: cs.code,
        fullName: cs.fullName,
        mobile: cs.mobile,
        email: cs.email,
        gender: cs.gender,
        age: cs.age,
        experienceYears: cs.exp,
        qualification: cs.qualification,
        address: cs.address,
        clientId: cs.clientId,
        jobRequirementId: cs.jobId,
        workLocation: cs.address,
        recruiterId: cs.recruiterId,
        sourcedByUserId: cs.sourcedByUserId,
        sourceType: cs.sourceType,
        sourceDetail: cs.sourceDetail,
        vendorId: cs.vendorId || null,
        vendorInvoiceableDaysSnapshot: cs.vendorId ? 45 : null,
        status: cs.status,
        lifecycleStage: cs.lifecycleStage,
        finalStatus: cs.status === "JOINED" ? "Joined" : cs.status === "BILLED" ? "Billed" : "",
        sourcingDate: cs.sourcingDate,
        joinedDate: cs.joinedDate,
        billedAt: cs.billedAt,
        invoiceRef: cs.billedAt ? "INV-2026-0042" : "",
        remarks: "Real-time operational sample record",
      },
    });
    createdCandMap.set(cs.code, created.id);

    if (cs.withCv) {
      const pdfBuf = buildSampleCvPdf(cs.fullName, cs.mobile, cs.email, cs.address, String(cs.exp));
      const storedCv = await saveMedia(org.id, "cvs", ".pdf", pdfBuf);
      await prisma.candidateAttachment.create({
        data: {
          organizationId: org.id,
          candidateId: created.id,
          storedFileName: storedCv,
          originalName: `${cs.fullName.toLowerCase().replace(/\s+/g, "_")}_cv.pdf`,
          mimeType: "application/pdf",
          sizeBytes: pdfBuf.length,
          uploadedById: cs.sourcedByUserId,
        },
      });
    }

    if (cs.sourceType === "INTERNAL_REFERRAL") {
      await prisma.internalReferral.create({
        data: {
          organizationId: org.id,
          candidateId: created.id,
          recruiterId: cs.recruiterId,
          referringEmployeeCode: primaryRecruiter.employeeCode,
          referringEmployeeName: primaryRecruiter.user.fullName,
          referredCandidateName: cs.fullName,
          referredCandidateMobile: cs.mobile,
          doj: cs.joinedDate,
          eligibilityDaysSnapshot: 30,
          paymentAmountSnapshot: 2000,
          paymentStatus: "PENDING",
        },
      });
    }
  }

  // 7. Pending Reassignment Request for Manager review in Centralized Candidate Directory
  const cand1Id = createdCandMap.get("CND-DEMO-01");
  if (cand1Id) {
    const existingReq = await prisma.candidateReassignmentRequest.findFirst({
      where: { organizationId: org.id, candidateId: cand1Id, status: "PENDING" },
    });
    if (!existingReq) {
      await prisma.candidateReassignmentRequest.create({
        data: {
          organizationId: org.id,
          candidateId: cand1Id,
          requestedById: secondRecruiter.userId,
          targetClientId: clientB.id,
          targetJobId: jobB.id,
          reason: "Candidate resides near Client B plant and requested day-shift warehouse role.",
          status: "PENDING",
        },
      });
    }
  }

  // 8. Daily Report (PENDING for today) + Bulk Upload Excel Copy for Manager Preview!
  await prisma.dailyReport.upsert({
    where: {
      recruiterId_reportDate: { recruiterId: primaryRecruiter.id, reportDate: today },
    },
    update: {
      totalSourced: 6,
      directSourced: 5,
      vendorSourced: 1,
      interviewsScheduled: 3,
      selected: 3,
      joined: 2,
      achievementPct: 120,
      status: "PENDING",
      isLocked: false,
      remarks: "Completed today's sourcing targets with CVs and bulk drive sheet attached.",
    },
    create: {
      organizationId: org.id,
      recruiterId: primaryRecruiter.id,
      managerId,
      reportDate: today,
      totalSourced: 6,
      directSourced: 5,
      vendorSourced: 1,
      interviewsScheduled: 3,
      selected: 3,
      joined: 2,
      achievementPct: 120,
      status: "PENDING",
      isLocked: false,
      remarks: "Completed today's sourcing targets with CVs and bulk drive sheet attached.",
    },
  });

  const existingBatch = await prisma.importBatch.findFirst({
    where: {
      organizationId: org.id,
      importType: "SOURCED_CANDIDATES",
      fileName: "daily-sourcing-sheet-sample.xlsx",
    },
  });
  if (!existingBatch) {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("Sourced");
    ws.addRow(["S No", "Name", "Mobile Number", "Gender", "Age", "Client Name", "Final Status"]);
    ws.addRow([1, "Arjun Kumar S", "9840700101", "Male", 24, clientA.name, "Sourced"]);
    ws.addRow([2, "Divya Bharathi M", "9840700102", "Female", 22, clientA.name, "To Be Interviewed"]);
    ws.addRow([3, "Karthik Raja P", "9840700105", "Male", 25, clientA.name, "Joined"]);
    const xlBuf = Buffer.from(await wb.xlsx.writeBuffer());
    const storedExcel = await saveMedia(org.id, "bulk_excels", ".xlsx", xlBuf);

    await prisma.importBatch.create({
      data: {
        organizationId: org.id,
        importType: "SOURCED_CANDIDATES",
        fileName: "daily-sourcing-sheet-sample.xlsx",
        storedFileName: storedExcel,
        totalRows: 3,
        importedCount: 3,
        skippedCount: 0,
        failedCount: 0,
        uploadedById: primaryRecruiter.userId,
      },
    });
  }

  console.log("Real-time operational sample data seeded successfully!");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
