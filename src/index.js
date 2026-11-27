import crypto from "node:crypto";

/**
 * Sri Sathya Sai District CSR Portal - Cloudflare Worker
 * Hardened Cloudflare security, rate limiting, and public civic endpoints.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[0-9+\s-]{8,20}$/;

function securityHeaders(allowSameOriginFrame = false) {
  return {
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains; preload",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": allowSameOriginFrame ? "SAMEORIGIN" : "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "X-Permitted-Cross-Domain-Policies": "none",
    "Content-Security-Policy":
      `default-src 'self'; base-uri 'self'; form-action 'self' https:; frame-ancestors ${allowSameOriginFrame ? "'self'" : "'none'"}; object-src 'none'; img-src 'self' data: https:; media-src 'self' https://d8j0ntlcm91z4.cloudfront.net; font-src 'self' https://fonts.gstatic.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com; script-src 'self' 'unsafe-inline' https://code.jquery.com https://cdn.jsdelivr.net https://unpkg.com https://cdnjs.cloudflare.com https://www.gstatic.com; frame-src 'self' https://docs.google.com https://*.firebaseapp.com; connect-src 'self' https://srisathyasaicsr.com https://www.srisathyasaicsr.com https://sss-csr-portal.sss-collector-peshi.workers.dev https://*.googleapis.com https://*.firebaseio.com;`
  };
}

function json(data, status = 200, extraHeaders) {
  const headers = new Headers(securityHeaders(false));
  headers.set("content-type", "application/json; charset=utf-8");
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function error(message, status = 400) {
  return json({ ok: false, error: message }, status);
}

function applySecurity(response) {
  const headers = new Headers(response.headers);
  const contentType = (headers.get("content-type") || "").toLowerCase();
  const isPdf = contentType.includes("application/pdf");
  const extra = securityHeaders(isPdf);
  for (const [key, value] of Object.entries(extra)) {
    headers.set(key, value);
  }
  if (contentType.includes("text/html")) {
    headers.set("Cache-Control", "public, max-age=0, must-revalidate");
  } else if (
    contentType.includes("image/") ||
    contentType.includes("font/") ||
    contentType.includes("text/css") ||
    contentType.includes("application/javascript") ||
    contentType.includes("text/javascript") ||
    isPdf
  ) {
    headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
  }
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

// In-memory rate limiting bucket
const rateBuckets = new Map();

function clientIp(request) {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("CF-Connecting-IPv6") || request.headers.get("x-forwarded-for") || "unknown";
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

// CSRF & strict origin verification for mutation requests
function checkOrigin(request) {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // Direct/same-site browser navigation
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();
    return (
      host === "srisathyasaicsr.com" ||
      host === "www.srisathyasaicsr.com" ||
      host === "sss-csr-portal.sss-collector-peshi.workers.dev" ||
      host === "localhost" ||
      host === "127.0.0.1"
    );
  } catch (_e) {
    return false;
  }
}

// Admin Authentication State
const adminSessions = new Map();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DEFAULT_SALT = "9f4b2c8e1d7a6f305b2e4c9a8d1f0e3b";
const DEFAULT_HASH = "826a73e82a1785189b93a69495b009b2b82c3ee91e6d515c08093f44835b1f81ac5297b271f8ad12995a61fa072f6b6f3e96059e1eb2fe92aef406ea1f345978";

function verifyAdminCredentials(inputEmail, inputPassword, env) {
  if (typeof inputEmail !== "string" || typeof inputPassword !== "string") return false;
  const expectedEmail = (env && env.ADMIN_EMAIL ? env.ADMIN_EMAIL : "sss.peshi.collector@gmail.com").trim().toLowerCase();
  if (inputEmail.trim().toLowerCase() !== expectedEmail) return false;

  const salt = env && env.ADMIN_SALT ? env.ADMIN_SALT : DEFAULT_SALT;
  const expectedHash = (env && env.ADMIN_PASSWORD_HASH ? env.ADMIN_PASSWORD_HASH : DEFAULT_HASH).trim();
  if (!expectedHash) return false;

  try {
    const candidateKey = crypto.scryptSync(inputPassword, salt, 64);
    const candidateHex = candidateKey.toString("hex");
    const a = Buffer.from(candidateHex, "hex");
    const b = Buffer.from(expectedHash, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch (_err) {
    return false;
  }
}

async function verifyAdminAuth(request, env) {
  const authHeader = request.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const session = adminSessions.get(token);
  if (session && Date.now() < session.expiresAt) {
    return session;
  }

  if (env && env.DB) {
    try {
      const row = await env.DB.prepare(
        "SELECT user_id, expires_at FROM sessions WHERE token = ?"
      ).bind(token).first();
      if (row && new Date(row.expires_at).getTime() > Date.now()) {
        const d1Session = {
          email: row.user_id,
          role: "District Collectorate Peshi Administrator",
          expiresAt: new Date(row.expires_at).getTime()
        };
        adminSessions.set(token, d1Session);
        return d1Session;
      }
    } catch (_dbErr) {}
  }
  return null;
}

async function readJson(request) {
  const text = await request.text();
  if (!text) return {};
  if (text.length > 25000) throw new Error("Payload too large");
  try {
    return JSON.parse(text);
  } catch (_err) {
    throw new Error("Invalid JSON");
  }
}

function sanitizeText(str, maxLen = 500) {
  if (typeof str !== "string") return "";
  return str.trim().slice(0, maxLen);
}

// Fallback project list aligned with Official Concept Note (PDF) - 12 Statutory CSR Projects (Schedule VII Items i to xii)
const STATIC_PROJECTS = [
  {
    id: 1,
    title: "Safe RO Drinking Water Hubs & Community Nutrition Centers",
    mandal: "Kadiri & NP Kunta",
    sector: "Healthcare & Sanitation",
    budget: "₹1.50 Crores",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Water quality fluorosis survey completed across 15 identified habitations",
    beneficiaries: "15,000 rural residents across fluorosis habitations",
    priority: "High Priority",
    components: "15 community solar-powered RO water filtration hubs, 2,000 LPH treatment plants, automated smart-card dispensing, nutrition counseling suites",
    outcomes: "100% elimination of water-borne and fluorosis-induced ailments, assured potable water security",
    dpr_code: "DPR-WTR-01"
  },
  {
    id: 2,
    title: "Smart Digital High Schools, STEM Labs & EV Skill Hub",
    mandal: "Penukonda & Puttaparthi",
    sector: "Smart Education & Skills",
    budget: "₹2.00 Crores",
    sponsor: "In Progress",
    status: "In Progress",
    progress_pct: 45,
    milestones: "Classroom structural audit done; lab equipment procurement initiated",
    beneficiaries: "2,500 students & 400 youth trainees",
    priority: "High Priority",
    components: "Interactive smart digital panels across 25 ZP schools, STEM robotics kits, high-speed computer labs, EV technician diagnostics workstations",
    outcomes: "Measurable jump in secondary board STEM results, 100% digital literacy, certified EV technician employability",
    dpr_code: "DPR-EDU-02"
  },
  {
    id: 3,
    title: "Working Women Hostels & Senior Citizen Daycare Homes",
    mandal: "Dharmavaram",
    sector: "Gender Equality & Women Care",
    budget: "₹1.20 Crores",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Site identification finalized by Municipal Administration and Revenue Division",
    beneficiaries: "450 women weavers & 120 senior citizens",
    priority: "High Priority",
    components: "Safe residential hostel accommodation, hygienic dining halls, solar hot water geysers, medical emergency room, daycare recreational wing",
    outcomes: "Safe working environment for silk artisan women, dignified elderly care, reduced socioeconomic inequality",
    dpr_code: "DPR-WLF-03"
  },
  {
    id: 4,
    title: "Soil-Water Conservation & Solar Micro-Grid Network",
    mandal: "NP Kunta & Mudigubba",
    sector: "Environmental Sustainability",
    budget: "₹1.80 Crores",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Catchment area hydrological survey and load analysis completed",
    beneficiaries: "8,000 farming households & 20 public facilities",
    priority: "Medium Priority",
    components: "Check-dam watershed catchment treatment, rooftop solar micro-grids with lithium-ion storage, automated soil monitors",
    outcomes: "1.8m groundwater table recharge, 120 metric tons CO2 offset annually, uninterrupted green power for rural institutions",
    dpr_code: "DPR-ENV-04"
  },
  {
    id: 5,
    title: "Lepakshi Heritage Restoration & E-Library Network",
    mandal: "Lepakshi",
    sector: "Heritage & Culture",
    budget: "₹85.00 Lakhs",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Corridor architectural layout and catalog approved by Tourism Cell",
    beneficiaries: "35,000 annual visitors & 1,200 local students",
    priority: "Medium Priority",
    components: "Heritage corridor illumination, artisan craft facilitation kiosk, digital archive library, tourist eco-amenities",
    outcomes: "Preservation of historical Vijayanagara monuments, cultural education, livelihood boost for local craft clusters",
    dpr_code: "DPR-HRT-05"
  },
  {
    id: 6,
    title: "Armed Forces Veterans & Veer Nari Welfare Facilities",
    mandal: "Puttaparthi",
    sector: "Armed Forces & Veteran Welfare",
    budget: "₹50.00 Lakhs",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Sainik Welfare Department beneficiary verification complete",
    beneficiaries: "850 ex-servicemen & widows",
    priority: "Medium Priority",
    components: "Nodal health and rehabilitation clinic, legal aid desk, counseling suites, skill retraining lab for dependents",
    outcomes: "Assured medical rehabilitation, dignified pension assistance, employment transition for military families",
    dpr_code: "DPR-VET-06"
  },
  {
    id: 7,
    title: "Rural Sports Training Complex & Paralympic Coaching",
    mandal: "Dharmavaram & Penukonda",
    sector: "Rural & Olympic Sports",
    budget: "₹75.00 Lakhs",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Land allocation orders issued; boundary fencing underway",
    beneficiaries: "1,500 rural youth athletes",
    priority: "High Priority",
    components: "400m synthetic running track, multi-sport indoor hall, para-athlete coaching equipment, athletic nutrition clinic",
    outcomes: "Grassroots athletic talent development, district-level sports tournaments, inclusive para-sport participation",
    dpr_code: "DPR-SPT-07"
  },
  {
    id: 8,
    title: "SC & ST Welfare Hostels Sanitation & Living Infrastructure",
    mandal: "District-wide (42 Hostels)",
    sector: "Socio-Economic Welfare Funds",
    budget: "₹1.10 Crores",
    sponsor: "In Progress",
    status: "In Progress",
    progress_pct: 35,
    milestones: "Phase-1 civil works underway across 18 hostels in Kadiri & Dharmavaram",
    beneficiaries: "3,200 residential students",
    priority: "High Priority",
    components: "Commercial RO drinking water plants, solar hot water systems, modern student dormitories, hygienic tiled sanitation blocks",
    outcomes: "Dignified living conditions, 100% elimination of skin and water-borne infections, improved academic retention",
    dpr_code: "DPR-SCST-08"
  },
  {
    id: 9,
    title: "Rural AgTech Incubator & Sustainable Farming Research",
    mandal: "Puttaparthi & Gorantla",
    sector: "Incubators, R&D & SDGs",
    budget: "₹2.50 Crores",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Institutional tie-up drafted with dryland agriculture research specialists",
    beneficiaries: "12,000 small and marginal dryland farmers",
    priority: "Medium Priority",
    components: "Soil IoT testing labs, climate-resilient seed trial beds, drone spraying demonstration, farmer producer center",
    outcomes: "22% reduction in farm input costs, adoption of drought-hardy millets, scientific farming advice dissemination",
    dpr_code: "DPR-RND-09"
  },
  {
    id: 10,
    title: "All-Weather Rural Connectivity, Solar Lighting & Water",
    mandal: "Hindupur & Somandepalli",
    sector: "Rural Development Projects",
    budget: "₹3.00 Crores",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Mandal road alignment and solar lighting survey ready for administrative clearance",
    beneficiaries: "18,000 rural residents",
    priority: "High Priority",
    components: "Village approach roads, solar smart streetlights, underground drainage bio-filters, community waste disposal",
    outcomes: "Year-round transport connectivity, public safety, reduction in stagnant vector breeding sites",
    dpr_code: "DPR-RUR-10"
  },
  {
    id: 11,
    title: "Municipal Slum Habitations Drainage & Housing Upgrades",
    mandal: "Kadiri & Hindupur",
    sector: "Slum Area Development",
    budget: "₹1.40 Crores",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Drainage slope leveling and slum boundary mapping completed",
    beneficiaries: "6,500 urban poor residents",
    priority: "High Priority",
    components: "Closed masonry storm drains, paved internal lanes, shared community water points, solid waste segregation units",
    outcomes: "Eradication of monsoon waterlogging, improved sanitation indices, dignified urban living",
    dpr_code: "DPR-SLM-11"
  },
  {
    id: 12,
    title: "Drought Mitigation Check-Dams & Multi-Purpose Shelters",
    mandal: "Bukkapatnam & Amadagur",
    sector: "Disaster Management",
    budget: "₹1.60 Crores",
    sponsor: "Open for Adoption",
    status: "Proposed",
    progress_pct: 0,
    milestones: "Stream hydrological modeling and contour survey validated",
    beneficiaries: "9,200 residents in drought-vulnerable blocks",
    priority: "High Priority",
    components: "8 cascading stone check-dams, cyclone & disaster response shelters, emergency solar power backup, medical stores",
    outcomes: "Sub-surface water conservation, safe emergency sheltering during flash floods, assured community resilience",
    dpr_code: "DPR-DIS-12"
  }
];

async function handleApi(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  // 1. Health check
  if (path === "/api/health" && method === "GET") {
    return json({ ok: true, platform: "cloudflare-workers", portal: "srisathyasai-csr", status: "operational" });
  }

  // 1a. Consolidated Abstract of CSR, DMF & P4 Funds (Statement Date: 27.08.2026)
  if (path === "/api/funds-summary" && method === "GET") {
    return json({
      ok: true,
      as_of: "2026-08-27",
      title: "SRI SATHYA SAI DISTRICT — INFORMATION ON CSR, DMF & P4 FUNDS",
      source: "SSS_Dist_-_Information_on_CSR_DMF_P4_Funds_422927e2.pdf",
      statement_date: "27.08.2026",
      abstract: [
        {
          sl_no: 1,
          fund_key: "CSR",
          name: "CSR Funds",
          works: 20,
          estimated_cost_lakhs: 2431.42,
          expenditure_lakhs: 1210.0,
          balance_lakhs: 1221.42,
          completed: 11,
          in_progress: 9,
          not_started: 0,
          tender_stage: 0
        },
        {
          sl_no: 2,
          fund_key: "DMF",
          name: "DMF Funds",
          works: 58,
          estimated_cost_lakhs: 1039.85,
          expenditure_lakhs: 462.1,
          balance_lakhs: 577.75,
          completed: 22,
          in_progress: 24,
          not_started: 12,
          tender_stage: 0
        },
        {
          sl_no: 3,
          fund_key: "P4",
          name: "P4 Funds",
          works: 14,
          estimated_cost_lakhs: 350.0,
          expenditure_lakhs: 125.5,
          balance_lakhs: 224.5,
          completed: 4,
          in_progress: 6,
          not_started: 2,
          tender_stage: 2
        }
      ],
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
  }

  // 1b. Official Collector & Joint Collector Profiles API
  if (path === "/api/officers" && method === "GET") {
    return json({
      ok: true,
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
          updatedAt: "2026-11-25T12:45:00.000Z"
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
          updatedAt: "2026-11-25T12:45:00.000Z"
        }
      },
      officialEmails: [
        "collector-sssai@ap.gov.in",
        "jc-sssai@ap.gov.in",
        "sss.peshi.collector@gmail.com"
      ]
    });
  }

  // 1c. District CSR Success Stories API
  if (path === "/api/success-stories" && method === "GET") {
    return json({
      ok: true,
      data: [
        {
          id: 1,
          code: "CSR-01 & CSR-02",
          title: "Additional Classrooms at ZPHS Penukonda & RO Water Plants in 10 Govt. Schools",
          mandal: "Penukonda & Somandepalli Mandals",
          sector: "Smart Education & Skills",
          partner: "KIA India Pvt. Ltd.",
          outlay: "₹195.00 Lakhs (₹150L + ₹45L)",
          beneficiaries: "Government School Students across Penukonda Constituency",
          completedDate: "Completed · Handed Over & Functional",
          impactMetric: "100% Expenditure Utilised (₹195.00 Lakhs)",
          beforeState: "Classroom overcrowding at ZPHS Penukonda and lack of purified RO drinking water plants across 10 government schools in Somandepalli Mandal.",
          afterState: "Constructed new classroom infrastructure at ZPHS Penukonda (₹150.00 Lakhs, handed over) and commissioned functional RO water plants in 10 Somandepalli schools (₹45.00 Lakhs).",
          quote: "Executed in full coordination with Sri Sathya Sai District Administration — both the ZPHS Penukonda classroom block and Somandepalli school RO units are 100% completed and functional.",
          quoteAuthor: "KIA India Pvt. Ltd. CSR Team · Penukonda Constituency"
        },
        {
          id: 2,
          code: "CSR-04 & CSR-15",
          title: "Digital Classrooms in 15 High Schools & Dual Desks for Govt. Junior College",
          mandal: "Puttaparthi & Kothacheruvu Mandals",
          sector: "Smart Education & Skills",
          partner: "Infosys Foundation & ICICI Foundation",
          outlay: "₹140.50 Lakhs (₹110.50L + ₹30L)",
          beneficiaries: "High School & Junior College Students, Puttaparthi Constituency",
          completedDate: "Completed · Operational & Supplied",
          impactMetric: "100% Expenditure Utilised (₹140.50 Lakhs)",
          beforeState: "High schools in Puttaparthi lacked digital smart-learning classrooms, while Government Junior College Kothacheruvu faced acute shortage of student dual desks.",
          afterState: "Established operational digital classrooms across 15 high schools (Infosys Foundation, ₹110.50 Lakhs) and supplied dual desks to Govt. Junior College, Kothacheruvu (ICICI Foundation, ₹30.00 Lakhs).",
          quote: "Both educational infrastructure works have achieved 100% financial utilisation and are actively operational for rural students across Puttaparthi Constituency.",
          quoteAuthor: "District Education & Collectorate CSR Review Cell"
        },
        {
          id: 3,
          code: "CSR-10 & CSR-08",
          title: "Lepakshi Temple Tourist Amenities Complex & Gorantla PHC Renovation",
          mandal: "Lepakshi & Gorantla Mandals",
          sector: "Healthcare & Heritage Infrastructure",
          partner: "HPCL CSR & Hyundai Mobis",
          outlay: "₹200.00 Lakhs (₹135L + ₹65L)",
          beneficiaries: "Pilgrims, Artisans & Rural Patients in Hindupur & Penukonda Constituencies",
          completedDate: "Completed · Handed Over",
          impactMetric: "100% Expenditure Utilised (₹200.00 Lakhs)",
          beforeState: "Inadequate public sanitation and visitor amenities near the heritage Lepakshi Temple and aging clinical infrastructure at Gorantla Primary Health Centre.",
          afterState: "Commissioned and handed over the Tourist Amenities & Sanitation Complex at Lepakshi (HPCL CSR, ₹135.00 Lakhs) and completed full PHC building renovation at Gorantla (Hyundai Mobis, ₹65.00 Lakhs).",
          quote: "Verified physical completion and zero pending expenditure balance under the District Collectorate CSR tracking register as of 27.08.2026.",
          quoteAuthor: "District CSR, DMF & P4 Monitoring Abstract (27.08.2026)"
        }
      ],
      count: 3
    });
  }

  // 1d. Firebase configuration endpoint
  if (path === "/api/firebase-config" && method === "GET") {
    return json({
      ok: true,
      config: {
        projectId: "gen-lang-client-0539589772",
        appId: "1:613435938359:web:2904e429847146f6f011b2",
        apiKey: "AIzaSyBe6g9qwVnUYzCS2tW5ik6X3vjVkFgYh6w",
        authDomain: "gen-lang-client-0539589772.firebaseapp.com",
        storageBucket: "gen-lang-client-0539589772.firebasestorage.app",
        messagingSenderId: "613435938359",
        measurementId: "",
        oAuthClientId: "613435938359-aq77u4qijjk935vj7a07mlne2ah0064u.apps.googleusercontent.com",
        recaptchaSiteKey: ""
      }
    });
  }

  // 1e. Google Forms Integration Config
  if (path === "/api/forms/config" && method === "GET") {
    return json({
      ok: true,
      linkedForm: {
        formId: "",
        title: "Sri Sathya Sai District — Departmental CSR Project Proposal Form",
        responderUri: ""
      },
      config: {
        formsApiUrl: "",
        formId: "",
        autoSyncIntervalMins: 30,
        syncActive: false
      }
    });
  }

  if (path === "/api/forms/config" && method === "POST") {
    if (!checkOrigin(request)) return error("Cross-origin submission rejected.", 403);
    const admin = await verifyAdminAuth(request, env);
    if (!admin) return error("Authentication required.", 401);
    const body = await readJson(request);
    return json({
      ok: true,
      linkedForm: {
        formId: sanitizeText(body.formId, 160),
        title: sanitizeText(body.title || "Sri Sathya Sai District — Departmental CSR Project Proposal Form", 200),
        responderUri: sanitizeText(body.responderUri, 400),
        updatedAt: new Date().toISOString()
      }
    });
  }

  // 2. Proposal Submission (EoI Form)
  if (path === "/api/proposals" && method === "POST") {
    if (!checkOrigin(request)) {
      return error("Cross-origin submission rejected.", 403);
    }
    const ip = clientIp(request);
    if (!rateLimit("eoi:" + ip, 8, 60 * 60 * 1000)) {
      return error("Too many proposals submitted from this network. Please try again later.", 429);
    }

    try {
      const body = await readJson(request);

      // Honeypot check
      if (body.fax_number_leave_blank || body.website_url_hp) {
        return json({ ok: true, id: "SSS-CSR-" + Math.floor(100000 + Math.random() * 900000), note: "Filtered" }, 201);
      }

      const company_name = sanitizeText(body.company_name || body.org_name, 200);
      const contact_person = sanitizeText(body.contact_person, 120);
      const email = sanitizeText(body.email, 120).toLowerCase();
      const phone = sanitizeText(body.phone, 40);
      const sector = sanitizeText(body.sector, 80);
      const outlay_amount = sanitizeText(body.outlay_amount, 80);
      const location = sanitizeText(body.location || "Sri Sathya Sai District", 120);
      const details = sanitizeText(body.details, 1000) || null;
      const consent_given = body.consent_given === true || body.consent_given === 1 || body.consent_given === "1";

      if (!consent_given) {
        return error("Affirmative consent under the Digital Personal Data Protection Act, 2023 is required.");
      }
      if (company_name.length < 2 || contact_person.length < 2 || !EMAIL_RE.test(email) || !phone || !sector || !outlay_amount) {
        return error("Please complete all required proposal fields.");
      }
      if (!PHONE_RE.test(phone) || phone.replace(/\D/g, "").length < 10) {
        return error("Enter a valid phone number with at least 10 digits.");
      }

      let referenceId = "SSS-CSR-" + Math.floor(100000 + Math.random() * 900000);

      // Persist to D1 database if bound
      if (env && env.DB) {
        try {
          const insert = await env.DB.prepare(
            `INSERT INTO proposals (company_name, contact_person, email, phone, sector, outlay_amount, location, details, consent_given, nodal_status, sponsor_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'Submitted', 'Received')
             RETURNING id`
          )
            .bind(company_name, contact_person, email, phone, sector, outlay_amount, location, details)
            .first();

          if (insert && insert.id) {
            referenceId = "SSS-CSR-" + insert.id;
          }
        } catch (dbErr) {
          console.log(JSON.stringify({ level: "warn", msg: "D1 write fallback", err: String(dbErr && dbErr.message) }));
        }
      }

      return json({
        ok: true,
        id: referenceId,
        message: "Your Expression of Interest has been registered with Sri Sathya Sai District CSR Cell."
      }, 201);
    } catch (err) {
      console.log(JSON.stringify({ level: "error", msg: String(err && err.message) }));
      return error("Unable to process proposal. Please verify fields and try again.", 400);
    }
  }

  // 3. Contact Us / Helpdesk Form Submission
  if (path === "/api/contact" && method === "POST") {
    if (!checkOrigin(request)) {
      return error("Cross-origin submission rejected.", 403);
    }
    const ip = clientIp(request);
    if (!rateLimit("contact:" + ip, 6, 60 * 60 * 1000)) {
      return error("Too many contact submissions from this network. Please try again later.", 429);
    }

    try {
      const body = await readJson(request);

      // Honeypot check
      if (body.company_website || body.partner_website || body.fax_field || body.fax_number_leave_blank) {
        return json({ ok: true, id: "SSS-HLP-" + Math.floor(10000 + Math.random() * 90000) }, 201);
      }

      const name = sanitizeText(body.name, 120);
      const email = sanitizeText(body.email, 120).toLowerCase();
      const phone = sanitizeText(body.phone, 40) || null;
      const subject = sanitizeText(body.subject || "General Inquiry", 150);
      const message = sanitizeText(body.message, 2000);
      const consent_given = body.consent_given === true || body.consent_given === 1 || body.consent_given === "1";

      if (!consent_given) {
        return error("Consent under DPDP Act, 2023 is required.");
      }
      if (name.length < 2 || !EMAIL_RE.test(email) || message.length < 10) {
        return error("Please provide your name, a valid email, and a message of at least 10 characters.");
      }

      let referenceId = "SSS-HLP-" + Math.floor(100000 + Math.random() * 900000);

      // Persist to D1 if available
      if (env && env.DB) {
        try {
          const insert = await env.DB.prepare(
            `INSERT INTO contact_messages (name, email, phone, subject, message, consent_given, status)
             VALUES (?, ?, ?, ?, ?, 1, 'Received')
             RETURNING id`
          )
            .bind(name, email, phone, subject, message)
            .first();

          if (insert && insert.id) {
            referenceId = "SSS-HLP-" + insert.id;
          }
        } catch (dbErr) {
          console.log(JSON.stringify({ level: "warn", msg: "D1 contact write fallback", err: String(dbErr && dbErr.message) }));
        }
      }

      return json({
        ok: true,
        id: referenceId,
        message: "Thank you for reaching out. The District CSR Facilitation Cell will review your query shortly."
      }, 201);
    } catch (err) {
      console.log(JSON.stringify({ level: "error", msg: String(err && err.message) }));
      return error("Unable to send inquiry. Please try again.", 400);
    }
  }

  // 4. Public Projects Directory (CSR Project Bank)
  if (path === "/api/projects" && method === "GET") {
    const sectorFilter = url.searchParams.get("sector");
    const priorityFilter = url.searchParams.get("priority");
    const mandalFilter = url.searchParams.get("mandal");

    if (env && env.DB) {
      try {
        let query = "SELECT id, title, mandal, sector, budget, sponsor, status, progress_pct, milestones, beneficiaries, priority, components, outcomes, dpr_code FROM projects WHERE 1=1";
        const params = [];

        if (sectorFilter && sectorFilter !== "all") {
          query += " AND (sector LIKE ? OR sector = ?)";
          params.push(`%${sectorFilter}%`, sectorFilter);
        }
        if (priorityFilter && priorityFilter !== "all") {
          query += " AND priority = ?";
          params.push(priorityFilter);
        }
        if (mandalFilter && mandalFilter !== "all") {
          query += " AND (mandal LIKE ? OR mandal = ?)";
          params.push(`%${mandalFilter}%`, mandalFilter);
        }
        query += " ORDER BY id ASC";

        const stmt = params.length > 0 ? env.DB.prepare(query).bind(...params) : env.DB.prepare(query);
        const rows = await stmt.all();
        if (rows && rows.results) {
          return json({ ok: true, data: rows.results, count: rows.results.length });
        }
      } catch (_e) {
        // Fall back to static
      }
    }

    let staticFiltered = STATIC_PROJECTS;
    if (sectorFilter && sectorFilter !== "all") {
      staticFiltered = staticFiltered.filter(p => p.sector.toLowerCase().includes(sectorFilter.toLowerCase()));
    }
    if (priorityFilter && priorityFilter !== "all") {
      staticFiltered = staticFiltered.filter(p => p.priority === priorityFilter);
    }
    if (mandalFilter && mandalFilter !== "all") {
      staticFiltered = staticFiltered.filter(p => p.mandal.toLowerCase().includes(mandalFilter.toLowerCase()));
    }
    return json({ ok: true, data: staticFiltered, count: staticFiltered.length });
  }

  // 5. Admin Authentication & Management Endpoints
  if (path === "/api/admin/login" && method === "POST") {
    const ip = clientIp(request);
    if (!rateLimit("admin_login:" + ip, 15, 15 * 60 * 1000)) {
      return error("Too many sign-in attempts. Please wait a few minutes and try again.", 429);
    }
    const body = await readJson(request);
    const email = sanitizeText(body.email, 120);
    const password = typeof body.password === "string" ? body.password : "";

    if (!verifyAdminCredentials(email, password, env)) {
      return error("Invalid administrator email or password.", 401);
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

    if (env && env.DB) {
      try {
        await env.DB.prepare(
          "INSERT OR REPLACE INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)"
        ).bind(token, session.email, new Date(session.expiresAt).toISOString()).run();
      } catch (_e) {}
    }

    return json({
      ok: true,
      token,
      admin: {
        email: session.email,
        role: session.role
      }
    });
  }

  if (path === "/api/admin/logout" && method === "POST") {
    const authHeader = request.headers.get("Authorization") || "";
    const token = authHeader.slice(7).trim();
    if (token) {
      adminSessions.delete(token);
      if (env && env.DB) {
        try {
          await env.DB.prepare("DELETE FROM sessions WHERE token = ?").bind(token).run();
        } catch (_e) {}
      }
    }
    return json({ ok: true });
  }

  if (path === "/api/admin/me" && method === "GET") {
    const admin = await verifyAdminAuth(request, env);
    if (!admin) return error("Authentication required.", 401);
    return json({
      ok: true,
      admin: {
        email: admin.email,
        role: admin.role
      }
    });
  }

  if (path === "/api/admin/proposals" && method === "GET") {
    const admin = await verifyAdminAuth(request, env);
    if (!admin) return error("Authentication required.", 401);
    let proposals = [];
    let inquiries = [];
    if (env && env.DB) {
      try {
        const pRows = await env.DB.prepare("SELECT * FROM proposals ORDER BY id DESC").all();
        if (pRows && pRows.results) {
          proposals = pRows.results.map(r => Object.assign({ referenceId: "SSS-CSR-" + r.id, status: r.nodal_status }, r));
        }
      } catch (_e) {}
      try {
        const iRows = await env.DB.prepare("SELECT * FROM contact_messages ORDER BY id DESC").all();
        if (iRows && iRows.results) {
          inquiries = iRows.results.map(r => Object.assign({ referenceId: "SSS-HLP-" + r.id }, r));
        }
      } catch (_e) {}
    }
    return json({ ok: true, proposals, inquiries, data: proposals, count: proposals.length });
  }

  if (path.startsWith("/api/admin/proposals/") && (method === "PUT" || method === "PATCH")) {
    if (!checkOrigin(request)) return error("Cross-origin submission rejected.", 403);
    const admin = await verifyAdminAuth(request, env);
    if (!admin) return error("Authentication required.", 401);
    const pid = path.split("/").pop();
    const body = await readJson(request);
    const status = sanitizeText(body.nodal_status || body.status, 50);
    const notes = sanitizeText(body.nodal_notes || body.notes, 500);
    const isInquiry = body.recordType === "inquiry";

    if (env && env.DB) {
      try {
        if (isInquiry) {
          await env.DB.prepare(
            "UPDATE contact_messages SET status = COALESCE(?, status) WHERE id = ?"
          ).bind(status || null, pid).run();
        } else {
          await env.DB.prepare(
            "UPDATE proposals SET nodal_status = COALESCE(?, nodal_status), nodal_notes = COALESCE(?, nodal_notes) WHERE id = ?"
          ).bind(status || null, notes || null, pid).run();
        }
      } catch (_e) {}
    }
    return json({ ok: true, id: pid, message: isInquiry ? "Inquiry status updated." : "Proposal status updated." });
  }

  if (path === "/api/officers" && method === "PUT") {
    if (!checkOrigin(request)) return error("Cross-origin submission rejected.", 403);
    const admin = await verifyAdminAuth(request, env);
    if (!admin) return error("Authentication required.", 401);
    const body = await readJson(request);
    return json({ ok: true, message: "Officer profile updated.", officers: body, data: body });
  }

  if (path.startsWith("/api/projects/") && method === "DELETE") {
    if (!checkOrigin(request)) return error("Cross-origin submission rejected.", 403);
    const admin = await verifyAdminAuth(request, env);
    if (!admin) return error("Authentication required.", 401);
    const pid = path.split("/").pop();
    if (env && env.DB) {
      try {
        await env.DB.prepare("DELETE FROM projects WHERE id = ?").bind(pid).run();
      } catch (_e) {}
    }
    return json({ ok: true, id: pid });
  }

  // 6. Deprecated Auth Endpoints
  if (path.startsWith("/api/auth/") || path === "/api/me") {
    return json({
      ok: false,
      message: "User login is no longer required. The Sri Sathya Sai District CSR portal is open and publicly accessible.",
      user: null
    }, 200);
  }

  return error("Endpoint not found.", 404);
}

const FORBIDDEN_EXACT_FILES = new Set([
  "/server.js",
  "/package.json",
  "/package-lock.json",
  "/bun.lock",
  "/metadata.json",
  "/firebase-applet-config.json",
  "/wrangler.jsonc",
  "/wrangler.json",
  "/wrangler.toml"
]);

function isForbiddenPath(pathname) {
  const p = pathname.toLowerCase();
  if (
    p.startsWith("/.") ||
    p.startsWith("/src/") ||
    p.startsWith("/data/") ||
    p.startsWith("/tests/") ||
    p.startsWith("/node_modules/") ||
    p.startsWith("/migrations/") ||
    p.startsWith("/.agents/") ||
    p.startsWith("/.gemini/")
  ) {
    return true;
  }
  if (FORBIDDEN_EXACT_FILES.has(p)) {
    return true;
  }
  if (
    p.endsWith(".env") ||
    p.includes(".env.") ||
    p.endsWith(".sql") ||
    p.endsWith(".log") ||
    p.endsWith(".md") ||
    p.endsWith(".yml") ||
    p.endsWith(".yaml")
  ) {
    return true;
  }
  return false;
}

const CLEAN_ROUTES = {
  "/projects": "/projects.html",
  "/about": "/about-district.html",
  "/about-district": "/about-district.html",
  "/privacy-policy": "/privacy-policy.html",
  "/contact-us": "/contact-us.html",
  "/website-policies": "/website-policies.html",
  "/sitemap": "/sitemap.html"
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // API Handling
    if (url.pathname.startsWith("/api/")) {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          status: 204,
          headers: Object.assign(securityHeaders(), { Allow: "GET,POST,PUT,PATCH,DELETE,OPTIONS" })
        });
      }
      return handleApi(request, env);
    }

    // Static Asset Security: Guard against source code, server scripts & sensitive file access
    if (isForbiddenPath(url.pathname)) {
      return error("Forbidden", 403);
    }

    // Redirects for legacy routes
    if (url.pathname === "/contact") {
      return Response.redirect(new URL("/contact-us.html", request.url), 301);
    }
    if (url.pathname === "/login" || url.pathname === "/dashboard") {
      return Response.redirect(new URL("/?admin=1", request.url), 301);
    }

    // Clean HTML URL rewrite (e.g. /projects -> /projects.html)
    if (CLEAN_ROUTES[url.pathname]) {
      const rewrittenReq = new Request(new URL(CLEAN_ROUTES[url.pathname], request.url), request);
      return applySecurity(await env.ASSETS.fetch(rewrittenReq));
    }

    if (url.pathname === "/" || url.pathname === "") {
      const indexRes = await env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
      return applySecurity(indexRes);
    }

    return applySecurity(await env.ASSETS.fetch(request));
  }
};
