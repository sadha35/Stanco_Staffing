import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address."),
  password: z.string().min(1, "Password is required."),
});

export const clientSchema = z.object({
  name: z.string().trim().min(2, "Client name is required.").max(160),
  industry: z.string().trim().min(2, "Industry is required.").max(160).optional().default("Manufacturing"),
  location: z.string().trim().min(2, "Location is required.").max(160),
  activeCount: z.coerce.number().int().min(0, "Active count cannot be negative.").optional().default(0),
  currentRequirement: z.coerce.number().int().min(0, "Current requirement cannot be negative.").optional().default(0),
  designation: z.string().trim().min(2, "Designation is required.").max(200).optional().default("Operations Executive"),
  salary: z.string().trim().min(1, "Salary range is required.").max(160).optional().default("As per market"),
  employeeBenefits: z.string().trim().max(255).optional().default(""),
  status: z.enum(["ACTIVE", "ON_HOLD", "URGENT_HIRING", "CLOSED"]).default("ACTIVE"),
  contactPerson: z.string().trim().max(120).optional().default(""),
  email: z.string().trim().email("Invalid email").or(z.literal("")).optional().default(""),
  phone: z.string().trim().max(25).optional().default(""),
  commercialTerms: z.string().trim().max(4000).optional().default(""),
  vendorId: z.string().uuid("Select a valid vendor.").or(z.literal("")).nullable().optional(),
  teamMemberIds: z.array(z.string().uuid()).optional(),
});

export const JOB_DESCRIPTION_MIN_LENGTH = 5000;

export const jobRequirementSchema = z.object({
  clientId: z.string().uuid("Select a valid client."),
  title: z.string().trim().min(2, "Role / Designation is required.").max(160),
  description: z
    .string()
    .trim()
    .min(
      JOB_DESCRIPTION_MIN_LENGTH,
      `Job Description must be at least ${JOB_DESCRIPTION_MIN_LENGTH.toLocaleString()} characters.`
    ),
  location: z.string().trim().min(2, "Location is required.").max(120),
  openings: z.coerce.number().int().min(1, "At least 1 opening is required."),
  status: z.enum(["OPEN", "ON_HOLD", "CLOSED"]).default("OPEN"),
});

export const vendorSchema = z.object({
  name: z.string().trim().min(2, "Vendor name is required.").max(160),
  contactPerson: z.string().trim().max(120).optional().default(""),
  phone: z.string().trim().max(25).optional().default(""),
  email: z.string().trim().email("Invalid vendor email.").or(z.literal("")).optional().default(""),
  city: z.string().trim().max(120).optional().default(""),
  address: z.string().trim().max(300).optional().default(""),
  commercialTerms: z.string().trim().max(5000).optional().default(""),
  invoiceableDays: z
    .union([
      z.coerce
        .number()
        .int()
        .min(1, "Invoiceable Days must be at least 1.")
        .max(365, "Invoiceable Days cannot exceed 365."),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
  submitForApproval: z.boolean().optional().default(true),
});

export const vendorPatchSchema = z.object({
  name: z.string().trim().min(2, "Vendor name is required.").max(160).optional(),
  contactPerson: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(25).optional(),
  email: z.string().trim().email("Invalid vendor email.").or(z.literal("")).optional(),
  city: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  commercialTerms: z.string().trim().max(5000).optional(),
  invoiceableDays: z
    .union([
      z.coerce
        .number()
        .int()
        .min(1, "Invoiceable Days must be at least 1.")
        .max(365, "Invoiceable Days cannot exceed 365."),
      z.literal(""),
      z.null(),
    ])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  status: z.enum(["ACTIVE", "INACTIVE"]).optional(),
  submitForApproval: z.boolean().optional(),
});

export const vendorApprovalActionSchema = z
  .object({
    action: z.enum(["under_review", "approve", "reject"]),
    remarks: z.string().trim().max(1000).optional().default(""),
  })
  .refine((d) => d.action !== "reject" || d.remarks.trim().length > 0, {
    message: "Rejection remarks are mandatory when rejecting a vendor.",
    path: ["remarks"],
  });

export const SOURCE_TYPE_ENUM = z.enum([
  "FIELD_SOURCING",
  "SOCIAL_MEDIA",
  "REFERRAL",
  "INTERNAL_REFERRAL",
  "VENDOR",
  "DRIVE",
  "CAMPUS",
  "WALK_IN",
  "DIRECT",
  "JOB_PORTAL",
  "OTHER",
]);

export const LIFECYCLE_STAGE_ENUM = z.enum([
  "SOURCED",
  "TO_BE_INTERVIEWED",
  "INTERVIEWED",
  "TO_BE_JOINED",
  "JOINED",
  "BILLED",
  // Legacy support
  "SELECTED",
]);

export const CANDIDATE_STATUS_ENUM = z.enum([
  "SOURCED",
  "TO_BE_INTERVIEWED",
  "INTERVIEW_SCHEDULED",
  "SECOND_ROUND_INTERVIEW",
  "POSTPONED",
  "NOT_INTERESTED",
  "TO_BE_JOINED",
  "JOINED",
  "REJECTED",
  "ON_HOLD",
  // Legacy values retained for backward compatibility with existing records
  "SELECTED",
  "SHORTLISTED",
  "INTERVIEWED",
  "OFFERED",
  "BILLED",
]);

export const reassignmentRequestCreateSchema = z.object({
  candidateId: z.string().uuid("Valid candidate ID is required."),
  targetClientId: z.string().uuid().optional().or(z.literal("")),
  targetJobId: z.string().uuid().optional().or(z.literal("")),
  reason: z.string().trim().min(5, "Please provide a clear reason for reassignment/exception.").max(600),
});

export const reassignmentRequestReviewSchema = z.object({
  requestId: z.string().uuid("Valid request ID is required."),
  action: z.enum(["approve", "reject"]),
  reviewRemarks: z.string().trim().max(600).optional().default(""),
});

export const candidateCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Candidate name is required.").max(160),
  mobile: z.string().trim().min(7, "Valid mobile number is required.").max(20),
  email: z.string().trim().email("Invalid email").or(z.literal("")).optional().default(""),
  clientId: z.string().uuid("Select a valid client."),
  jobRequirementId: z.string().uuid().optional().or(z.literal("")),
  workLocation: z.string().trim().max(120).optional().default(""),
  experienceYears: z.coerce.number().min(0).max(50).optional().default(0),
  qualification: z.string().trim().max(120).optional().default(""),
  gender: z.string().trim().max(24).optional().default(""),
  age: z
    .union([z.coerce.number().int().min(16, "Age must be at least 16.").max(80, "Age cannot exceed 80."), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" || v === undefined ? null : v)),
  address: z.string().trim().max(300).optional().default(""),
  sourceType: SOURCE_TYPE_ENUM.default("FIELD_SOURCING"),
  sourceDetail: z.string().trim().max(120).optional().default(""),
  vendorId: z.string().uuid().optional().or(z.literal("")),
  lifecycleStage: LIFECYCLE_STAGE_ENUM.optional(),
  status: CANDIDATE_STATUS_ENUM.default("SOURCED"),
  finalStatus: z.string().trim().max(60).optional().default(""),
  sourcingDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  invoiceRef: z.string().trim().max(100).optional().default(""),
  interviewDate: z.string().trim().optional().default(""),
  interviewMode: z.enum(["IN_PERSON", "VIDEO", "PHONE"]).optional().default("IN_PERSON"),
  remarks: z.string().trim().max(1000).optional().default(""),
  // Internal referral fields (conditional)
  referringEmployeeCode: z.string().trim().max(40).optional().default(""),
  referringEmployeeName: z.string().trim().max(160).optional().default(""),
});

export const candidateStatusPatchSchema = z.object({
  fullName: z.string().trim().min(2, "Candidate name is required.").max(160).optional(),
  mobile: z.string().trim().min(7, "Valid mobile number is required.").max(20).optional(),
  email: z.string().trim().email("Invalid email").or(z.literal("")).optional(),
  clientId: z.string().uuid("Select a valid client.").optional(),
  jobRequirementId: z.string().uuid().optional().or(z.literal("")),
  workLocation: z.string().trim().max(120).optional(),
  experienceYears: z.coerce.number().min(0).max(50).optional(),
  qualification: z.string().trim().max(120).optional(),
  gender: z.string().trim().max(24).optional(),
  age: z
    .union([z.coerce.number().int().min(16).max(80), z.literal(""), z.null()])
    .optional()
    .transform((v) => (v === "" ? null : v)),
  address: z.string().trim().max(300).optional(),
  sourceType: SOURCE_TYPE_ENUM.optional(),
  sourceDetail: z.string().trim().max(120).optional(),
  vendorId: z.string().uuid().optional().or(z.literal("")),
  lifecycleStage: LIFECYCLE_STAGE_ENUM.optional(),
  status: CANDIDATE_STATUS_ENUM.optional(),
  finalStatus: z.string().trim().max(60).optional(),
  joinedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  invoiceRef: z.string().trim().max(100).optional(),
  interviewDate: z.string().trim().optional(),
  interviewMode: z.enum(["IN_PERSON", "VIDEO", "PHONE"]).optional(),
  interviewStatus: z
    .enum(["SCHEDULED", "ATTENDED", "NO_SHOW", "RESCHEDULED", "CANCELLED"])
    .optional(),
  interviewResult: z.enum(["PENDING", "SELECTED", "REJECTED", "ON_HOLD"]).optional(),
  remarks: z.string().trim().max(1000).optional(),
});

export const referralConfigSchema = z.object({
  eligibilityDaysAfterDoj: z.coerce.number().int().min(1, "Must be at least 1 day.").max(365),
  paymentAmount: z.coerce.number().min(0, "Amount cannot be negative.").max(1000000),
  currency: z.string().trim().min(1).max(10).default("INR"),
  reminderLeadDays: z.coerce.number().int().min(0).max(60).default(3),
  isActive: z.boolean().default(true),
  notes: z.string().trim().max(500).optional().default(""),
});

export const referralPaymentPatchSchema = z.object({
  paymentStatus: z.enum(["PENDING", "ELIGIBLE", "PAID", "INELIGIBLE"]),
  doj: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("")),
  remarks: z.string().trim().max(500).optional(),
});

export const directoryEntrySchema = z
  .object({
    recordType: z.enum(["VENDOR", "COLLEGE"]),
    name: z.string().trim().min(2, "Name is required.").max(180),
    city: z.string().trim().min(2, "City / Location is required.").max(120),
    state: z.string().trim().max(100).optional().default(""),
    address: z.string().trim().max(300).optional().default(""),
    contactPerson: z.string().trim().max(120).optional().default(""),
    designation: z.string().trim().max(120).optional().default(""),
    primaryPhone: z.string().trim().max(30).optional().default(""),
    alternatePhone: z.string().trim().max(30).optional().default(""),
    email: z.string().trim().email("Invalid email address.").or(z.literal("")).optional().default(""),
    website: z.string().trim().max(200).optional().default(""),
    category: z.string().trim().max(140).optional().default(""),
    courses: z.string().trim().max(250).optional().default(""),
    serviceLocations: z.string().trim().max(250).optional().default(""),
    notes: z.string().trim().max(500).optional().default(""),
    isActive: z.boolean().optional().default(true),
  })
  .refine(
    (d) => d.primaryPhone.trim().length >= 7 || d.email.trim().length > 0,
    {
      message: "At least one usable contact method (Primary Phone or Email) is required.",
      path: ["primaryPhone"],
    }
  );

export const clientAssignmentSchema = z.object({
  teamMemberIds: z.array(z.string().uuid()),
  notes: z.string().trim().max(300).optional().default(""),
});

export const dailyReportSubmitSchema = z.object({
  reportDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  remarks: z.string().trim().max(1000).optional().default(""),
});

export const dailyReportVerifySchema = z
  .object({
    action: z.enum(["approve", "return"]),
    managerRemarks: z.string().trim().max(1000).optional().default(""),
  })
  .refine(
    (data) => data.action !== "return" || data.managerRemarks.trim().length > 0,
    {
      message: "Correction remarks are mandatory when returning a report.",
      path: ["managerRemarks"],
    }
  );

export const targetAssignSchema = z.object({
  teamMemberId: z.string().uuid("Select a valid recruiter."),
  periodType: z.enum(["DAILY", "WEEKLY", "MONTHLY"]).default("WEEKLY"),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Valid date required."),
  sourcingTarget: z.coerce.number().int().min(0),
  interviewTarget: z.coerce.number().int().min(0).default(0),
  selectionTarget: z.coerce.number().int().min(0).default(0),
});

export const userCreateSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required.").max(150),
  email: z.string().trim().email("Valid email address is required."),
  password: z.string().min(8, "Password must be at least 8 characters."),
  phone: z.string().trim().max(25).optional().default(""),
  role: z.enum(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]),
  employeeCode: z.string().trim().max(32).optional().default(""),
  department: z.string().trim().max(100).optional().default("General Staffing"),
  managerId: z.string().uuid().optional().or(z.literal("")),
  teamId: z.string().uuid().optional().or(z.literal("")),
});

export const userUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(150).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().max(25).optional(),
  role: z.enum(["SUPER_ADMIN", "BUSINESS_HEAD", "MANAGER", "RECRUITER"]).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).optional().or(z.literal("")),
  managerId: z.string().uuid().optional().or(z.literal("")),
  teamId: z.string().uuid().optional().or(z.literal("")),
});

export const teamCreateSchema = z.object({
  name: z.string().trim().min(2, "Team name is required.").max(120),
  category: z.string().trim().default("GENERAL_STAFFING"),
  managerId: z.string().uuid().optional().or(z.literal("")),
});
