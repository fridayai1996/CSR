/**
 * Sri Sathya Sai District — 32-Mandal Interactive CSR, DMF & P4 Impact Map & Real-Time Telemetry
 * Computes every mandal's sanctioned outlay, expenditure, balance, work counts, donors, and executing
 * departments directly from the official 27.08.2026 Statement (/api/projects & /api/funds-summary)
 * plus any newly published Departmental / Google Form proposals.
 */

const MANDALS_32_DATA = [
  // 1. PUTTAPARTHI REVENUE DIVISION (6 Mandals)
  { id: "MDL-01", name: "Puttaparthi", aliases: ["puttaparthi"], division: "Puttaparthi", isHQ: true, lat: 14.1652, lng: 77.8117 },
  { id: "MDL-02", name: "Bukkapatnam", aliases: ["bukkapatnam"], division: "Puttaparthi", lat: 14.2055, lng: 77.8012 },
  { id: "MDL-03", name: "Kothacheruvu", aliases: ["kothacheruvu"], division: "Puttaparthi", lat: 14.1872, lng: 77.7478 },
  { id: "MDL-04", name: "Nallamada", aliases: ["nallamada"], division: "Puttaparthi", lat: 14.1328, lng: 77.9685 },
  { id: "MDL-05", name: "O.D. Cheruvu", fullName: "Obuladevaracheruvu (O.D. Cheruvu)", aliases: ["od cheruvu", "o.d. cheruvu", "obuladevaracheruvu"], division: "Puttaparthi", lat: 14.0412, lng: 78.0815 },
  { id: "MDL-06", name: "Amadagur", aliases: ["amadagur"], division: "Puttaparthi", lat: 13.9145, lng: 78.0218 },

  // 2. PENUKONDA REVENUE DIVISION (8 Mandals)
  { id: "MDL-07", name: "Penukonda", aliases: ["penukonda"], division: "Penukonda", isDivisionHQ: true, lat: 14.0818, lng: 77.5944 },
  { id: "MDL-08", name: "Somandepalli", aliases: ["somandepalli"], division: "Penukonda", lat: 13.9682, lng: 77.5931 },
  { id: "MDL-09", name: "Roddam", aliases: ["roddam"], division: "Penukonda", lat: 14.0925, lng: 77.4285 },
  { id: "MDL-10", name: "Gorantla", aliases: ["gorantla"], division: "Penukonda", lat: 13.9875, lng: 77.7712 },
  { id: "MDL-11", name: "Chilamathur", aliases: ["chilamathur"], division: "Penukonda", lat: 13.8355, lng: 77.7024 },
  { id: "MDL-12", name: "Hindupur", aliases: ["hindupur"], division: "Penukonda", lat: 13.8281, lng: 77.4914 },
  { id: "MDL-13", name: "Lepakshi", aliases: ["lepakshi"], division: "Penukonda", lat: 13.8038, lng: 77.6094 },
  { id: "MDL-14", name: "Parigi", aliases: ["parigi"], division: "Penukonda", lat: 13.8962, lng: 77.4485 },

  // 3. DHARMAVARAM REVENUE DIVISION (7 Mandals)
  { id: "MDL-15", name: "Dharmavaram", aliases: ["dharmavaram"], division: "Dharmavaram", isDivisionHQ: true, lat: 14.4141, lng: 77.7215 },
  { id: "MDL-16", name: "Bathalapalli", aliases: ["bathalapalli"], division: "Dharmavaram", lat: 14.5138, lng: 77.7685 },
  { id: "MDL-17", name: "Tadimarri", aliases: ["tadimarri"], division: "Dharmavaram", lat: 14.5685, lng: 77.8712 },
  { id: "MDL-18", name: "Mudigubba", aliases: ["mudigubba"], division: "Dharmavaram", lat: 14.3512, lng: 77.9914 },
  { id: "MDL-19", name: "Kanaganapalli", aliases: ["kanaganapalli"], division: "Dharmavaram", lat: 14.4425, lng: 77.5342 },
  { id: "MDL-20", name: "Ramagiri", aliases: ["ramagiri"], division: "Dharmavaram", lat: 14.3018, lng: 77.5012 },
  { id: "MDL-21", name: "CK Palli", fullName: "Chennekothapalli (CK Palli)", aliases: ["ck palli", "chennekothapalli"], division: "Dharmavaram", lat: 14.2735, lng: 77.6248 },

  // 4. KADIRI REVENUE DIVISION (6 Mandals)
  { id: "MDL-22", name: "Kadiri", aliases: ["kadiri"], division: "Kadiri", isDivisionHQ: true, lat: 14.1132, lng: 78.1610 },
  { id: "MDL-23", name: "N.P. Kunta", fullName: "Nambapulakunta (N.P. Kunta)", aliases: ["np kunta", "n.p. kunta", "nambapulakunta"], division: "Kadiri", lat: 14.0510, lng: 78.3970 },
  { id: "MDL-24", name: "Talupula", aliases: ["talupula"], division: "Kadiri", lat: 14.2385, lng: 78.2614 },
  { id: "MDL-25", name: "Nallacheruvu", aliases: ["nallacheruvu"], division: "Kadiri", lat: 14.0612, lng: 78.2585 },
  { id: "MDL-26", name: "Gandlapenta", aliases: ["gandlapenta"], division: "Kadiri", lat: 14.0985, lng: 78.3112 },
  { id: "MDL-27", name: "Tanakal", aliases: ["tanakal"], division: "Kadiri", lat: 13.9285, lng: 78.1912 },

  // 5. MADAKASIRA REVENUE DIVISION (5 Mandals)
  { id: "MDL-28", name: "Madakasira", aliases: ["madakasira"], division: "Madakasira", isDivisionHQ: true, lat: 13.9372, lng: 77.2706 },
  { id: "MDL-29", name: "Amarapuram", aliases: ["amarapuram"], division: "Madakasira", lat: 14.1285, lng: 77.0185 },
  { id: "MDL-30", name: "Gudibanda", aliases: ["gudibanda"], division: "Madakasira", lat: 13.9725, lng: 77.1142 },
  { id: "MDL-31", name: "Rolla", aliases: ["rolla"], division: "Madakasira", lat: 13.8385, lng: 77.1012 },
  { id: "MDL-32", name: "Agali", aliases: ["agali"], division: "Madakasira", lat: 13.7612, lng: 77.0585 }
];

let leafletMapInstance = null;
let mandalLayerRegistry = new Map();
let activeDivisionFilter = "All";
let activeFundCategories = ["CSR", "DMF", "P4"];
let activeSelectedMandalId = "MDL-01";
let livePortalProjects = [];
let officialFundsSummary = null;

function getMapFiltersHelper() {
  return window.DistrictMapFilters || null;
}

function parseBudgetToLakhs(project) {
  if (typeof project.estimated_cost_lakhs === "number" && !Number.isNaN(project.estimated_cost_lakhs)) {
    return +project.estimated_cost_lakhs.toFixed(2);
  }
  const budgetStr = project.budget;
  if (!budgetStr || typeof budgetStr !== "string") return 0;
  const numeric = parseFloat(budgetStr.replace(/[^0-9.]/g, "")) || 0;
  const lower = budgetStr.toLowerCase();
  if (lower.includes("crore")) {
    return +(numeric * 100).toFixed(2);
  }
  return +numeric.toFixed(2);
}

function formatLakhsLabel(valLakhs, compact = false) {
  const num = Number(valLakhs) || 0;
  if (num === 0) return compact ? "DMF Pool" : "₹0.00 Lakhs";
  if (compact) {
    return `₹${num.toFixed(num % 1 === 0 ? 0 : 2)} L`;
  }
  if (num >= 100) {
    return `₹${num.toFixed(2)} Lakhs (₹${(num / 100).toFixed(2)} Cr)`;
  }
  return `₹${num.toFixed(2)} Lakhs`;
}

function buildMandalRegionPolygonCoords(lat, lng, index) {
  const radiusLat = 0.058;
  const radiusLng = 0.064;
  const points = [];
  const sides = 6;
  const rotationOffset = ((index % 3) * Math.PI) / 18;
  for (let i = 0; i < sides; i++) {
    const angle = (i * 2 * Math.PI) / sides + rotationOffset;
    const rFactor = i % 2 === 0 ? 1.0 : 0.92;
    const pLat = lat + radiusLat * rFactor * Math.sin(angle);
    const pLng = lng + radiusLng * rFactor * Math.cos(angle);
    points.push([+pLat.toFixed(4), +pLng.toFixed(4)]);
  }
  return points;
}

/**
 * Matches itemized CSR, DMF, P4, and Departmental works to a specific mandal.
 * Excludes the district-wide consolidated pool (DMF-13-58) so ₹726.85L is not double-counted.
 */
function getMatchingProjectsForMandal(mandal, allProjects) {
  if (!Array.isArray(allProjects) || allProjects.length === 0) return [];
  const helper = getMapFiltersHelper();
  const fundFiltered = helper
    ? helper.filterProjectsByFunds(allProjects, activeFundCategories)
    : allProjects;
  return fundFiltered.filter((proj) => {
    const code = String(proj.dpr_code || "").toUpperCase();
    const pMandal = String(proj.mandal || "").toLowerCase();
    if (code === "DMF-13-58" || pMandal.includes("various mandals")) {
      return false;
    }
    if (pMandal.includes("all 32 mandals")) {
      return true;
    }
    return mandal.aliases.some((alias) => pMandal.includes(alias));
  });
}

function computeMandalTelemetry(mandal) {
  const matchedProjects = getMatchingProjectsForMandal(mandal, livePortalProjects);

  let estLakhs = 0;
  let expLakhs = 0;
  let balLakhs = 0;
  let csrCount = 0;
  let dmfCount = 0;
  let p4Count = 0;
  let deptCount = 0;
  let completedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  let tenderCount = 0;

  const departmentsSet = new Set();
  const sponsorsSet = new Set();
  const sectorsSet = new Set();

  matchedProjects.forEach((p) => {
    const pMandal = String(p.mandal || "").toLowerCase();
    const divisor = pMandal.includes("all 32 mandals") ? 32 : pMandal.includes("&") ? 2 : 1;

    const est = parseBudgetToLakhs(p) / divisor;
    const exp = (typeof p.expenditure_lakhs === "number" ? p.expenditure_lakhs : 0) / divisor;
    const bal =
      typeof p.balance_lakhs === "number" ? p.balance_lakhs / divisor : Math.max(0, est - exp);

    estLakhs += est;
    expLakhs += exp;
    balLakhs += bal;

    const fundType = String(p.fund_type || "").toUpperCase();
    if (fundType === "CSR") csrCount += 1;
    else if (fundType === "DMF") dmfCount += 1;
    else if (fundType === "P4") p4Count += 1;
    else deptCount += 1;

    const status = String(p.status || "").toLowerCase();
    if (status === "completed") completedCount += 1;
    else if (status === "in progress") inProgressCount += 1;
    else if (status === "tender stage") tenderCount += 1;
    else notStartedCount += 1;

    if (p.department) departmentsSet.add(p.department);
    if (p.sponsor && p.sponsor !== "Open for Adoption") sponsorsSet.add(p.sponsor);
    if (p.sector) sectorsSet.add(p.sector);
  });

  const totalWorks = matchedProjects.length;
  return {
    ...mandal,
    estLakhs: +estLakhs.toFixed(2),
    expLakhs: +expLakhs.toFixed(2),
    balLakhs: +balLakhs.toFixed(2),
    totalWorks,
    csrCount,
    dmfCount,
    p4Count,
    deptCount,
    completedCount,
    inProgressCount,
    notStartedCount,
    tenderCount,
    matchedProjects,
    departments: Array.from(departmentsSet),
    sponsors: Array.from(sponsorsSet),
    sectors: Array.from(sectorsSet)
  };
}

function getMandalColorTheme(telemetry) {
  const helper = getMapFiltersHelper();
  if (helper) {
    return helper.getMandalVisualStyle(telemetry, activeFundCategories);
  }
  const estLakhs = typeof telemetry === "number" ? telemetry : telemetry.estLakhs || 0;
  if (estLakhs >= 120) {
    return {
      fillColor: "#10291a",
      strokeColor: "#08190f",
      fillOpacity: 0.24,
      markerOpacity: 0.88,
      dashArray: null,
      badgeClass: "Major Outlay Block (≥ ₹120 L)"
    };
  }
  if (estLakhs >= 35) {
    return {
      fillColor: "#4f8a12",
      strokeColor: "#36610a",
      fillOpacity: 0.2,
      markerOpacity: 0.85,
      dashArray: null,
      badgeClass: "Active CSR / DMF / P4 Block"
    };
  }
  return {
    fillColor: "#2c4434",
    strokeColor: "#1c3023",
    fillOpacity: 0.16,
    markerOpacity: 0.78,
    dashArray: null,
    badgeClass: estLakhs > 0 ? "Targeted P4 / DMF Block" : "DMF District Pool Coverage"
  };
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildHoverTooltipHtml(t) {
  const fundMix = [];
  if (t.csrCount) fundMix.push(`${t.csrCount} CSR`);
  if (t.dmfCount) fundMix.push(`${t.dmfCount} DMF`);
  if (t.p4Count) fundMix.push(`${t.p4Count} P4`);
  if (t.deptCount) fundMix.push(`${t.deptCount} Dept`);

  const dmfEnabled = activeFundCategories.includes("DMF");
  const filterLabel = activeFundCategories.length > 0 ? activeFundCategories.join(" / ") : "No Fund Selected";
  const emptyOutlayLabel =
    activeFundCategories.length === 0
      ? "Filter Off"
      : dmfEnabled
      ? "DMF Pool (₹726.85L)"
      : "₹0.00 L";
  const emptyWorksLabel =
    activeFundCategories.length === 0
      ? "Enable CSR / DMF / P4"
      : dmfEnabled
      ? "District DMF Pool"
      : `0 ${filterLabel} Works`;

  const topSponsors =
    t.sponsors.length > 0
      ? t.sponsors.slice(0, 2).join(", ")
      : dmfEnabled
      ? "DMF District Pool (46 Balance Works)"
      : `No itemized ${filterLabel} agency in block`;
  const topDepts =
    t.departments.length > 0
      ? t.departments.slice(0, 2).join(" · ")
      : dmfEnabled
      ? "PR / RWS&S / APEWIDC / R&B"
      : "Open for new proposals";

  return `
    <div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;border-bottom:1px solid rgba(255,255,255,0.16);padding-bottom:4px;margin-bottom:6px;">
        <strong style="font-size:0.86rem;color:#fff;">${escapeHtml(t.fullName || t.name)} Mandal</strong>
        <span style="font-family:var(--font-mono);font-size:0.68rem;color:#c6f35c;">${escapeHtml(t.division)} Div.</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">
        <div>
          <span style="font-size:0.65rem;text-transform:uppercase;color:#cbd5e1;display:block;">Sanctioned Outlay (${escapeHtml(filterLabel)})</span>
          <strong style="font-size:0.88rem;color:#c6f35c;font-variant-numeric:tabular-nums;">${t.totalWorks > 0 ? formatLakhsLabel(t.estLakhs, true) : emptyOutlayLabel}</strong>
        </div>
        <div>
          <span style="font-size:0.65rem;text-transform:uppercase;color:#cbd5e1;display:block;">Itemized Works</span>
          <strong style="font-size:0.84rem;color:#fff;font-variant-numeric:tabular-nums;">${t.totalWorks > 0 ? `${t.totalWorks} (${fundMix.join(" · ")})` : emptyWorksLabel}</strong>
        </div>
      </div>
      <div style="font-size:0.71rem;color:#e2e8f0;margin-bottom:3px;">
        <strong>Expenditure / Bal:</strong> ₹${t.expLakhs.toFixed(2)} L Spent · ₹${t.balLakhs.toFixed(2)} L Bal
      </div>
      <div style="font-size:0.71rem;color:#cbd5e1;">
        <strong>Agency / Donor:</strong> ${escapeHtml(topSponsors)}
      </div>
      <div style="font-size:0.7rem;color:#cbd5e1;">
        <strong>Executing Dept:</strong> ${escapeHtml(topDepts)}
      </div>
      <div style="font-size:0.7rem;color:#c6f35c;margin-top:4px;font-weight:600;">
        Click to filter Available Projects in ${escapeHtml(t.name)} →
      </div>
    </div>
  `;
}

function updateTelemetryPanel(mandalId) {
  const rawMandal = MANDALS_32_DATA.find((m) => m.id === mandalId) || MANDALS_32_DATA[0];
  if (!rawMandal) return;
  activeSelectedMandalId = rawMandal.id;

  const t = computeMandalTelemetry(rawMandal);

  const kickerEl = document.getElementById("telemetry-division-kicker");
  const nameEl = document.getElementById("telemetry-mandal-name");
  const codeEl = document.getElementById("telemetry-mandal-code");
  const totalInvEl = document.getElementById("telemetry-total-investment");
  const invSplitEl = document.getElementById("telemetry-investment-split");
  const projCountEl = document.getElementById("telemetry-project-count");
  const projSplitEl = document.getElementById("telemetry-project-split");
  const benEl = document.getElementById("telemetry-beneficiaries");
  const habEl = document.getElementById("telemetry-habitations");
  const deptEl = document.getElementById("telemetry-departments");
  const prioEl = document.getElementById("telemetry-priority-level");
  const sectorTagsEl = document.getElementById("telemetry-sector-tags");
  const projectsListEl = document.getElementById("telemetry-projects-list");
  const filterBtnEl = document.getElementById("telemetry-filter-projects-btn");
  const adoptBtnEl = document.getElementById("telemetry-adopt-mandal-btn");

  if (kickerEl) {
    const hqTag = t.isHQ ? " · District Headquarters" : t.isDivisionHQ ? " · Divisional HQ" : "";
    kickerEl.textContent = `${t.division} Revenue Division${hqTag}`;
  }
  if (nameEl) {
    nameEl.textContent = `${t.fullName || t.name} Mandal`;
  }
  if (codeEl) {
    codeEl.textContent = `${t.id} / 32`;
  }
  const dmfEnabled = activeFundCategories.includes("DMF");
  const filterTag = activeFundCategories.length > 0 ? activeFundCategories.join(" / ") : "No Fund Selected";

  if (totalInvEl) {
    totalInvEl.textContent =
      t.totalWorks > 0
        ? formatLakhsLabel(t.estLakhs)
        : activeFundCategories.length === 0
        ? "No Fund Selected"
        : dmfEnabled
        ? "DMF District Pool"
        : "₹0.00 Lakhs";
  }
  if (invSplitEl) {
    invSplitEl.textContent =
      t.totalWorks > 0
        ? `₹${t.expLakhs.toFixed(2)} L Expenditure · ₹${t.balLakhs.toFixed(2)} L Balance`
        : activeFundCategories.length === 0
        ? "Enable CSR, DMF, or P4 in the map legend to view outlay"
        : dmfEnabled
        ? "Covered under DMF Balance 46 Works Abstract (₹726.85 L Pool)"
        : `No itemized ${filterTag} works in ${t.name} Mandal`;
  }
  if (projCountEl) {
    projCountEl.textContent =
      t.totalWorks > 0
        ? `${t.totalWorks} Sanctioned Work${t.totalWorks === 1 ? "" : "s"}`
        : activeFundCategories.length === 0
        ? "0 Works (Filter Off)"
        : dmfEnabled
        ? "District DMF Pool"
        : `0 ${filterTag} Works`;
  }
  if (projSplitEl) {
    if (t.totalWorks > 0) {
      const mix = [];
      if (t.csrCount) mix.push(`${t.csrCount} CSR`);
      if (t.dmfCount) mix.push(`${t.dmfCount} DMF`);
      if (t.p4Count) mix.push(`${t.p4Count} P4`);
      if (t.deptCount) mix.push(`${t.deptCount} Dept`);
      const statuses = [];
      if (t.completedCount) statuses.push(`${t.completedCount} Comp`);
      if (t.inProgressCount) statuses.push(`${t.inProgressCount} Prog`);
      if (t.notStartedCount) statuses.push(`${t.notStartedCount} NS`);
      if (t.tenderCount) statuses.push(`${t.tenderCount} Tender`);
      projSplitEl.textContent = `${mix.join(" · ")} (${statuses.join(", ")})`;
    } else if (activeFundCategories.length === 0) {
      projSplitEl.textContent = "Toggle CSR, DMF, or P4 dots in legend";
    } else if (dmfEnabled) {
      projSplitEl.textContent = "17 Comp / 19 Prog / 10 NS in Balance DMF Pool";
    } else {
      projSplitEl.textContent = `Filtered by: ${filterTag} only`;
    }
  }
  if (benEl) {
    benEl.textContent =
      t.sponsors.length > 0
        ? t.sponsors.slice(0, 2).join(", ")
        : dmfEnabled
        ? "DMF / District Collectorate"
        : `No ${filterTag} Agency Recorded`;
  }
  if (habEl) {
    const roleTag = t.isHQ ? "District HQ" : t.isDivisionHQ ? "Divisional HQ" : "Mandal Block";
    habEl.textContent = `${t.division} Revenue Division · ${roleTag}`;
  }
  if (deptEl) {
    deptEl.textContent =
      t.departments.length > 0
        ? t.departments.slice(0, 2).join(", ")
        : dmfEnabled
        ? "PR / RWS&S / APEWIDC / R&B"
        : "Open for Departmental / Corporate Proposals";
  }
  if (prioEl) {
    const theme = getMandalColorTheme(t);
    prioEl.textContent = `${theme.badgeClass} · Statement 27.08.2026`;
  }
  if (sectorTagsEl) {
    sectorTagsEl.textContent =
      t.sectors.length > 0 ? t.sectors.slice(0, 2).join(" · ") : `Filter: ${filterTag}`;
  }

  if (projectsListEl) {
    if (t.matchedProjects.length > 0) {
      projectsListEl.innerHTML = t.matchedProjects
        .map((p) => {
          const est = parseBudgetToLakhs(p);
          const exp = typeof p.expenditure_lakhs === "number" ? p.expenditure_lakhs : 0;
          const badgeTone =
            p.status === "Completed"
              ? "text-success border-success"
              : p.status === "In Progress"
              ? "text-primary border-primary"
              : "text-warning border-warning";
          return `
          <div class="p-2 bg-light border rounded-2 d-flex justify-content-between align-items-center gap-2">
            <div style="min-width:0;">
              <span class="d-block fw-bold text-dark text-truncate" style="font-size: 0.79rem;" title="${escapeHtml(p.title)}">
                ${escapeHtml(p.title)}
              </span>
              <small class="text-muted d-block text-truncate" style="font-size: 0.7rem;">
                <span class="fw-bold text-dark">${escapeHtml(p.dpr_code || p.fund_type || "WORK")}</span>
                · ${escapeHtml(p.sponsor || p.department)}
                · <span class="fw-semibold ${badgeTone}">${escapeHtml(p.status || "Sanctioned")}</span>
              </small>
            </div>
            <div class="text-end flex-shrink-0">
              <span class="badge bg-white text-dark border fw-bold d-block" style="font-family: var(--font-mono); font-size: 0.72rem;">
                ₹${est.toFixed(2)} L
              </span>
              <small class="text-muted" style="font-size: 0.65rem; font-family: var(--font-mono);">
                Exp: ₹${exp.toFixed(2)} L
              </small>
            </div>
          </div>`;
        })
        .join("");
    } else if (activeFundCategories.length === 0) {
      projectsListEl.innerHTML = `
        <div class="p-2.5 bg-light border rounded-2 small text-muted">
          <strong class="text-dark d-block mb-0.5">All Fund Categories Toggled Off</strong>
          Click <strong>CSR</strong>, <strong>DMF</strong>, or <strong>P4</strong> in the map legend to display sanctioned works in ${escapeHtml(t.name)} Mandal.
        </div>
      `;
    } else if (dmfEnabled) {
      projectsListEl.innerHTML = `
        <div class="p-2.5 bg-light border rounded-2 small text-muted">
          <strong class="text-dark d-block mb-0.5">Covered under District DMF Pool &amp; New Proposals (${escapeHtml(t.name)})</strong>
          ${escapeHtml(t.name)} Mandal is covered under the Balance 46 DMF Sanctioned Infrastructure, Drinking Water, Health &amp; Education Works (₹726.85 Lakhs District Pool). Corporates &amp; Departments can also propose new CSR or P4 interventions here.
        </div>
      `;
    } else {
      projectsListEl.innerHTML = `
        <div class="p-2.5 bg-light border rounded-2 small text-muted">
          <strong class="text-dark d-block mb-0.5">No Itemized ${escapeHtml(filterTag)} Works in ${escapeHtml(t.name)}</strong>
          Toggle additional fund categories in the map legend or submit a new ${escapeHtml(filterTag)} adoption proposal for ${escapeHtml(t.name)} Mandal.
        </div>
      `;
    }
  }

  if (filterBtnEl) {
    filterBtnEl.innerHTML = `<i class="bi bi-funnel me-1"></i> Filter Available Projects in ${escapeHtml(t.name)}`;
    filterBtnEl.onclick = () => filterAvailableProjectsByMandalFromMap(t.name);
  }

  if (adoptBtnEl) {
    adoptBtnEl.onclick = () => {
      const topProj = t.matchedProjects[0];
      const adoptTitle = topProj
        ? `${topProj.dpr_code ? topProj.dpr_code + ": " : ""}${topProj.title} (${t.name} Mandal)`
        : `New CSR / P4 Proposal — ${t.name} Mandal (${t.division} Division)`;
      const adoptSector = topProj ? topProj.sector : "Rural Development Projects";
      if (typeof window.applyEoIPrefill === "function") {
        window.applyEoIPrefill(adoptTitle, adoptSector);
      }
    };
  }

  document.querySelectorAll(".mandal-hover-pill").forEach((pill) => {
    pill.classList.toggle("is-active", pill.getAttribute("data-mandal-id") === t.id);
  });

  mandalLayerRegistry.forEach((entry, id) => {
    const isTarget = id === t.id;
    const entryTelemetry = computeMandalTelemetry(entry.mandal);
    const theme = getMandalColorTheme(entryTelemetry);
    entry.polygon.setStyle({
      weight: isTarget ? 2.6 : 1.15,
      color: isTarget ? "#10291a" : theme.strokeColor,
      fillColor: theme.fillColor,
      fillOpacity: isTarget ? Math.min(0.46, (theme.fillOpacity || 0.2) + 0.18) : theme.fillOpacity || 0.18,
      dashArray: theme.dashArray || null
    });
    entry.circle.setStyle({
      weight: isTarget ? 2.5 : 1.5,
      radius: isTarget ? entry.baseRadius + 3 : entry.baseRadius,
      fillColor: theme.fillColor,
      fillOpacity: isTarget ? 0.96 : theme.markerOpacity || 0.82
    });
  });
}

function filterAvailableProjectsByMandalFromMap(mandalName) {
  if (typeof window.applyHomeProjectsMandalSearch === "function") {
    window.applyHomeProjectsMandalSearch(mandalName);
  } else {
    const searchInput = document.getElementById("home-projects-search-input");
    if (searchInput) {
      searchInput.value = mandalName;
      searchInput.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }
  const projectBankSection = document.getElementById("project-bank");
  if (projectBankSection) {
    projectBankSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function renderMandalDirectoryMatrix(searchQuery = "") {
  const container = document.getElementById("mandal-directory-pills");
  const countLabel = document.getElementById("atlas-visible-mandals-count");
  if (!container) return;

  const q = searchQuery.toLowerCase().trim();
  const visibleMandals = MANDALS_32_DATA.filter((m) => {
    const matchesDivision = activeDivisionFilter === "All" || m.division === activeDivisionFilter;
    const matchesSearch =
      !q ||
      m.name.toLowerCase().includes(q) ||
      (m.fullName && m.fullName.toLowerCase().includes(q)) ||
      m.division.toLowerCase().includes(q);
    return matchesDivision && matchesSearch;
  });

  if (countLabel) {
    countLabel.textContent =
      activeDivisionFilter === "All" && !q
        ? "Showing all 32 Mandals across 5 Revenue Divisions"
        : `Showing ${visibleMandals.length} of 32 Mandals${activeDivisionFilter !== "All" ? ` in ${activeDivisionFilter} Division` : ""}`;
  }

  const dmfEnabled = activeFundCategories.includes("DMF");
  container.innerHTML = visibleMandals
    .map((m) => {
      const t = computeMandalTelemetry(m);
      const isActive = m.id === activeSelectedMandalId;
      const pillOutlay =
        t.estLakhs > 0
          ? formatLakhsLabel(t.estLakhs, true)
          : activeFundCategories.length === 0
          ? "—"
          : dmfEnabled
          ? "DMF Pool"
          : "₹0 L";
      return `
        <button
          type="button"
          class="mandal-hover-pill ${isActive ? "is-active" : ""} ${t.totalWorks === 0 && !dmfEnabled ? "is-dimmed" : ""}"
          data-mandal-id="${escapeHtml(m.id)}"
          data-mandal-name="${escapeHtml(m.name)}"
          title="Hover to inspect ${escapeHtml(m.fullName || m.name)} Mandal (${escapeHtml(m.division)} Division) · Click to filter Available Projects">
          <span>${escapeHtml(m.name)}</span>
          <span class="pill-outlay">${pillOutlay}</span>
        </button>
      `;
    })
    .join("");

  container.querySelectorAll(".mandal-hover-pill").forEach((pill) => {
    const mandalId = pill.getAttribute("data-mandal-id");
    const mandalName = pill.getAttribute("data-mandal-name");

    pill.addEventListener("mouseenter", () => {
      updateTelemetryPanel(mandalId);
      const entry = mandalLayerRegistry.get(mandalId);
      if (entry && leafletMapInstance) {
        entry.circle.openTooltip();
      }
    });

    pill.addEventListener("mouseleave", () => {
      const entry = mandalLayerRegistry.get(mandalId);
      if (entry) {
        entry.circle.closeTooltip();
      }
    });

    pill.addEventListener("click", () => {
      updateTelemetryPanel(mandalId);
      const entry = mandalLayerRegistry.get(mandalId);
      if (entry && leafletMapInstance) {
        leafletMapInstance.panTo([entry.mandal.lat, entry.mandal.lng], { animate: true });
        entry.circle.openTooltip();
      }
      filterAvailableProjectsByMandalFromMap(mandalName);
    });
  });
}

function renderMapLayers() {
  if (!leafletMapInstance) return;

  mandalLayerRegistry.forEach((entry) => {
    leafletMapInstance.removeLayer(entry.polygon);
    leafletMapInstance.removeLayer(entry.circle);
  });
  mandalLayerRegistry.clear();

  const visibleBounds = [];

  MANDALS_32_DATA.forEach((mandal, idx) => {
    if (activeDivisionFilter !== "All" && mandal.division !== activeDivisionFilter) {
      return;
    }

    const telemetry = computeMandalTelemetry(mandal);
    const theme = getMandalColorTheme(telemetry);
    const polyCoords = buildMandalRegionPolygonCoords(mandal.lat, mandal.lng, idx);
    const baseRadius = telemetry.estLakhs > 0 ? Math.min(14, Math.max(7, Math.round(telemetry.estLakhs / 38) + 6)) : 5;

    const polygon = L.polygon(polyCoords, {
      color: theme.strokeColor,
      weight: 1.15,
      fillColor: theme.fillColor,
      fillOpacity: theme.fillOpacity || 0.18,
      dashArray: theme.dashArray || null
    }).addTo(leafletMapInstance);

    const circle = L.circleMarker([mandal.lat, mandal.lng], {
      radius: baseRadius,
      color: "#ffffff",
      weight: 1.5,
      fillColor: theme.fillColor,
      fillOpacity: theme.markerOpacity || 0.85
    }).addTo(leafletMapInstance);

    const tooltipHtml = buildHoverTooltipHtml(telemetry);

    polygon.bindTooltip(tooltipHtml, {
      className: "mandal-hover-tooltip",
      sticky: true,
      direction: "top",
      offset: [0, -8]
    });

    circle.bindTooltip(tooltipHtml, {
      className: "mandal-hover-tooltip",
      direction: "top",
      offset: [0, -10]
    });

    const handleHoverIn = () => {
      updateTelemetryPanel(mandal.id);
    };

    const handleClick = () => {
      updateTelemetryPanel(mandal.id);
      filterAvailableProjectsByMandalFromMap(mandal.name);
    };

    polygon.on("mouseover", handleHoverIn);
    polygon.on("click", handleClick);
    circle.on("mouseover", handleHoverIn);
    circle.on("click", handleClick);

    mandalLayerRegistry.set(mandal.id, {
      mandal,
      polygon,
      circle,
      baseRadius
    });

    visibleBounds.push([mandal.lat, mandal.lng]);
  });

  if (visibleBounds.length > 1) {
    leafletMapInstance.fitBounds(visibleBounds, { padding: [28, 28], maxZoom: 11 });
  }
}

function updateDistrictSummaryBadge() {
  const badgeEl = document.getElementById("atlas-district-summary-badge");
  if (!badgeEl) return;

  const helper = getMapFiltersHelper();
  if (helper) {
    const summary = helper.computeFilteredDistrictSummary(
      officialFundsSummary,
      livePortalProjects,
      activeFundCategories
    );
    if (activeFundCategories.length === 0) {
      badgeEl.textContent = "32 Mandals · 0 Works Selected — Click CSR, DMF, or P4 in legend";
      return;
    }
    badgeEl.textContent = `32 Mandals · 5 Divisions · ${summary.works} Works · ₹${summary.estimatedLakhs.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} L Sanctioned (${summary.activeLabel})`;
    return;
  }

  badgeEl.textContent =
    "32 Mandals · 5 Divisions · 92 Works · ₹3,821.27 L Sanctioned (CSR · DMF · P4)";
}

function syncLegendToggleControls() {
  const toggles = document.querySelectorAll("#atlas-fund-legend-toggles [data-fund-toggle]");
  toggles.forEach((btn) => {
    const code = (btn.getAttribute("data-fund-toggle") || "").toUpperCase();
    const isOn = activeFundCategories.includes(code);
    btn.setAttribute("aria-checked", isOn ? "true" : "false");
    btn.classList.toggle("is-active", isOn);
    btn.classList.toggle("is-off", !isOn);
  });

  const resetBtn = document.getElementById("atlas-legend-reset-btn");
  if (resetBtn) {
    const allOn = activeFundCategories.length === 3;
    resetBtn.classList.toggle("d-none", allOn);
  }
}

function applyFundLegendChange() {
  syncLegendToggleControls();
  renderMapLayers();
  renderMandalDirectoryMatrix(document.getElementById("atlas-mandal-search")?.value || "");
  updateTelemetryPanel(activeSelectedMandalId);
  updateDistrictSummaryBadge();
}

window.refreshDistrictImpactMap = function (projects) {
  if (Array.isArray(projects)) {
    livePortalProjects = projects;
  }
  if (!leafletMapInstance) return;
  applyFundLegendChange();
};

document.addEventListener("DOMContentLoaded", async function () {
  const mapEl = document.getElementById("district-leaflet-map");
  if (!mapEl || typeof L === "undefined") return;

  try {
    const [projRes, summaryRes] = await Promise.all([
      fetch("/api/projects"),
      fetch("/api/funds-summary")
    ]);
    const projData = await projRes.json();
    if (projData && projData.ok && Array.isArray(projData.data)) {
      livePortalProjects = projData.data;
    }
    const summaryData = await summaryRes.json();
    if (summaryData && summaryData.ok) {
      officialFundsSummary = summaryData;
    }
  } catch (_err) {
    livePortalProjects = [];
  }

  leafletMapInstance = L.map("district-leaflet-map", {
    scrollWheelZoom: false,
    zoomControl: true
  }).setView([14.12, 77.75], 9);

  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors | Sri Sathya Sai District CSR, DMF & P4 Cell (32 Mandals)",
    maxZoom: 18
  }).addTo(leafletMapInstance);

  syncLegendToggleControls();
  renderMapLayers();
  renderMandalDirectoryMatrix();
  updateTelemetryPanel("MDL-01");
  updateDistrictSummaryBadge();

  // Interactive Fund Category Legend Toggle Switches (CSR, DMF, P4)
  document.querySelectorAll("#atlas-fund-legend-toggles [data-fund-toggle]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const code = (btn.getAttribute("data-fund-toggle") || "").toUpperCase();
      const helper = getMapFiltersHelper();
      if (helper) {
        activeFundCategories = helper.toggleFundCategory(activeFundCategories, code);
      } else {
        const idx = activeFundCategories.indexOf(code);
        if (idx >= 0) activeFundCategories.splice(idx, 1);
        else activeFundCategories.push(code);
      }
      applyFundLegendChange();
    });
  });

  const legendResetBtn = document.getElementById("atlas-legend-reset-btn");
  if (legendResetBtn) {
    legendResetBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      activeFundCategories = ["CSR", "DMF", "P4"];
      applyFundLegendChange();
    });
  }

  document.querySelectorAll("#atlas-division-filters .division-filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#atlas-division-filters .division-filter-btn").forEach((b) => {
        b.classList.remove("is-active");
      });
      btn.classList.add("is-active");
      activeDivisionFilter = btn.getAttribute("data-division") || "All";
      renderMapLayers();
      renderMandalDirectoryMatrix(document.getElementById("atlas-mandal-search")?.value || "");

      const firstMandalInDiv = MANDALS_32_DATA.find(
        (m) => activeDivisionFilter === "All" || m.division === activeDivisionFilter
      );
      if (firstMandalInDiv) {
        updateTelemetryPanel(firstMandalInDiv.id);
      }
    });
  });

  const atlasSearchInput = document.getElementById("atlas-mandal-search");
  if (atlasSearchInput) {
    atlasSearchInput.addEventListener("input", () => {
      const q = atlasSearchInput.value.trim().toLowerCase();
      renderMandalDirectoryMatrix(q);
      if (q.length >= 2) {
        const match = MANDALS_32_DATA.find(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            (m.fullName && m.fullName.toLowerCase().includes(q)) ||
            m.aliases.some((a) => a.includes(q))
        );
        if (match) {
          if (activeDivisionFilter !== "All" && match.division !== activeDivisionFilter) {
            activeDivisionFilter = "All";
            document.querySelectorAll("#atlas-division-filters .division-filter-btn").forEach((b) => {
              b.classList.toggle("is-active", b.getAttribute("data-division") === "All");
            });
            renderMapLayers();
          }
          updateTelemetryPanel(match.id);
          const entry = mandalLayerRegistry.get(match.id);
          if (entry && leafletMapInstance) {
            leafletMapInstance.panTo([match.lat, match.lng], { animate: true });
            entry.circle.openTooltip();
          }
        }
      }
    });
  }
});
