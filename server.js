const express = require("express");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: "12mb" }));

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\s().-]{7,25}$/;
const OFFICIAL_COLLECTORATE_EMAILS = [
  "collector-sssai@ap.gov.in",
  "jc-sssai@ap.gov.in",
  "sss.peshi.collector@gmail.com"
];

const PORTAL_STATE_PATH = path.join(__dirname, "data", "portal-state.json");

function loadPortalState() {
  try {
    if (fs.existsSync(PORTAL_STATE_PATH)) {
      const raw = fs.readFileSync(PORTAL_STATE_PATH, "utf8");
      return JSON.parse(raw);
    }
  } catch (_err) {}
  return {
    adminAccount: {
      email: "sss.peshi.collector@gmail.com",
      salt: "9f4b2c8e1d7a6f305b2e4c9a8d1f0e3b",
      scryptHash:
        "826a73e82a1785189b93a69495b009b2b82c3ee91e6d515c08093f44835b1f81ac5297b271f8ad12995a61fa072f6b6f3e96059e1eb2fe92aef406ea1f345978"
    },
    officers: {
      collector: {
        role: "collector",
        name: "Sri A. Shyam Prasad, I.A.S",
        shortName: "Sri A. Shyam Prasad, I.A.S",
        designation: "Collector & District Magistrate, Sri Sathya Sai District",
        shortDesignation: "Collector & District Magistrate",
        committeeRole: "Chairman, District CSR Coordination Committee",
        email: "collector-sssai@ap.gov.in",
        secondaryEmail: "sss.peshi.collector@gmail.com",
        photoUrl: "img/collector.jpg",
        portraitUrl: "img/collector.jpg",
        kicker: "From the Desk of the District Collector",
        message:
          "Sri Sathya Sai District Administration has established Sri Sathya Sai CSR Connect as a dedicated single-window partnership mechanism. Our objective is to present corporate organisations, philanthropic foundations, and public institutions with rigorously verified, investment-ready development projects. Under the supervision of the District CSR Coordination Committee, every commitment is supported by transparent milestone monitoring, verified utilization certificates, and measurable community outcomes. I invite development partners to join hands with the District Administration in strengthening rural infrastructure and human development across our 32 mandals.",
        updatedAt: new Date().toISOString()
      },
      joint_collector: {
        role: "joint_collector",
        name: "Sri Mantri Mourya Bharadwaj, I.A.S",
        shortName: "Sri M. Mourya Bharadwaj, I.A.S",
        designation: "Joint Collector & Additional District Magistrate, Sri Sathya Sai District",
        shortDesignation: "Joint Collector & Addl. District Magistrate",
        committeeRole: "Vice-Chairman & Nodal Reviewing Authority, District CSR Cell",
        email: "jc-sssai@ap.gov.in",
        secondaryEmail: "sss.peshi.collector@gmail.com",
        photoUrl: "img/joint-collector.jpg",
        portraitUrl: "img/joint-collector.jpg",
        kicker: "From the Desk of the Joint Collector",
        message:
          "Through coordinated line-department convergence and real-time field verification, the District CSR Facilitation Cell ensures that every corporate and philanthropic investment translates into durable public assets. From fluoride-free RO drinking water plants and smart digital classrooms to modernized residential welfare hostels, our administration provides end-to-end technical DPR assistance, expedited administrative clearances, and geo-tagged progress audits across all five revenue divisions.",
        updatedAt: new Date().toISOString()
      }
    },
    successStories: []
  };
}

const portalState = loadPortalState();

function savePortalState() {
  try {
    fs.writeFileSync(PORTAL_STATE_PATH, JSON.stringify(portalState, null, 2), "utf8");
  } catch (_err) {}
}

// In-memory Admin Session Store (Token -> { email, createdAt, expiresAt })
const adminSessions = new Map();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function verifyAdminCredentials(inputEmail, inputPassword) {
  if (typeof inputEmail !== "string" || typeof inputPassword !== "string") return false;
  const expectedEmail = (
    process.env.ADMIN_EMAIL ||
    (portalState.adminAccount && portalState.adminAccount.email) ||
    "sss.peshi.collector@gmail.com"
  )
    .trim()
    .toLowerCase();

  const candidateEmail = inputEmail.trim().toLowerCase();
  if (candidateEmail !== expectedEmail) return false;

  const salt =
    (portalState.adminAccount && portalState.adminAccount.salt) ||
    "9f4b2c8e1d7a6f305b2e4c9a8d1f0e3b";
  const expectedHashHex = (
    process.env.ADMIN_PASSWORD_HASH ||
    (portalState.adminAccount && portalState.adminAccount.scryptHash) ||
    ""
  ).trim();

  if (!expectedHashHex) return false;

  try {
    const candidateKey = crypto.scryptSync(inputPassword, salt, 64);
    const expectedKey = Buffer.from(expectedHashHex, "hex");
    if (candidateKey.length !== expectedKey.length) return false;
    return crypto.timingSafeEqual(candidateKey, expectedKey);
  } catch (_err) {
    return false;
  }
}

function requireAdminAuth(req, res, next) {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ ok: false, error: "Administrator authentication required." });
  }
  const token = authHeader.slice(7).trim();
  const session = adminSessions.get(token);
  if (!session || Date.now() > session.expiresAt) {
    if (session) adminSessions.delete(token);
    return res.status(401).json({ ok: false, error: "Administrator session expired. Please sign in again." });
  }
  req.adminUser = session;
  next();
}

async function notifyCollectorateEmails(subject, payloadFields) {
  try {
    if (typeof fetch !== "function") return;
    await Promise.allSettled(
      OFFICIAL_COLLECTORATE_EMAILS.map((recipient) =>
        fetch(`https://formsubmit.co/ajax/${encodeURIComponent(recipient)}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json"
          },
          body: JSON.stringify({
            _subject: subject,
            _template: "table",
            _captcha: "false",
            ...payloadFields
          })
        })
      )
    );
  } catch (_err) {
    // Non-blocking background notification
  }
}

// In-memory rate limiting bucket
const rateBuckets = new Map();

function clientIp(req) {
  return (
    req.headers["cf-connecting-ip"] ||
    req.headers["cf-connecting-ipv6"] ||
    req.headers["x-forwarded-for"] ||
    req.socket?.remoteAddress ||
    "unknown"
  );
}

function rateLimit(key, limit, windowMs) {
  const now = Date.now();
  let rec = rateBuckets.get(key);
  if (!rec || now - rec.started > windowMs) {
    rec = { started: now, count: 0 };
  }
  rec.count += 1;
  rateBuckets.set(key, rec);
  if (rateBuckets.size > 4000) {
    for (const [k, v] of rateBuckets) {
      if (now - v.started > windowMs) rateBuckets.delete(k);
    }
  }
  return rec.count <= limit;
}

function sanitizeText(str, maxLen = 500) {
  if (typeof str !== "string") return "";
  return str.trim().slice(0, maxLen);
}

function saveOfficerPhotoIfDataUrl(roleKey, dataUrlOrPath) {
  if (typeof dataUrlOrPath !== "string" || !dataUrlOrPath.trim()) return null;
  const trimmed = dataUrlOrPath.trim();

  // If it's a Data URL (e.g. data:image/jpeg;base64,...)
  const match = trimmed.match(/^data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (match) {
    const ext = match[1] === "jpeg" ? "jpg" : match[1];
    const base64Data = match[2];
    const buffer = Buffer.from(base64Data, "base64");
    if (buffer.length > 8 * 1024 * 1024) {
      throw new Error("Uploaded photo exceeds 8MB limit.");
    }
    const safeRole = roleKey === "joint_collector" ? "joint-collector" : "collector";
    const fileName = `${safeRole}.${ext}`;
    const filePath = path.join(__dirname, "img", fileName);
    fs.writeFileSync(filePath, buffer);
    if (safeRole === "collector" && ext === "jpg") {
      try {
        fs.writeFileSync(path.join(__dirname, "img", "collector-portrait.jpg"), buffer);
      } catch (_e) {}
    }
    return `img/${fileName}?v=${Date.now()}`;
  }

  // Otherwise validate relative local path or https image path
  if (
    trimmed.startsWith("img/") ||
    trimmed.startsWith("/img/") ||
    trimmed.startsWith("https://")
  ) {
    return sanitizeText(trimmed, 300);
  }
  return null;
}

// Live EOI proposals and helpdesk inquiries (starts empty — populated strictly from user submissions)
const proposalsStore = [];

const contactMessagesStore = [];

// Active linked Google Form configuration
let linkedGoogleForm = {
  formId: "",
  title: "Sri Sathya Sai District — Departmental CSR Project Proposal Form",
  responderUri: "",
  updatedAt: null
};

// Official Consolidated Abstract (Statement Date: 27.08.2026)
const FUNDS_ABSTRACT_PATH = path.join(__dirname, "data", "csr-funds-2026-08-27.json");

function formatLakhsToBudget(lakhs) {
  const num = Number(lakhs) || 0;
  if (num >= 100) {
    return `₹${(num / 100).toFixed(2)} Crores (₹${num.toFixed(2)} L)`;
  }
  return `₹${num.toFixed(2)} Lakhs`;
}

function makeWorkRecord({
  id,
  fund_type,
  dpr_code,
  constituency,
  mandal,
  title,
  sponsor,
  department,
  sector,
  est_lakhs,
  exp_lakhs,
  status,
  remarks,
  priority
}) {
  const bal_lakhs = Math.max(0, +(est_lakhs - exp_lakhs).toFixed(2));
  const pct =
    status === "Completed"
      ? 100
      : est_lakhs > 0
      ? Math.min(99, Math.round((exp_lakhs / est_lakhs) * 100))
      : 0;
  return {
    id,
    fund_type,
    dpr_code,
    constituency,
    mandal,
    title,
    sector,
    department,
    sponsor,
    budget: formatLakhsToBudget(est_lakhs),
    estimated_cost_lakhs: +est_lakhs.toFixed(2),
    expenditure_lakhs: +exp_lakhs.toFixed(2),
    balance_lakhs: bal_lakhs,
    status,
    progress_pct: pct,
    remarks,
    milestones: `${status} · ${remarks} (Exp: ₹${exp_lakhs.toFixed(2)} L / Est: ₹${est_lakhs.toFixed(2)} L)`,
    beneficiaries: `${mandal} Mandal (${constituency} Constituency)`,
    priority: priority || (status === "In Progress" || status === "Not Started" || status === "Tender Stage" ? "High Priority" : "Medium Priority"),
    components: `${fund_type} Sanctioned Work · Agency/Donor: ${sponsor} · Executing Dept: ${department}. Present Status: ${status} (${remarks}).`,
    outcomes: `Est. Cost ₹${est_lakhs.toFixed(2)} Lakhs | Expenditure Incurred ₹${exp_lakhs.toFixed(2)} Lakhs | Balance ₹${bal_lakhs.toFixed(2)} Lakhs.`,
    source: "District CSR, DMF & P4 Statement (27.08.2026)"
  };
}

// Complete Official Work-wise Register from SSS Dist — Information on CSR, DMF & P4 Funds (dt. 27.08.2026)
// Covers all 92 Works: 20 CSR Works (₹2,431.42 L) + 58 DMF Works (₹1,039.85 L) + 14 P4 Works (₹350.00 L) = ₹3,821.27 Lakhs
const STATIC_PROJECTS = [
  // =========================================================================
  // SECTION 2: DETAILS OF WORKS SANCTIONED UNDER CSR FUNDS (20 Works, ₹2,431.42 L)
  // =========================================================================
  makeWorkRecord({
    id: 1, fund_type: "CSR", dpr_code: "CSR-01",
    constituency: "Penukonda", mandal: "Penukonda",
    title: "Construction of Additional Classrooms at ZPHS, Penukonda",
    sponsor: "KIA India Pvt. Ltd.", department: "School Education & APEWIDC",
    sector: "Smart Education & Skills", est_lakhs: 150.00, exp_lakhs: 150.00,
    status: "Completed", remarks: "Handed over", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 2, fund_type: "CSR", dpr_code: "CSR-02",
    constituency: "Penukonda", mandal: "Somandepalli",
    title: "Provision of RO Water Plants in 10 Government Schools",
    sponsor: "KIA India Pvt. Ltd.", department: "RWS&S & School Education",
    sector: "Healthcare & Sanitation", est_lakhs: 45.00, exp_lakhs: 45.00,
    status: "Completed", remarks: "Functional", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 3, fund_type: "CSR", dpr_code: "CSR-03",
    constituency: "Hindupur", mandal: "Hindupur",
    title: "Upgradation of Dialysis Unit at District Hospital, Hindupur",
    sponsor: "BEL (Bharat Electronics Ltd.)", department: "Medical, Health & APMSIDC",
    sector: "Healthcare & Sanitation", est_lakhs: 120.00, exp_lakhs: 85.00,
    status: "In Progress", remarks: "Equipment installation", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 4, fund_type: "CSR", dpr_code: "CSR-04",
    constituency: "Puttaparthi", mandal: "Puttaparthi",
    title: "Establishment of Digital Classrooms in 15 High Schools",
    sponsor: "Infosys Foundation", department: "School Education Dept",
    sector: "Smart Education & Skills", est_lakhs: 110.50, exp_lakhs: 110.50,
    status: "Completed", remarks: "Operational", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 5, fund_type: "CSR", dpr_code: "CSR-05",
    constituency: "Dharmavaram", mandal: "Dharmavaram",
    title: "Construction of Community Hall and Skill Training Center",
    sponsor: "APGENCO CSR", department: "Skill Development & Municipal Admin",
    sector: "Smart Education & Skills", est_lakhs: 85.00, exp_lakhs: 40.00,
    status: "In Progress", remarks: "Roof level", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 6, fund_type: "CSR", dpr_code: "CSR-06",
    constituency: "Kadiri", mandal: "Kadiri",
    title: "Solar Street Lighting in Major Gram Panchayats",
    sponsor: "NTPC CSR", department: "Panchayati Raj & NREDCAP",
    sector: "Environmental Sustainability", est_lakhs: 95.00, exp_lakhs: 95.00,
    status: "Completed", remarks: "Completed", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 7, fund_type: "CSR", dpr_code: "CSR-07",
    constituency: "Madakasira", mandal: "Madakasira",
    title: "Supply of Medical Equipment to Area Hospital, Madakasira",
    sponsor: "ONGC CSR", department: "Medical & Health Dept (APMSIDC)",
    sector: "Healthcare & Sanitation", est_lakhs: 140.00, exp_lakhs: 75.00,
    status: "In Progress", remarks: "Phase-I supplied", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 8, fund_type: "CSR", dpr_code: "CSR-08",
    constituency: "Penukonda", mandal: "Gorantla",
    title: "Renovation of Primary Health Centre (PHC) Building",
    sponsor: "Hyundai Mobis", department: "Medical & Health Dept",
    sector: "Healthcare & Sanitation", est_lakhs: 65.00, exp_lakhs: 65.00,
    status: "Completed", remarks: "Completed", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 9, fund_type: "CSR", dpr_code: "CSR-09",
    constituency: "Puttaparthi", mandal: "Bukkapatnam",
    title: "Desilting and Strengthening of Bukkapatnam Tank Bund",
    sponsor: "Axis Bank Foundation", department: "Minor Irrigation & Watershed",
    sector: "Environmental Sustainability", est_lakhs: 210.00, exp_lakhs: 115.00,
    status: "In Progress", remarks: "60% work done", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 10, fund_type: "CSR", dpr_code: "CSR-10",
    constituency: "Hindupur", mandal: "Lepakshi",
    title: "Tourist Amenities & Sanitation Complex near Lepakshi Temple",
    sponsor: "HPCL CSR", department: "Tourism & Cultural Affairs",
    sector: "Heritage & Culture", est_lakhs: 135.00, exp_lakhs: 135.00,
    status: "Completed", remarks: "Handed over", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 11, fund_type: "CSR", dpr_code: "CSR-11",
    constituency: "Dharmavaram", mandal: "Bathalapalli",
    title: "Construction of Anganwadi Centers (5 Nos.)",
    sponsor: "SBI Foundation", department: "Women Development & Child Welfare",
    sector: "Gender Equality & Women Care", est_lakhs: 75.00, exp_lakhs: 45.00,
    status: "In Progress", remarks: "3 completed, 2 in progress", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 12, fund_type: "CSR", dpr_code: "CSR-12",
    constituency: "Kadiri", mandal: "Nallamada",
    title: "Check Dam Construction across Local Stream",
    sponsor: "NABARD / CSR", department: "Minor Irrigation & Watershed",
    sector: "Environmental Sustainability", est_lakhs: 115.92, exp_lakhs: 55.00,
    status: "In Progress", remarks: "Foundation completed", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 13, fund_type: "CSR", dpr_code: "CSR-13",
    constituency: "Penukonda", mandal: "Roddam",
    title: "Installation of High Mast Lights at Junctions",
    sponsor: "KIA India Pvt. Ltd.", department: "Panchayati Raj Engineering Dept",
    sector: "Rural Development Projects", est_lakhs: 35.00, exp_lakhs: 35.00,
    status: "Completed", remarks: "Functional", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 14, fund_type: "CSR", dpr_code: "CSR-14",
    constituency: "Madakasira", mandal: "Amarapuram",
    title: "Construction of Girls Hostel Dining Hall",
    sponsor: "REC Foundation", department: "Social & Tribal Welfare Dept",
    sector: "Socio-Economic Welfare Funds", est_lakhs: 90.00, exp_lakhs: 42.50,
    status: "In Progress", remarks: "Brickwork stage", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 15, fund_type: "CSR", dpr_code: "CSR-15",
    constituency: "Puttaparthi", mandal: "Kothacheruvu",
    title: "Provision of Dual Desks to Government Junior College",
    sponsor: "ICICI Foundation", department: "Intermediate & School Education",
    sector: "Smart Education & Skills", est_lakhs: 30.00, exp_lakhs: 30.00,
    status: "Completed", remarks: "Supplied", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 16, fund_type: "CSR", dpr_code: "CSR-16",
    constituency: "Hindupur", mandal: "Chilamathur",
    title: "Development of Model School Infrastructure",
    sponsor: "Tata Trusts", department: "School Education & APEWIDC",
    sector: "Smart Education & Skills", est_lakhs: 180.00, exp_lakhs: 35.00,
    status: "In Progress", remarks: "Work commenced", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 17, fund_type: "CSR", dpr_code: "CSR-17",
    constituency: "Dharmavaram", mandal: "Tadimarri",
    title: "Drinking Water Pipeline Extension to SC Colony",
    sponsor: "L&T Public Charitable Trust", department: "RWS&S Dept",
    sector: "Healthcare & Sanitation", est_lakhs: 60.00, exp_lakhs: 60.00,
    status: "Completed", remarks: "Completed", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 18, fund_type: "CSR", dpr_code: "CSR-18",
    constituency: "Kadiri", mandal: "Tanakal",
    title: "Construction of Compound Wall for ZPHS Tanakal",
    sponsor: "Power Grid Corp.", department: "School Education Dept",
    sector: "Smart Education & Skills", est_lakhs: 40.00, exp_lakhs: 40.00,
    status: "Completed", remarks: "Completed", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 19, fund_type: "CSR", dpr_code: "CSR-19",
    constituency: "Penukonda", mandal: "Parigi",
    title: "Skill Development & Tailoring Training Center for Women",
    sponsor: "KIA India Pvt. Ltd.", department: "Women Development & DRDA",
    sector: "Gender Equality & Women Care", est_lakhs: 50.00, exp_lakhs: 50.00,
    status: "Completed", remarks: "Batches running", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 20, fund_type: "CSR", dpr_code: "CSR-20",
    constituency: "Puttaparthi", mandal: "Nallacheruvu",
    title: "Comprehensive Rural Health & Mobile Clinic Unit",
    sponsor: "Apollo Foundation", department: "Medical & Health Dept",
    sector: "Healthcare & Sanitation", est_lakhs: 600.00, exp_lakhs: 112.00,
    status: "In Progress", remarks: "2 mobile units active", priority: "High Priority"
  }),

  // =========================================================================
  // SECTION 3: DETAILS OF WORKS SANCTIONED UNDER DMF FUNDS (58 Works, ₹1,039.85 L)
  // =========================================================================
  makeWorkRecord({
    id: 21, fund_type: "DMF", dpr_code: "DMF-01",
    constituency: "Penukonda", mandal: "Penukonda",
    title: "CC Road & Side Drains in Mining Affected Habitation, Erramanchi",
    sponsor: "DMF · PR Engg. Dept", department: "PR Engg. Dept",
    sector: "Rural Development Projects", est_lakhs: 25.00, exp_lakhs: 25.00,
    status: "Completed", remarks: "Bill paid", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 22, fund_type: "DMF", dpr_code: "DMF-02",
    constituency: "Penukonda", mandal: "Somandepalli",
    title: "CPWS Scheme Augmentation & Overhead Tank Construction",
    sponsor: "DMF · RWS&S", department: "RWS&S",
    sector: "Healthcare & Sanitation", est_lakhs: 45.00, exp_lakhs: 28.00,
    status: "In Progress", remarks: "Tank slab completed", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 23, fund_type: "DMF", dpr_code: "DMF-03",
    constituency: "Hindupur", mandal: "Lepakshi",
    title: "Construction of Additional Classrooms at MPUP School, Kanchisamudram",
    sponsor: "DMF · APEWIDC", department: "APEWIDC",
    sector: "Smart Education & Skills", est_lakhs: 32.00, exp_lakhs: 32.00,
    status: "Completed", remarks: "Handed over", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 24, fund_type: "DMF", dpr_code: "DMF-04",
    constituency: "Kadiri", mandal: "Kadiri",
    title: "Providing Drinking Water Borewells & Submersible Pumps (8 Nos.)",
    sponsor: "DMF · RWS&S", department: "RWS&S",
    sector: "Healthcare & Sanitation", est_lakhs: 18.50, exp_lakhs: 18.50,
    status: "Completed", remarks: "Commissioned", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 25, fund_type: "DMF", dpr_code: "DMF-05",
    constituency: "Kadiri", mandal: "Gandlapenta",
    title: "BT Road Renewal from Main Road to Quarry Affected Village",
    sponsor: "DMF · R&B Dept", department: "R&B Dept",
    sector: "Rural Development Projects", est_lakhs: 55.00, exp_lakhs: 30.00,
    status: "In Progress", remarks: "WBM completed", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 26, fund_type: "DMF", dpr_code: "DMF-06",
    constituency: "Dharmavaram", mandal: "Dharmavaram",
    title: "Construction of Sub-Centre Building at Kunuthuru",
    sponsor: "DMF · APMSIDC", department: "APMSIDC",
    sector: "Healthcare & Sanitation", est_lakhs: 22.00, exp_lakhs: 12.00,
    status: "In Progress", remarks: "Lintel level", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 27, fund_type: "DMF", dpr_code: "DMF-07",
    constituency: "Madakasira", mandal: "Rolla",
    title: "CC Drain Construction in SC & BC Colonies",
    sponsor: "DMF · PR Engg. Dept", department: "PR Engg. Dept",
    sector: "Socio-Economic Welfare Funds", est_lakhs: 15.00, exp_lakhs: 15.00,
    status: "Completed", remarks: "Completed", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 28, fund_type: "DMF", dpr_code: "DMF-08",
    constituency: "Puttaparthi", mandal: "O.D. Cheruvu",
    title: "Avenue Plantation & Green Belt Development around Quarry Zone",
    sponsor: "DMF · Forest Dept", department: "Forest Dept",
    sector: "Environmental Sustainability", est_lakhs: 20.00, exp_lakhs: 14.00,
    status: "In Progress", remarks: "Maintenance stage", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 29, fund_type: "DMF", dpr_code: "DMF-09",
    constituency: "Penukonda", mandal: "Gorantla",
    title: "Construction of Anganwadi Building with Toilet Facility",
    sponsor: "DMF · PR Engg. Dept", department: "PR Engg. Dept",
    sector: "Gender Equality & Women Care", est_lakhs: 14.00, exp_lakhs: 0.00,
    status: "Not Started", remarks: "Site dispute resolved", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 30, fund_type: "DMF", dpr_code: "DMF-10",
    constituency: "Hindupur", mandal: "Chilamathur",
    title: "Solar Mini Water Supply Scheme in Tribal Thanda",
    sponsor: "DMF · RWS&S", department: "RWS&S",
    sector: "Healthcare & Sanitation", est_lakhs: 16.50, exp_lakhs: 16.50,
    status: "Completed", remarks: "Functional", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 31, fund_type: "DMF", dpr_code: "DMF-11",
    constituency: "Kadiri", mandal: "Nallamada",
    title: "Restoration of Minor Irrigation Tank Sluice & Weir",
    sponsor: "DMF · Irrigation Dept", department: "Irrigation Dept",
    sector: "Environmental Sustainability", est_lakhs: 38.00, exp_lakhs: 20.00,
    status: "In Progress", remarks: "50% completed", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 32, fund_type: "DMF", dpr_code: "DMF-12",
    constituency: "Madakasira", mandal: "Gudibanda",
    title: "Construction of Veterinary Dispensary Compound Wall & Shed",
    sponsor: "DMF · PR Engg. Dept", department: "PR Engg. Dept",
    sector: "Rural Development Projects", est_lakhs: 12.00, exp_lakhs: 0.00,
    status: "Not Started", remarks: "Agreement concluded", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 33, fund_type: "DMF", dpr_code: "DMF-13-58",
    constituency: "All Constituencies", mandal: "Various Mandals (District-wide)",
    title: "Balance 46 Sanctioned Infrastructure, Drinking Water, Health & Education Works under DMF",
    sponsor: "DMF · PR / RWS / APEWIDC / R&B", department: "PR / RWS / APEWIDC / R&B",
    sector: "Rural Development Projects", est_lakhs: 726.85, exp_lakhs: 251.10,
    status: "In Progress", remarks: "17 Comp / 19 Prog / 10 NS (Consolidated abstract)", priority: "High Priority"
  }),

  // =========================================================================
  // SECTION 4: DETAILS OF WORKS SANCTIONED UNDER P4 FUNDS (14 Works, ₹350.00 L)
  // =========================================================================
  makeWorkRecord({
    id: 34, fund_type: "P4", dpr_code: "P4-01",
    constituency: "Puttaparthi", mandal: "Puttaparthi",
    title: "Skill Development & Livelihood Adoption for 100 Bangaru Kutumbams",
    sponsor: "Sri Sathya Sai Central Trust", department: "DRDA & Skill Development (P4)",
    sector: "Smart Education & Skills", est_lakhs: 45.00, exp_lakhs: 30.00,
    status: "In Progress", remarks: "Training ongoing", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 35, fund_type: "P4", dpr_code: "P4-02",
    constituency: "Penukonda", mandal: "Penukonda",
    title: "Micro-Enterprise & Dairy Unit Support to 50 Adopted Families",
    sponsor: "KIA Employee Welfare Assoc.", department: "Animal Husbandry & DRDA (P4)",
    sector: "Rural Development Projects", est_lakhs: 35.00, exp_lakhs: 35.00,
    status: "Completed", remarks: "Units grounded", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 36, fund_type: "P4", dpr_code: "P4-03",
    constituency: "Hindupur", mandal: "Hindupur",
    title: "Smart Learning Lab & Career Guidance Center for Meritorious Students",
    sponsor: "Hindupur Industrialists Forum", department: "School Education Dept (P4)",
    sector: "Smart Education & Skills", est_lakhs: 25.00, exp_lakhs: 25.00,
    status: "Completed", remarks: "Operational", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 37, fund_type: "P4", dpr_code: "P4-04",
    constituency: "Dharmavaram", mandal: "Dharmavaram",
    title: "Handloom Weaver Modern Loom & Yarn Support Initiative",
    sponsor: "Silk Weavers Co-op & NRI Group", department: "Handlooms & Textiles Dept (P4)",
    sector: "Gender Equality & Women Care", est_lakhs: 40.00, exp_lakhs: 18.00,
    status: "In Progress", remarks: "45 looms distributed", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 38, fund_type: "P4", dpr_code: "P4-05",
    constituency: "Kadiri", mandal: "Kadiri",
    title: "Nutrition & Maternal Health Support Kit for Adopted Households",
    sponsor: "Kadiri Medical Practitioners Assoc.", department: "Women & Child Welfare / Health (P4)",
    sector: "Healthcare & Sanitation", est_lakhs: 18.00, exp_lakhs: 10.00,
    status: "In Progress", remarks: "Monthly distribution", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 39, fund_type: "P4", dpr_code: "P4-06",
    constituency: "Madakasira", mandal: "Madakasira",
    title: "Horticulture & Drip Irrigation Support for Smallholder Farmers",
    sponsor: "Agri-Business Margadarsi Group", department: "Agriculture & Horticulture Dept (P4)",
    sector: "Environmental Sustainability", est_lakhs: 30.00, exp_lakhs: 7.50,
    status: "In Progress", remarks: "25 acres covered", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 40, fund_type: "P4", dpr_code: "P4-07",
    constituency: "Puttaparthi", mandal: "Bukkapatnam",
    title: "Community Library & Digital Literacy Center",
    sponsor: "NRI Alumni Association", department: "Public Libraries & Education (P4)",
    sector: "Smart Education & Skills", est_lakhs: 15.00, exp_lakhs: 0.00,
    status: "Completed", remarks: "Books & PCs donated in-kind", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 41, fund_type: "P4", dpr_code: "P4-08",
    constituency: "Penukonda", mandal: "Somandepalli",
    title: "Solar Cold Storage Unit for Farmer Producer Organization (FPO)",
    sponsor: "Industrial Partner Consortium", department: "Agriculture & NREDCAP (P4)",
    sector: "Incubators, R&D & SDGs", est_lakhs: 32.00, exp_lakhs: 0.00,
    status: "In Progress", remarks: "Civil foundation done", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 42, fund_type: "P4", dpr_code: "P4-09",
    constituency: "Hindupur", mandal: "Lepakshi",
    title: "Artisan Craft Promotion & Marketing Kiosk",
    sponsor: "Tourism & Craft Trust", department: "Tourism & Handicrafts (P4)",
    sector: "Heritage & Culture", est_lakhs: 20.00, exp_lakhs: 0.00,
    status: "Completed", remarks: "Kiosk inaugurated", priority: "Medium Priority"
  }),
  makeWorkRecord({
    id: 43, fund_type: "P4", dpr_code: "P4-10",
    constituency: "Dharmavaram", mandal: "Bathalapalli",
    title: "Vocational Tailoring & Garment Unit for SHG Women",
    sponsor: "RDT / Local Philanthropists", department: "DRDA & Women Welfare (P4)",
    sector: "Gender Equality & Women Care", est_lakhs: 22.00, exp_lakhs: 0.00,
    status: "In Progress", remarks: "Machines procured", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 44, fund_type: "P4", dpr_code: "P4-11",
    constituency: "Kadiri", mandal: "Amadagur",
    title: "Water Harvesting & Farm Pond Excavation Support",
    sponsor: "Local Margadarsi Donors", department: "Watershed & Agriculture Dept (P4)",
    sector: "Environmental Sustainability", est_lakhs: 18.00, exp_lakhs: 0.00,
    status: "Not Started", remarks: "Beneficiary selection", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 45, fund_type: "P4", dpr_code: "P4-12",
    constituency: "Madakasira", mandal: "Agali",
    title: "School Transportation & Bicycle Distribution for Girl Students",
    sponsor: "District Chamber of Commerce", department: "School Education Dept (P4)",
    sector: "Smart Education & Skills", est_lakhs: 14.00, exp_lakhs: 0.00,
    status: "Not Started", remarks: "Indent finalized", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 46, fund_type: "P4", dpr_code: "P4-13",
    constituency: "Puttaparthi", mandal: "Kothacheruvu",
    title: "Integrated Rural Sanitation & Solid Waste Processing Shed",
    sponsor: "Green Earth Foundation", department: "Panchayati Raj & Swachh Andhra (P4)",
    sector: "Healthcare & Sanitation", est_lakhs: 20.00, exp_lakhs: 0.00,
    status: "Tender Stage", remarks: "Quotation called", priority: "High Priority"
  }),
  makeWorkRecord({
    id: 47, fund_type: "P4", dpr_code: "P4-14",
    constituency: "Penukonda", mandal: "Gorantla",
    title: "Youth Sports Arena & Gymnasium Equipment",
    sponsor: "Corporate Sports Trust", department: "District Sports Authority (P4)",
    sector: "Rural & Olympic Sports", est_lakhs: 16.00, exp_lakhs: 0.00,
    status: "Tender Stage", remarks: "Vendor evaluation", priority: "High Priority"
  })
];

// Live mutable project bank initialized with the 27.08.2026 official works
const projectsStore = [...STATIC_PROJECTS];
const syncedFormResponseIds = new Set();

// 1. Health check
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    platform: "node-express",
    portal: "srisathyasai-csr",
    status: "operational"
  });
});

// 1a. Consolidated Abstract of CSR, DMF & P4 Funds (Statement Date: 27.08.2026)
app.get("/api/funds-summary", (_req, res) => {
  try {
    if (fs.existsSync(FUNDS_ABSTRACT_PATH)) {
      const raw = JSON.parse(fs.readFileSync(FUNDS_ABSTRACT_PATH, "utf8"));
      return res.json({ ok: true, ...raw });
    }
  } catch (_err) {}
  return res.json({
    ok: true,
    as_of: "2026-08-27",
    statement_date: "27.08.2026",
    totals: {
      works: 92,
      estimated_cost_lakhs: 3821.27,
      expenditure_lakhs: 1797.6,
      balance_lakhs: 2023.67,
      completed: 37,
      in_progress: 39,
      not_started: 14,
      tender_stage: 2
    }
  });
});

// 1b. Firebase configuration endpoint for client-side Google Workspace OAuth
app.get("/api/firebase-config", (_req, res) => {
  try {
    const configPath = path.join(__dirname, "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, "utf8");
      return res.json({ ok: true, config: JSON.parse(raw) });
    }
  } catch (_err) {}
  return res.status(404).json({ ok: false, error: "Firebase config not found" });
});

// 1c. Official Collector & Joint Collector Profiles API
app.get("/api/officers", (_req, res) => {
  res.json({
    ok: true,
    officers: portalState.officers,
    officialEmails: OFFICIAL_COLLECTORATE_EMAILS
  });
});

app.put("/api/officers", requireAdminAuth, (req, res) => {
  const body = req.body || {};
  try {
    for (const roleKey of ["collector", "joint_collector"]) {
      const incoming = body[roleKey];
      if (!incoming || typeof incoming !== "object") continue;

      const current = portalState.officers[roleKey] || {};
      const updatedName = sanitizeText(incoming.name || current.name, 140);
      const updatedShortName = sanitizeText(incoming.shortName || updatedName, 100);
      const updatedDesignation = sanitizeText(incoming.designation || current.designation, 180);
      const updatedShortDesignation = sanitizeText(
        incoming.shortDesignation || current.shortDesignation || updatedDesignation,
        120
      );
      const updatedCommitteeRole = sanitizeText(
        incoming.committeeRole || current.committeeRole,
        160
      );
      const updatedEmail = sanitizeText(incoming.email || current.email, 120).toLowerCase();
      const updatedSecondaryEmail = sanitizeText(
        incoming.secondaryEmail !== undefined ? incoming.secondaryEmail : current.secondaryEmail,
        120
      ).toLowerCase();
      const updatedKicker = sanitizeText(incoming.kicker || current.kicker, 120);
      const updatedMessage = sanitizeText(incoming.message || current.message, 2500);

      let photoUrl = current.photoUrl;
      if (incoming.photoDataUrl) {
        const savedPath = saveOfficerPhotoIfDataUrl(roleKey, incoming.photoDataUrl);
        if (savedPath) photoUrl = savedPath;
      } else if (incoming.photoUrl) {
        const validatedPath = saveOfficerPhotoIfDataUrl(roleKey, incoming.photoUrl);
        if (validatedPath) photoUrl = validatedPath;
      }

      portalState.officers[roleKey] = {
        ...current,
        role: roleKey,
        name: updatedName || current.name,
        shortName: updatedShortName || current.shortName,
        designation: updatedDesignation || current.designation,
        shortDesignation: updatedShortDesignation || current.shortDesignation,
        committeeRole: updatedCommitteeRole || current.committeeRole,
        email: EMAIL_RE.test(updatedEmail) ? updatedEmail : current.email,
        secondaryEmail:
          !updatedSecondaryEmail || EMAIL_RE.test(updatedSecondaryEmail)
            ? updatedSecondaryEmail
            : current.secondaryEmail,
        photoUrl,
        portraitUrl: photoUrl,
        kicker: updatedKicker || current.kicker,
        message: updatedMessage || current.message,
        updatedAt: new Date().toISOString()
      };
    }

    savePortalState();
    return res.json({
      ok: true,
      officers: portalState.officers,
      message: "Collector and Joint Collector profiles updated across the portal."
    });
  } catch (err) {
    return res.status(400).json({
      ok: false,
      error: err.message || "Unable to update officer profiles."
    });
  }
});

// 1d. District CSR Success Stories API
app.get("/api/success-stories", (_req, res) => {
  res.json({
    ok: true,
    data: portalState.successStories || [],
    count: (portalState.successStories || []).length
  });
});

app.post("/api/success-stories", requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const title = sanitizeText(body.title, 200);
  const mandal = sanitizeText(body.mandal, 140);
  const sector = sanitizeText(body.sector, 120);
  const partner = sanitizeText(body.partner || "Corporate CSR Partner", 160);
  const outlay = sanitizeText(body.outlay, 80);
  const beneficiaries = sanitizeText(body.beneficiaries, 160);
  const completedDate = sanitizeText(body.completedDate || "Commissioned 2026", 80);
  const impactMetric = sanitizeText(body.impactMetric, 160);
  const beforeState = sanitizeText(body.beforeState, 800);
  const afterState = sanitizeText(body.afterState, 800);
  const quote = sanitizeText(body.quote, 600);
  const quoteAuthor = sanitizeText(body.quoteAuthor || "District CSR Partner Representative", 140);

  if (title.length < 4 || !mandal || !sector || !outlay || !afterState) {
    return res.status(400).json({
      ok: false,
      error: "Please provide Title, Mandal, Sector, Outlay, and After-Intervention Impact."
    });
  }

  const stories = portalState.successStories || [];
  const nextId = stories.reduce((max, s) => Math.max(max, Number(s.id) || 0), 0) + 1;
  const code = sanitizeText(body.code, 30) || `CSR-WORK-${String(nextId).padStart(2, "0")}`;

  const newStory = {
    id: nextId,
    code,
    title,
    mandal,
    sector,
    partner,
    outlay,
    beneficiaries: beneficiaries || "District Community Residents",
    completedDate,
    impactMetric: impactMetric || "100% Verified Asset Commissioning",
    beforeState: beforeState || "Baseline infrastructure gap identified by District CSR Cell.",
    afterState,
    quote:
      quote ||
      "Implemented through single-window facilitation and audited Utilization Certificates from the District Collectorate.",
    quoteAuthor
  };

  stories.unshift(newStory);
  portalState.successStories = stories;
  savePortalState();

  return res.status(201).json({
    ok: true,
    story: newStory,
    data: portalState.successStories,
    message: "Success story published to homepage."
  });
});

app.put("/api/success-stories/:id", requireAdminAuth, (req, res) => {
  const storyId = Number(req.params.id);
  const stories = portalState.successStories || [];
  const idx = stories.findIndex((s) => Number(s.id) === storyId);
  if (idx === -1) {
    return res.status(404).json({ ok: false, error: "Success story not found." });
  }
  const body = req.body || {};
  const existing = stories[idx];
  stories[idx] = {
    ...existing,
    title: sanitizeText(body.title || existing.title, 200),
    mandal: sanitizeText(body.mandal || existing.mandal, 140),
    sector: sanitizeText(body.sector || existing.sector, 120),
    partner: sanitizeText(body.partner || existing.partner, 160),
    outlay: sanitizeText(body.outlay || existing.outlay, 80),
    beneficiaries: sanitizeText(body.beneficiaries || existing.beneficiaries, 160),
    completedDate: sanitizeText(body.completedDate || existing.completedDate, 80),
    impactMetric: sanitizeText(body.impactMetric || existing.impactMetric, 160),
    beforeState: sanitizeText(body.beforeState || existing.beforeState, 800),
    afterState: sanitizeText(body.afterState || existing.afterState, 800),
    quote: sanitizeText(body.quote || existing.quote, 600),
    quoteAuthor: sanitizeText(body.quoteAuthor || existing.quoteAuthor, 140)
  };
  savePortalState();
  return res.json({ ok: true, story: stories[idx], data: stories });
});

app.delete("/api/success-stories/:id", requireAdminAuth, (req, res) => {
  const storyId = Number(req.params.id);
  const stories = portalState.successStories || [];
  const filtered = stories.filter((s) => Number(s.id) !== storyId);
  if (filtered.length === stories.length) {
    return res.status(404).json({ ok: false, error: "Success story not found." });
  }
  portalState.successStories = filtered;
  savePortalState();
  return res.json({ ok: true, data: portalState.successStories });
});

// 1e. Admin Authentication & Portal Management Endpoints
app.post("/api/admin/login", (req, res) => {
  const ip = clientIp(req);
  if (!rateLimit("admin_login:" + ip, 15, 15 * 60 * 1000)) {
    return res.status(429).json({
      ok: false,
      error: "Too many sign-in attempts. Please wait a few minutes and try again."
    });
  }

  const body = req.body || {};
  const email = sanitizeText(body.email, 120);
  const password = typeof body.password === "string" ? body.password : "";

  if (!verifyAdminCredentials(email, password)) {
    return res.status(401).json({
      ok: false,
      error: "Invalid administrator email or password."
    });
  }

  const token = crypto.randomBytes(32).toString("hex");
  const now = Date.now();
  const session = {
    email: email.toLowerCase(),
    role: "District Collectorate Peshi Administrator",
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS
  };
  adminSessions.set(token, session);

  return res.json({
    ok: true,
    token,
    admin: {
      email: session.email,
      role: session.role
    }
  });
});

app.post("/api/admin/logout", requireAdminAuth, (req, res) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.slice(7).trim();
  adminSessions.delete(token);
  return res.json({ ok: true });
});

app.get("/api/admin/me", requireAdminAuth, (req, res) => {
  return res.json({
    ok: true,
    admin: {
      email: req.adminUser.email,
      role: req.adminUser.role
    }
  });
});

app.get("/api/admin/proposals", requireAdminAuth, (_req, res) => {
  return res.json({
    ok: true,
    proposals: proposalsStore,
    inquiries: contactMessagesStore
  });
});

app.patch("/api/admin/proposals/:id", requireAdminAuth, (req, res) => {
  const id = Number(req.params.id);
  const body = req.body || {};
  const recordType = body.recordType === "inquiry" ? "inquiry" : "proposal";
  const newStatus = sanitizeText(body.status, 60);

  if (recordType === "inquiry") {
    const item = contactMessagesStore.find((c) => Number(c.id) === id);
    if (!item) return res.status(404).json({ ok: false, error: "Inquiry not found." });
    if (newStatus) item.status = newStatus;
    return res.json({ ok: true, item });
  }

  const proposal = proposalsStore.find((p) => Number(p.id) === id);
  if (!proposal) return res.status(404).json({ ok: false, error: "Proposal docket not found." });
  if (newStatus) proposal.status = newStatus;
  if (body.sponsor_status) proposal.sponsor_status = sanitizeText(body.sponsor_status, 80);
  return res.json({ ok: true, proposal });
});

// 2. Proposal Submission (EoI Form)
app.post("/api/proposals", (req, res) => {
  const ip = clientIp(req);
  if (!rateLimit("eoi:" + ip, 15, 60 * 60 * 1000)) {
    return res
      .status(429)
      .json({ ok: false, error: "Too many proposals submitted from this network. Please try again later." });
  }

  const body = req.body || {};

  if (body.fax_number_leave_blank || body.website_url_hp) {
    return res.status(201).json({
      ok: true,
      id: "RECORDED",
      note: "Filtered"
    });
  }

  const company_name = sanitizeText(body.company_name || body.org_name, 200);
  const contact_person = sanitizeText(body.contact_person, 120);
  const email = sanitizeText(body.email, 120).toLowerCase();
  const phone = sanitizeText(body.phone, 40);
  const sector = sanitizeText(body.sector, 80);
  const outlay_amount = sanitizeText(body.outlay_amount, 80);
  const location = sanitizeText(body.location || "Sri Sathya Sai District", 120);
  const details = sanitizeText(body.details, 1000) || null;
  const consent_given =
    body.consent_given === true || body.consent_given === 1 || body.consent_given === "1";

  if (!consent_given) {
    return res.status(400).json({
      ok: false,
      error: "Affirmative consent under the Digital Personal Data Protection Act, 2023 is required."
    });
  }
  if (
    company_name.length < 2 ||
    contact_person.length < 2 ||
    !EMAIL_RE.test(email) ||
    !phone ||
    !sector ||
    !outlay_amount
  ) {
    return res.status(400).json({
      ok: false,
      error: "Please complete all required proposal fields."
    });
  }
  if (!PHONE_RE.test(phone) || phone.replace(/\D/g, "").length < 10) {
    return res.status(400).json({
      ok: false,
      error: "Enter a valid phone number with at least 10 digits."
    });
  }

  const newId = proposalsStore.length + 1;
  const referenceId = `SSS-CSR-${String(newId).padStart(4, "0")}`;
  const createdAt = new Date().toISOString();
  const proposalRecord = {
    id: newId,
    referenceId,
    company_name,
    contact_person,
    email,
    phone,
    sector,
    outlay_amount,
    location,
    details,
    consent_given: 1,
    recipients: OFFICIAL_COLLECTORATE_EMAILS,
    status: "Submitted",
    sponsor_status: "Received",
    created_at: createdAt
  };
  proposalsStore.unshift(proposalRecord);

  const mailSubject = `[CSR Connect EoI - ${referenceId}] ${company_name} (${sector})`;
  const mailBody = [
    `Sri Sathya Sai District CSR Connect — Expression of Interest (Form CSR-01)`,
    `Docket Reference: ${referenceId}`,
    `Submitted At: ${createdAt}`,
    ``,
    `Organisation / Trust Name: ${company_name}`,
    `Authorized Signatory / Contact Person: ${contact_person}`,
    `Official Email: ${email}`,
    `Contact Number: ${phone}`,
    `Schedule VII Priority Sector: ${sector}`,
    `Indicative CSR Outlay: ${outlay_amount}`,
    `Project / Mandal Preference: ${details || "General Expression of Interest"}`
  ].join("\n");

  const mailtoUrl = `mailto:${OFFICIAL_COLLECTORATE_EMAILS.join(",")}?subject=${encodeURIComponent(
    mailSubject
  )}&body=${encodeURIComponent(mailBody)}`;

  // Trigger non-blocking email notification to collector-sssai@ap.gov.in, jc-sssai@ap.gov.in, and sss.peshi.collector@gmail.com
  notifyCollectorateEmails(mailSubject, {
    Docket_Reference: referenceId,
    Organisation_Name: company_name,
    Contact_Person: contact_person,
    Official_Email: email,
    Contact_Number: phone,
    Schedule_VII_Sector: sector,
    Indicative_CSR_Outlay: outlay_amount,
    Project_Mandal_Preference: details || "General Expression of Interest",
    Submitted_At: createdAt
  });

  return res.status(201).json({
    ok: true,
    id: referenceId,
    recipients: OFFICIAL_COLLECTORATE_EMAILS,
    mailtoUrl,
    message:
      "Your Expression of Interest has been registered and forwarded to collector-sssai@ap.gov.in, jc-sssai@ap.gov.in, and sss.peshi.collector@gmail.com."
  });
});

// 3. Contact Us / Helpdesk Form Submission
app.post("/api/contact", (req, res) => {
  const ip = clientIp(req);
  if (!rateLimit("contact:" + ip, 10, 60 * 60 * 1000)) {
    return res.status(429).json({
      ok: false,
      error: "Too many contact submissions from this network. Please try again later."
    });
  }

  const body = req.body || {};

  if (body.company_website || body.partner_website || body.fax_field || body.fax_number_leave_blank) {
    return res.status(201).json({
      ok: true,
      id: "RECORDED"
    });
  }

  const name = sanitizeText(body.name, 120);
  const email = sanitizeText(body.email, 120).toLowerCase();
  const phone = sanitizeText(body.phone, 40) || null;
  const subject = sanitizeText(body.subject || "General Inquiry", 150);
  const message = sanitizeText(body.message, 2000);
  const consent_given =
    body.consent_given === true || body.consent_given === 1 || body.consent_given === "1";

  if (!consent_given) {
    return res.status(400).json({
      ok: false,
      error: "Consent under DPDP Act, 2023 is required."
    });
  }
  if (name.length < 2 || !EMAIL_RE.test(email) || message.length < 10) {
    return res.status(400).json({
      ok: false,
      error: "Please provide your name, a valid email, and a message of at least 10 characters."
    });
  }

  const newId = contactMessagesStore.length + 1;
  const referenceId = `SSS-HLP-${String(newId).padStart(4, "0")}`;
  const createdAt = new Date().toISOString();
  contactMessagesStore.unshift({
    id: newId,
    referenceId,
    name,
    email,
    phone,
    subject,
    message,
    consent_given: 1,
    recipients: OFFICIAL_COLLECTORATE_EMAILS,
    status: "Received",
    created_at: createdAt
  });

  notifyCollectorateEmails(`[CSR Helpdesk Inquiry - ${referenceId}] ${subject}`, {
    Ticket_Reference: referenceId,
    Sender_Name: name,
    Sender_Email: email,
    Phone: phone || "N/A",
    Subject_Category: subject,
    Message: message,
    Submitted_At: createdAt
  });

  return res.status(201).json({
    ok: true,
    id: referenceId,
    recipients: OFFICIAL_COLLECTORATE_EMAILS,
    message:
      "Thank you for reaching out. Your inquiry has been forwarded to collector-sssai@ap.gov.in, jc-sssai@ap.gov.in, and sss.peshi.collector@gmail.com."
  });
});

// 4. Public Projects Directory (CSR Project Bank)
app.get("/api/projects", (req, res) => {
  const sectorFilter = req.query.sector;
  const priorityFilter = req.query.priority;
  const mandalFilter = req.query.mandal;

  let filtered = [...projectsStore];
  if (sectorFilter && sectorFilter !== "all") {
    filtered = filtered.filter((p) =>
      p.sector.toLowerCase().includes(String(sectorFilter).toLowerCase())
    );
  }
  if (priorityFilter && priorityFilter !== "all") {
    filtered = filtered.filter((p) => p.priority === priorityFilter);
  }
  if (mandalFilter && mandalFilter !== "all") {
    filtered = filtered.filter((p) =>
      p.mandal.toLowerCase().includes(String(mandalFilter).toLowerCase())
    );
  }

  res.json({ ok: true, data: filtered, count: filtered.length, linkedForm: linkedGoogleForm });
});

// 4b. Direct Departmental Project Submission (On-Website Form -> Automatically publishes to Available Projects)
app.post("/api/projects", requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const title = sanitizeText(body.title, 200);
  const department = sanitizeText(body.department || "District Line Department", 150);
  const mandal = sanitizeText(body.mandal, 120);
  const sector = sanitizeText(body.sector, 120);
  const budget = sanitizeText(body.budget, 80);
  const beneficiaries = sanitizeText(body.beneficiaries, 150);
  const priority = sanitizeText(body.priority || "High Priority", 40);
  const components = sanitizeText(body.components, 1200);
  const outcomes = sanitizeText(body.outcomes, 1200);

  if (title.length < 4 || !mandal || !sector || !budget || !components) {
    return res.status(400).json({
      ok: false,
      error: "Please fill out Project Title, Mandal, Schedule VII Sector, Indicative Budget, and Project Components."
    });
  }

  const nextId = projectsStore.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
  const dprCode =
    sanitizeText(body.dpr_code, 30) ||
    `DPR-DEPT-${String(nextId).padStart(2, "0")}`;

  const newProject = {
    id: nextId,
    title,
    department,
    mandal,
    sector,
    budget,
    sponsor: sanitizeText(body.sponsor || "Open for Adoption", 100),
    status: sanitizeText(body.status || "Proposed", 40),
    progress_pct: Number(body.progress_pct) || 0,
    milestones: `Submitted by ${department} via Departmental Intake Form`,
    beneficiaries: beneficiaries || "District Community Beneficiaries",
    priority: priority === "Medium Priority" ? "Medium Priority" : "High Priority",
    components,
    outcomes: outcomes || "Verified community development outcomes monitored by District CSR Cell.",
    dpr_code: dprCode,
    source: body.source || "Department Form Submission",
    created_at: new Date().toISOString()
  };

  projectsStore.unshift(newProject);

  return res.status(201).json({
    ok: true,
    project: newProject,
    count: projectsStore.length,
    message: "Departmental CSR proposal published to Available Projects."
  });
});

// 4b-admin. Admin Edit & Delete CSR Project Bank Items
app.put("/api/projects/:id", requireAdminAuth, (req, res) => {
  const projectId = Number(req.params.id);
  const idx = projectsStore.findIndex((p) => Number(p.id) === projectId);
  if (idx === -1) {
    return res.status(404).json({ ok: false, error: "Project not found." });
  }
  const body = req.body || {};
  const existing = projectsStore[idx];
  projectsStore[idx] = {
    ...existing,
    title: sanitizeText(body.title || existing.title, 200),
    mandal: sanitizeText(body.mandal || existing.mandal, 120),
    sector: sanitizeText(body.sector || existing.sector, 120),
    department: sanitizeText(body.department || existing.department, 150),
    budget: sanitizeText(body.budget || existing.budget, 80),
    beneficiaries: sanitizeText(body.beneficiaries || existing.beneficiaries, 150),
    priority:
      body.priority === "Medium Priority"
        ? "Medium Priority"
        : body.priority === "High Priority"
        ? "High Priority"
        : existing.priority,
    status: sanitizeText(body.status || existing.status, 40),
    sponsor: sanitizeText(body.sponsor || existing.sponsor, 100),
    components: sanitizeText(body.components || existing.components, 1200),
    outcomes: sanitizeText(body.outcomes || existing.outcomes, 1200),
    dpr_code: sanitizeText(body.dpr_code || existing.dpr_code, 30)
  };
  return res.json({ ok: true, project: projectsStore[idx], data: projectsStore });
});

app.delete("/api/projects/:id", requireAdminAuth, (req, res) => {
  const projectId = Number(req.params.id);
  const idx = projectsStore.findIndex((p) => Number(p.id) === projectId);
  if (idx === -1) {
    return res.status(404).json({ ok: false, error: "Project not found." });
  }
  projectsStore.splice(idx, 1);
  return res.json({ ok: true, count: projectsStore.length, data: projectsStore });
});

// 4c. Sync Google Forms Responses into CSR Project Bank
app.post("/api/projects/sync-forms", requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const incomingProjects = Array.isArray(body.projects)
    ? body.projects
    : Array.isArray(body.responses)
      ? body.responses
      : [];
  let addedCount = 0;
  const addedProjects = [];

  for (const item of incomingProjects) {
    const responseId = sanitizeText(item.responseId, 120);
    if (responseId && syncedFormResponseIds.has(responseId)) {
      continue;
    }

    const title = sanitizeText(item.title, 200);
    if (!title) continue;

    const mandal = sanitizeText(item.mandal || "Sri Sathya Sai District", 120);
    const exists = projectsStore.some(
      (p) =>
        p.title.toLowerCase() === title.toLowerCase() &&
        p.mandal.toLowerCase() === mandal.toLowerCase()
    );
    if (exists) {
      if (responseId) syncedFormResponseIds.add(responseId);
      continue;
    }

    const nextId = projectsStore.reduce((max, p) => Math.max(max, Number(p.id) || 0), 0) + 1;
    const department = sanitizeText(item.department || "Google Forms Department Submission", 150);
    const sector = sanitizeText(item.sector || "Rural Development Projects", 120);
    const budget = sanitizeText(item.budget || "As per Departmental Estimate", 80);
    const beneficiaries = sanitizeText(item.beneficiaries || "Rural Community Residents", 150);
    const priority =
      sanitizeText(item.priority, 40) === "Medium Priority"
        ? "Medium Priority"
        : "High Priority";
    const components = sanitizeText(
      item.components || "Departmental infrastructure and equipment components as specified in Google Form submission.",
      1200
    );
    const outcomes = sanitizeText(
      item.outcomes || "Measurable community outcomes tracked under District Collectorate supervision.",
      1200
    );
    const dprCode =
      sanitizeText(item.dpr_code, 30) ||
      `DPR-GF-${String(nextId).padStart(2, "0")}`;

    const syncedProject = {
      id: nextId,
      title,
      department,
      mandal,
      sector,
      budget,
      sponsor: "Open for Adoption",
      status: "Proposed",
      progress_pct: 0,
      milestones: `Synced from Google Forms (${department})`,
      beneficiaries,
      priority,
      components,
      outcomes,
      dpr_code: dprCode,
      source: "Google Forms Sync",
      responseId: responseId || null,
      created_at: item.createTime || new Date().toISOString()
    };

    if (responseId) syncedFormResponseIds.add(responseId);
    projectsStore.unshift(syncedProject);
    addedProjects.push(syncedProject);
    addedCount += 1;
  }

  return res.json({
    ok: true,
    addedCount,
    addedProjects,
    totalCount: projectsStore.length,
    data: projectsStore
  });
});

// 4d. Get or Update Linked Google Form Metadata
app.get("/api/forms/config", (_req, res) => {
  res.json({ ok: true, linkedForm: linkedGoogleForm });
});

app.post("/api/forms/config", requireAdminAuth, (req, res) => {
  const body = req.body || {};
  const formId = sanitizeText(body.formId, 160);
  const title = sanitizeText(
    body.title || "Sri Sathya Sai District — Departmental CSR Project Proposal Form",
    200
  );
  const responderUri = sanitizeText(body.responderUri, 400);

  linkedGoogleForm = {
    formId,
    title,
    responderUri,
    updatedAt: new Date().toISOString()
  };

  res.json({ ok: true, linkedForm: linkedGoogleForm });
});

// 5. Public Auth Fallback
app.use(["/api/auth", "/api/me"], (_req, res) => {
  res.json({
    ok: false,
    message: "Public portal access is open. Administrator login uses /api/admin/login.",
    user: null
  });
});

// Guard against hidden or sensitive config/source access
app.use((req, res, next) => {
  const lowerPath = req.path.toLowerCase();
  if (
    lowerPath.startsWith("/.") ||
    lowerPath.startsWith("/src/") ||
    lowerPath.startsWith("/migrations/") ||
    lowerPath.includes("portal-state.json") ||
    lowerPath.endsWith(".env") ||
    lowerPath.endsWith(".jsonc") ||
    lowerPath.endsWith(".sql")
  ) {
    return res.status(403).json({ ok: false, error: "Forbidden" });
  }
  next();
});

// Serve /public/assets at both /assets and /public/assets so attached PDFs & media resolve cleanly
app.use("/assets", express.static(path.join(__dirname, "public", "assets")));
app.use("/public/assets", express.static(path.join(__dirname, "public", "assets")));

// Clean URL routes & redirects matching _redirects
const cleanRoutes = {
  "/projects": "projects.html",
  "/about": "about-district.html",
  "/about-district": "about-district.html",
  "/privacy-policy": "privacy-policy.html",
  "/contact-us": "contact-us.html",
  "/website-policies": "website-policies.html",
  "/sitemap": "sitemap.html"
};

for (const [routePath, fileName] of Object.entries(cleanRoutes)) {
  app.get(routePath, (_req, res) => {
    res.sendFile(path.join(__dirname, fileName));
  });
}

app.get("/contact", (_req, res) => res.redirect(301, "/contact-us.html"));
app.get("/login", (_req, res) => res.redirect(301, "/?admin=1"));
app.get("/dashboard", (_req, res) => res.redirect(301, "/?admin=1"));

// Static Asset Serving
app.use(express.static(path.join(__dirname)));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Sri Sathya Sai CSR Portal server running on http://0.0.0.0:${PORT}`);
});
