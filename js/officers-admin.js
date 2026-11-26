/**
 * officers-admin.js
 * Site-wide District Collector & Joint Collector Profile Hydration,
 * Success Stories Renderer, CSR Portal Proposal PDF Modal Viewer,
 * and In-Memory Authenticated Admin Officer Transfer & Portal Management Workspace.
 */
(function () {
  "use strict";

  // In-memory admin token ONLY (never persisted to localStorage or sessionStorage)
  var adminBearerToken = null;
  var currentAdminUser = null;
  var cachedOfficers = null;
  var cachedSuccessStories = [];
  var cachedProjects = [];
  var pendingCollectorPhotoDataUrl = null;
  var pendingJcPhotoDataUrl = null;

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function notifyToast(opts) {
    if (typeof window.showCivicToast === "function") {
      window.showCivicToast(opts);
    }
  }

  // Hydrate all DOM nodes bound to collector and joint_collector attributes
  function applyOfficersToDOM(officers) {
    if (!officers) return;
    cachedOfficers = officers;
    window.__CSR_OFFICERS__ = officers;

    ["collector", "joint_collector"].forEach(function (roleKey) {
      var info = officers[roleKey];
      if (!info) return;

      document.querySelectorAll('[data-officer-photo="' + roleKey + '"]').forEach(function (imgEl) {
        if (info.photoUrl) {
          imgEl.setAttribute("src", info.photoUrl);
        }
        if (info.name) {
          imgEl.setAttribute("alt", info.name + " - " + (info.shortDesignation || info.designation || ""));
        }
      });

      document.querySelectorAll('[data-officer-name="' + roleKey + '"]').forEach(function (el) {
        if (info.name) el.textContent = info.name;
      });

      document.querySelectorAll('[data-officer-short-name="' + roleKey + '"]').forEach(function (el) {
        if (info.shortName || info.name) el.textContent = info.shortName || info.name;
      });

      document.querySelectorAll('[data-officer-designation="' + roleKey + '"]').forEach(function (el) {
        if (info.designation) el.textContent = info.designation;
      });

      document.querySelectorAll('[data-officer-short-designation="' + roleKey + '"]').forEach(function (el) {
        if (info.shortDesignation || info.designation) {
          el.textContent = info.shortDesignation || info.designation;
        }
      });

      document.querySelectorAll('[data-officer-committee="' + roleKey + '"]').forEach(function (el) {
        if (info.committeeRole) el.textContent = info.committeeRole;
      });

      document.querySelectorAll('[data-officer-kicker="' + roleKey + '"]').forEach(function (el) {
        if (info.kicker) el.textContent = info.kicker;
      });

      document.querySelectorAll('[data-officer-message="' + roleKey + '"]').forEach(function (el) {
        if (info.message) el.textContent = "“" + info.message.replace(/^[“"]|[”"]$/g, "") + "”";
      });

      document.querySelectorAll('[data-officer-email="' + roleKey + '"]').forEach(function (el) {
        if (info.email) {
          if (el.tagName === "A") {
            el.setAttribute("href", "mailto:" + info.email);
          }
          var span = el.querySelector(".email-text");
          if (span) {
            span.textContent = info.email;
          } else {
            el.textContent = info.email;
          }
        }
      });

      document.querySelectorAll('[data-officer-secondary-email="' + roleKey + '"]').forEach(function (el) {
        if (info.secondaryEmail) {
          el.classList.remove("d-none");
          if (el.tagName === "A") {
            el.setAttribute("href", "mailto:" + info.secondaryEmail);
          }
          var span = el.querySelector(".email-text");
          if (span) {
            span.textContent = info.secondaryEmail;
          } else {
            el.textContent = info.secondaryEmail;
          }
        } else {
          el.classList.add("d-none");
        }
      });
    });
  }

  async function fetchAndHydrateOfficers() {
    try {
      var res = await fetch("/api/officers");
      var json = await res.json();
      if (json && json.ok && json.officers) {
        applyOfficersToDOM(json.officers);
      }
    } catch (_err) {}
  }

  // Render Homepage Success Stories & Before/After Transformation Showcase
  function renderSuccessStoriesGrid(stories) {
    cachedSuccessStories = Array.isArray(stories) ? stories : [];
    var gridEl = document.getElementById("success-stories-grid");
    if (!gridEl) return;

    if (cachedSuccessStories.length === 0) {
      gridEl.innerHTML =
        '<div class="col-12"><div class="p-4 bg-white border rounded-3 text-muted small">No success stories currently listed.</div></div>';
      return;
    }

    gridEl.innerHTML = cachedSuccessStories
      .map(function (item) {
        return (
          '<div class="col-lg-4 col-md-6">' +
          '<article class="success-story-card">' +
          '<div class="d-flex justify-content-between align-items-center mb-2">' +
          '<span class="dpr-code-tag">' +
          escapeHtml(item.code || "CSR-WORK") +
          " · " +
          escapeHtml(item.completedDate || "Commissioned") +
          "</span>" +
          '<span class="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25" style="font-size: 0.7rem;">Verified Impact</span>' +
          "</div>" +
          '<h3 class="h5 fw-bold text-dark mb-1" style="line-height: 1.35;">' +
          escapeHtml(item.title) +
          "</h3>" +
          '<p class="small text-muted mb-2.5">' +
          '<strong class="text-dark">' +
          escapeHtml(item.sector) +
          "</strong> · " +
          escapeHtml(item.mandal) +
          "</p>" +
          '<div class="success-impact-banner">' +
          "<div>" +
          '<span class="pdf-metric-lbl">CSR Outlay</span>' +
          '<span class="pdf-metric-val">' +
          escapeHtml(item.outlay) +
          "</span>" +
          "</div>" +
          '<div class="text-end">' +
          '<span class="pdf-metric-lbl">Verified Outcome</span>' +
          '<span class="fw-bold text-success small" style="font-variant-numeric: tabular-nums;">' +
          escapeHtml(item.impactMetric) +
          "</span>" +
          "</div>" +
          "</div>" +
          '<div class="before-after-grid">' +
          '<div class="ba-column ba-column--before">' +
          '<span class="ba-kicker"><i class="bi bi-clock-history me-1"></i>Before Intervention</span>' +
          "<div>" +
          escapeHtml(item.beforeState) +
          "</div>" +
          "</div>" +
          '<div class="ba-column ba-column--after">' +
          '<span class="ba-kicker"><i class="bi bi-check2-circle me-1"></i>After CSR Intervention</span>' +
          "<div>" +
          escapeHtml(item.afterState) +
          "</div>" +
          "</div>" +
          "</div>" +
          '<div class="small text-muted mb-2">' +
          '<i class="bi bi-people-fill text-primary me-1"></i><strong>Beneficiaries:</strong> ' +
          escapeHtml(item.beneficiaries) +
          "<br>" +
          '<i class="bi bi-building-check text-primary me-1"></i><strong>Implementing Partner:</strong> ' +
          escapeHtml(item.partner) +
          "</div>" +
          '<div class="partner-testimonial-box">' +
          '<p class="fst-italic mb-1 text-dark">“' +
          escapeHtml(item.quote) +
          "”</p>" +
          '<small class="fw-semibold text-muted">— ' +
          escapeHtml(item.quoteAuthor) +
          "</small>" +
          "</div>" +
          "</article>" +
          "</div>"
        );
      })
      .join("");
  }

  async function fetchAndRenderSuccessStories() {
    var gridEl = document.getElementById("success-stories-grid");
    if (!gridEl && !document.getElementById("adminWorkspaceModal")) return;
    try {
      var res = await fetch("/api/success-stories");
      var json = await res.json();
      if (json && json.ok && Array.isArray(json.data)) {
        renderSuccessStoriesGrid(json.data);
      }
    } catch (_err) {}
  }

  // Convert uploaded file into a clean resized JPEG DataURL so officer photos upload fast and crisp
  function readAndPreparePhotoFile(file, callback) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      var rawDataUrl = ev.target.result;
      var img = new Image();
      img.onload = function () {
        var maxDim = 720;
        var w = img.width;
        var h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w > h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        var canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        var compressedDataUrl = canvas.toDataURL("image/jpeg", 0.92);
        callback(compressedDataUrl);
      };
      img.onerror = function () {
        callback(rawDataUrl);
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  }

  // Ensure Admin Workspace Modal exists in DOM on every page
  function ensureAdminWorkspaceModal() {
    if (document.getElementById("adminWorkspaceModal")) return;

    var modalWrapper = document.createElement("div");
    modalWrapper.innerHTML =
      '<div class="modal fade" id="adminWorkspaceModal" tabindex="-1" aria-labelledby="adminWorkspaceModalLabel" aria-hidden="true">' +
      '<div class="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">' +
      '<div class="modal-content border rounded-3">' +
      '<div class="modal-header border-bottom px-4 py-3 bg-light">' +
      "<div>" +
      '<span class="section-kicker mb-0">District Collectorate Peshi · Official Administrative Desk</span>' +
      '<h3 class="modal-title h5 fw-bold text-dark mb-0" id="adminWorkspaceModalLabel">Officer Transfer &amp; CSR Portal Management Dashboard</h3>' +
      "</div>" +
      '<div class="d-flex align-items-center gap-2">' +
      '<span id="admin-active-session-badge" class="badge bg-success d-none">Signed In: sss.peshi.collector@gmail.com</span>' +
      '<button type="button" id="admin-logout-btn" class="btn btn-sm btn-outline-danger fw-bold d-none">Sign Out</button>' +
      '<button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>' +
      "</div>" +
      "</div>" +
      '<div class="modal-body p-4">' +
      "<!-- View 1: Admin Login Screen -->" +
      '<div id="admin-login-panel" class="mx-auto py-3" style="max-width: 480px;">' +
      '<div class="p-4 bg-white border rounded-3">' +
      '<span class="section-kicker">Collector Peshi Authentication</span>' +
      '<h4 class="h5 fw-bold text-dark mb-2">Administrator Sign-In</h4>' +
      '<p class="small text-muted mb-3">Sign in with the official Collector Peshi administrator ID to update District Collector and Joint Collector profiles/photos upon officer transfer, review EOI proposals, and manage CSR projects or success stories.</p>' +
      '<form id="adminLoginForm" novalidate>' +
      '<div class="mb-3">' +
      '<label for="admin_login_email" class="form-label small fw-semibold">Official Admin Email ID *</label>' +
      '<input type="email" id="admin_login_email" class="form-control" value="sss.peshi.collector@gmail.com" placeholder="sss.peshi.collector@gmail.com" required>' +
      "</div>" +
      '<div class="mb-3">' +
      '<label for="admin_login_password" class="form-label small fw-semibold">Administrator Password *</label>' +
      '<input type="password" id="admin_login_password" class="form-control" placeholder="Enter Peshi Admin Password" required>' +
      "</div>" +
      '<div id="adminLoginStatus" class="mb-3" role="status" aria-live="polite"></div>' +
      '<button type="submit" id="adminLoginSubmitBtn" class="btn btn-primary w-100 py-2 fw-bold">' +
      '<i class="bi bi-shield-lock me-1"></i> Sign In to Collectorate Admin Dashboard' +
      "</button>" +
      "</form>" +
      "</div>" +
      "</div>" +
      "<!-- View 2: Authenticated Admin Management Workspace -->" +
      '<div id="admin-dashboard-panel" class="d-none">' +
      '<ul class="nav nav-tabs mb-4" id="adminWorkspaceTabs" role="tablist">' +
      '<li class="nav-item" role="presentation">' +
      '<button class="nav-link active fw-bold small" id="tab-officers-btn" data-bs-toggle="tab" data-bs-target="#tab-officers-pane" type="button" role="tab">' +
      '<i class="bi bi-person-badge me-1"></i>1. Collector &amp; Joint Collector Profiles (Officer Transfer)' +
      "</button>" +
      "</li>" +
      '<li class="nav-item" role="presentation">' +
      '<button class="nav-link fw-bold small" id="tab-proposals-btn" data-bs-toggle="tab" data-bs-target="#tab-proposals-pane" type="button" role="tab">' +
      '<i class="bi bi-inbox me-1"></i>2. Submitted EOI Proposals &amp; Helpdesk Inquiries' +
      "</button>" +
      "</li>" +
      '<li class="nav-item" role="presentation">' +
      '<button class="nav-link fw-bold small" id="tab-stories-projects-btn" data-bs-toggle="tab" data-bs-target="#tab-stories-projects-pane" type="button" role="tab">' +
      '<i class="bi bi-trophy me-1"></i>3. Manage Success Stories &amp; CSR Projects' +
      "</button>" +
      "</li>" +
      "</ul>" +
      '<div class="tab-content">' +
      "<!-- Tab 1: Officer Transfer & Profile Editor -->" +
      '<div class="tab-pane fade show active" id="tab-officers-pane" role="tabpanel">' +
      '<form id="adminOfficersForm">' +
      '<div class="row g-4">' +
      "<!-- District Collector Editor -->" +
      '<div class="col-lg-6">' +
      '<div class="admin-officer-editor">' +
      '<span class="section-kicker">Chair, District CSR Committee</span>' +
      '<h4 class="h6 fw-bold text-dark mb-3 pb-2 border-bottom">District Collector &amp; Magistrate Profile</h4>' +
      '<div class="d-flex align-items-center gap-3 mb-3">' +
      '<img id="admin-collector-preview" src="img/collector.jpg" alt="Collector Preview" class="officer-photo-upload-preview">' +
      '<div class="flex-grow-1">' +
      '<label for="admin_collector_photo_file" class="form-label small fw-semibold mb-1">Upload New Collector Photo (JPEG/PNG)</label>' +
      '<input type="file" id="admin_collector_photo_file" class="form-control form-control-sm mb-1" accept="image/jpeg,image/png,image/webp">' +
      '<small class="text-muted d-block" style="font-size: 0.72rem;">Select photo from computer when officer transfers; updates header, homepage &amp; helpdesk immediately.</small>' +
      "</div>" +
      "</div>" +
      '<div class="row g-2.5">' +
      '<div class="col-md-7 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Full Official Name &amp; Service *</label>' +
      '<input type="text" id="admin_collector_name" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-md-5 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Header Badge Name *</label>' +
      '<input type="text" id="admin_collector_short_name" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-12 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Full Designation *</label>' +
      '<input type="text" id="admin_collector_designation" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-md-6 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Collector Official Email *</label>' +
      '<input type="email" id="admin_collector_email" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-md-6 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Collector Peshi Email *</label>' +
      '<input type="email" id="admin_collector_secondary_email" class="form-control form-control-sm">' +
      "</div>" +
      '<div class="col-12 mb-1">' +
      '<label class="form-label small fw-semibold mb-1">Collector’s Official Message to CSR Partners *</label>' +
      '<textarea id="admin_collector_message" class="form-control form-control-sm" rows="4" required></textarea>' +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "<!-- Joint Collector Editor -->" +
      '<div class="col-lg-6">' +
      '<div class="admin-officer-editor">' +
      '<span class="section-kicker">Vice-Chair &amp; Reviewing Authority</span>' +
      '<h4 class="h6 fw-bold text-dark mb-3 pb-2 border-bottom">Joint Collector &amp; Addl. District Magistrate Profile</h4>' +
      '<div class="d-flex align-items-center gap-3 mb-3">' +
      '<img id="admin-jc-preview" src="img/joint-collector.jpg" alt="Joint Collector Preview" class="officer-photo-upload-preview">' +
      '<div class="flex-grow-1">' +
      '<label for="admin_jc_photo_file" class="form-label small fw-semibold mb-1">Upload New Joint Collector Photo (JPEG/PNG)</label>' +
      '<input type="file" id="admin_jc_photo_file" class="form-control form-control-sm mb-1" accept="image/jpeg,image/png,image/webp">' +
      '<small class="text-muted d-block" style="font-size: 0.72rem;">Select photo from computer when Joint Collector transfers; updates across portal immediately.</small>' +
      "</div>" +
      "</div>" +
      '<div class="row g-2.5">' +
      '<div class="col-md-7 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Full Official Name &amp; Service *</label>' +
      '<input type="text" id="admin_jc_name" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-md-5 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Header Badge Name *</label>' +
      '<input type="text" id="admin_jc_short_name" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-12 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Full Designation *</label>' +
      '<input type="text" id="admin_jc_designation" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-md-6 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Joint Collector Official Email *</label>' +
      '<input type="email" id="admin_jc_email" class="form-control form-control-sm" required>' +
      "</div>" +
      '<div class="col-md-6 mb-2">' +
      '<label class="form-label small fw-semibold mb-1">Peshi / Coordination Email</label>' +
      '<input type="email" id="admin_jc_secondary_email" class="form-control form-control-sm">' +
      "</div>" +
      '<div class="col-12 mb-1">' +
      '<label class="form-label small fw-semibold mb-1">Joint Collector’s Official Message to CSR Partners *</label>' +
      '<textarea id="admin_jc_message" class="form-control form-control-sm" rows="4" required></textarea>' +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      '<div id="adminOfficersSaveStatus" class="mt-3" role="status" aria-live="polite"></div>' +
      '<div class="d-flex justify-content-end mt-3 pt-3 border-top">' +
      '<button type="submit" id="adminSaveOfficersBtn" class="btn btn-primary px-4 py-2 fw-bold">' +
      '<i class="bi bi-check2-circle me-1"></i> Save Officer Profiles &amp; Apply Site-Wide' +
      "</button>" +
      "</div>" +
      "</form>" +
      "</div>" +
      "<!-- Tab 2: EOI Proposals & Helpdesk Inquiries -->" +
      '<div class="tab-pane fade" id="tab-proposals-pane" role="tabpanel">' +
      '<div class="d-flex justify-content-between align-items-center mb-3">' +
      '<h4 class="h6 fw-bold text-dark mb-0">Submitted Expressions of Interest (Form CSR-01)</h4>' +
      '<button type="button" id="admin-refresh-proposals-btn" class="btn btn-sm btn-outline-primary fw-bold">' +
      '<i class="bi bi-arrow-repeat me-1"></i> Refresh Dockets' +
      "</button>" +
      "</div>" +
      '<div id="admin-proposals-table-wrap" class="table-responsive mb-4"></div>' +
      '<h4 class="h6 fw-bold text-dark mb-2">Helpdesk &amp; Site-Visit Inquiries</h4>' +
      '<div id="admin-inquiries-table-wrap" class="table-responsive"></div>' +
      "</div>" +
      "<!-- Tab 3: Manage Success Stories & CSR Projects -->" +
      '<div class="tab-pane fade" id="tab-stories-projects-pane" role="tabpanel">' +
      '<div class="row g-4">' +
      '<div class="col-lg-6">' +
      '<div class="p-3 bg-light border rounded-3 h-100">' +
      '<span class="section-kicker">Homepage Showcase</span>' +
      '<h4 class="h6 fw-bold text-dark mb-2">Add New CSR Success Story (Before &amp; After Impact)</h4>' +
      '<form id="adminAddStoryForm" class="row g-2 mb-3">' +
      '<div class="col-md-8">' +
      '<input type="text" id="story_title" class="form-control form-control-sm" placeholder="Completed Project Title *" required>' +
      "</div>" +
      '<div class="col-md-4">' +
      '<input type="text" id="story_outlay" class="form-control form-control-sm" placeholder="Outlay (e.g. ₹1.20 Cr) *" required>' +
      "</div>" +
      '<div class="col-md-6">' +
      '<input type="text" id="story_mandal" class="form-control form-control-sm" placeholder="Mandal(s) *" required>' +
      "</div>" +
      '<div class="col-md-6">' +
      '<input type="text" id="story_sector" class="form-control form-control-sm" placeholder="Sector (e.g. Healthcare & Sanitation) *" required>' +
      "</div>" +
      '<div class="col-md-6">' +
      '<input type="text" id="story_partner" class="form-control form-control-sm" placeholder="CSR Partner Organisation *" required>' +
      "</div>" +
      '<div class="col-md-6">' +
      '<input type="text" id="story_impact" class="form-control form-control-sm" placeholder="Headline Metric (e.g. 100% Expenditure Utilised) *" required>' +
      "</div>" +
      '<div class="col-md-6">' +
      '<textarea id="story_before" class="form-control form-control-sm" rows="2" placeholder="Before Intervention Baseline *" required></textarea>' +
      "</div>" +
      '<div class="col-md-6">' +
      '<textarea id="story_after" class="form-control form-control-sm" rows="2" placeholder="After CSR Intervention Transformation *" required></textarea>' +
      "</div>" +
      '<div class="col-12">' +
      '<input type="text" id="story_quote" class="form-control form-control-sm" placeholder="Partner Testimonial Quote (Optional)">' +
      "</div>" +
      '<div class="col-12">' +
      '<button type="submit" class="btn btn-sm btn-primary fw-bold w-100">Publish Success Story to Homepage</button>' +
      "</div>" +
      "</form>" +
      '<h5 class="small fw-bold text-uppercase text-muted mb-2">Published Success Stories</h5>' +
      '<div id="admin-stories-list" class="d-flex flex-column gap-2"></div>' +
      "</div>" +
      "</div>" +
      '<div class="col-lg-6">' +
      '<div class="p-3 bg-light border rounded-3 h-100">' +
      '<span class="section-kicker">CSR Project Bank Repository</span>' +
      '<h4 class="h6 fw-bold text-dark mb-2">Manage Available CSR Projects</h4>' +
      '<p class="small text-muted mb-2">Review or remove project proposals from the live CSR Project Bank, or click <strong>Add Departmental Proposal</strong> to publish a new project.</p>' +
      '<div id="admin-projects-list" class="d-flex flex-column gap-2" style="max-height: 420px; overflow-y: auto;"></div>' +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>" +
      "</div>";

    document.body.appendChild(modalWrapper.firstElementChild);
    bindAdminModalEvents();
  }

  function populateOfficerEditorFields() {
    if (!cachedOfficers) return;
    var c = cachedOfficers.collector || {};
    var jc = cachedOfficers.joint_collector || {};

    pendingCollectorPhotoDataUrl = null;
    pendingJcPhotoDataUrl = null;

    var cPrev = document.getElementById("admin-collector-preview");
    if (cPrev && c.photoUrl) cPrev.src = c.photoUrl;
    var cName = document.getElementById("admin_collector_name");
    if (cName) cName.value = c.name || "";
    var cShort = document.getElementById("admin_collector_short_name");
    if (cShort) cShort.value = c.shortName || c.name || "";
    var cDesig = document.getElementById("admin_collector_designation");
    if (cDesig) cDesig.value = c.designation || "";
    var cEmail = document.getElementById("admin_collector_email");
    if (cEmail) cEmail.value = c.email || "collector-sssai@ap.gov.in";
    var cSecEmail = document.getElementById("admin_collector_secondary_email");
    if (cSecEmail) cSecEmail.value = c.secondaryEmail || "sss.peshi.collector@gmail.com";
    var cMsg = document.getElementById("admin_collector_message");
    if (cMsg) cMsg.value = c.message || "";

    var jcPrev = document.getElementById("admin-jc-preview");
    if (jcPrev && jc.photoUrl) jcPrev.src = jc.photoUrl;
    var jcName = document.getElementById("admin_jc_name");
    if (jcName) jcName.value = jc.name || "";
    var jcShort = document.getElementById("admin_jc_short_name");
    if (jcShort) jcShort.value = jc.shortName || jc.name || "";
    var jcDesig = document.getElementById("admin_jc_designation");
    if (jcDesig) jcDesig.value = jc.designation || "";
    var jcEmail = document.getElementById("admin_jc_email");
    if (jcEmail) jcEmail.value = jc.email || "jc-sssai@ap.gov.in";
    var jcSecEmail = document.getElementById("admin_jc_secondary_email");
    if (jcSecEmail) jcSecEmail.value = jc.secondaryEmail || "sss.peshi.collector@gmail.com";
    var jcMsg = document.getElementById("admin_jc_message");
    if (jcMsg) jcMsg.value = jc.message || "";
  }

  async function loadAdminProposalsAndInquiries() {
    if (!adminBearerToken) return;
    var propWrap = document.getElementById("admin-proposals-table-wrap");
    var inqWrap = document.getElementById("admin-inquiries-table-wrap");
    try {
      var res = await fetch("/api/admin/proposals", {
        headers: { Authorization: "Bearer " + adminBearerToken }
      });
      var json = await res.json();
      if (!res.ok || !json.ok) return;

      var proposals = json.proposals || [];
      if (propWrap) {
        if (proposals.length === 0) {
          propWrap.innerHTML = '<div class="p-3 bg-light border rounded small text-muted">No EOI proposals submitted yet.</div>';
        } else {
          propWrap.innerHTML =
            '<table class="table table-sm table-bordered align-middle small mb-0">' +
            '<thead class="table-light"><tr><th>Docket Ref</th><th>Organisation &amp; Signatory</th><th>Sector &amp; Outlay</th><th>Project Preference</th><th>Review Status</th></tr></thead>' +
            "<tbody>" +
            proposals
              .map(function (p) {
                var statuses = ["Submitted", "Under Review", "Shortlisted for MoU", "Approved & Sanctioned"];
                var opts = statuses
                  .map(function (st) {
                    return '<option value="' + st + '"' + (p.status === st ? " selected" : "") + ">" + st + "</option>";
                  })
                  .join("");
                return (
                  "<tr>" +
                  '<td class="fw-bold" style="font-family: var(--font-mono);">' +
                  escapeHtml(p.referenceId) +
                  "</td>" +
                  "<td><strong>" +
                  escapeHtml(p.company_name) +
                  "</strong><br><span class=\"text-muted\">" +
                  escapeHtml(p.contact_person) +
                  " · " +
                  escapeHtml(p.email) +
                  " · " +
                  escapeHtml(p.phone) +
                  "</span></td>" +
                  "<td>" +
                  escapeHtml(p.sector) +
                  "<br><strong>" +
                  escapeHtml(p.outlay_amount) +
                  "</strong></td>" +
                  "<td>" +
                  escapeHtml(p.details || "General EoI") +
                  "</td>" +
                  "<td>" +
                  '<select class="form-select form-select-sm admin-proposal-status-select" data-proposal-id="' +
                  p.id +
                  '" data-record-type="proposal">' +
                  opts +
                  "</select>" +
                  "</td>" +
                  "</tr>"
                );
              })
              .join("") +
            "</tbody></table>";
        }
      }

      var inquiries = json.inquiries || [];
      if (inqWrap) {
        if (inquiries.length === 0) {
          inqWrap.innerHTML = '<div class="p-3 bg-light border rounded small text-muted">No helpdesk inquiries recorded yet.</div>';
        } else {
          inqWrap.innerHTML =
            '<table class="table table-sm table-bordered align-middle small mb-0">' +
            '<thead class="table-light"><tr><th>Ticket Ref</th><th>Sender</th><th>Subject</th><th>Message</th><th>Status</th></tr></thead>' +
            "<tbody>" +
            inquiries
              .map(function (c) {
                return (
                  "<tr>" +
                  '<td class="fw-bold" style="font-family: var(--font-mono);">' +
                  escapeHtml(c.referenceId) +
                  "</td>" +
                  "<td><strong>" +
                  escapeHtml(c.name) +
                  "</strong><br><span class=\"text-muted\">" +
                  escapeHtml(c.email) +
                  "</span></td>" +
                  "<td>" +
                  escapeHtml(c.subject) +
                  "</td>" +
                  "<td>" +
                  escapeHtml(c.message) +
                  "</td>" +
                  "<td><span class=\"badge bg-secondary\">" +
                  escapeHtml(c.status) +
                  "</span></td>" +
                  "</tr>"
                );
              })
              .join("") +
            "</tbody></table>";
        }
      }

      document.querySelectorAll(".admin-proposal-status-select").forEach(function (sel) {
        sel.addEventListener("change", async function () {
          var pid = this.getAttribute("data-proposal-id");
          var newSt = this.value;
          try {
            var r = await fetch("/api/admin/proposals/" + pid, {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                Authorization: "Bearer " + adminBearerToken
              },
              body: JSON.stringify({ status: newSt, recordType: "proposal" })
            });
            var resJson = await r.json();
            if (r.ok && resJson.ok) {
              notifyToast({
                type: "success",
                kicker: "Collectorate Admin Desk",
                title: "EOI Docket Status Updated",
                message: "Updated docket status to: " + newSt
              });
            }
          } catch (_e) {}
        });
      });
    } catch (_err) {}
  }

  async function loadAdminStoriesAndProjectsList() {
    var storiesList = document.getElementById("admin-stories-list");
    if (storiesList) {
      storiesList.innerHTML = cachedSuccessStories
        .map(function (s) {
          return (
            '<div class="p-2.5 bg-white border rounded d-flex justify-content-between align-items-center gap-2 small">' +
            "<div><strong>" +
            escapeHtml(s.title) +
            '</strong><br><span class="text-muted">' +
            escapeHtml(s.mandal) +
            " · " +
            escapeHtml(s.outlay) +
            " · " +
            escapeHtml(s.impactMetric) +
            "</span></div>" +
            '<button type="button" class="btn btn-sm btn-outline-danger py-0.5 px-2 fw-bold admin-delete-story-btn" data-story-id="' +
            s.id +
            '"><i class="bi bi-trash"></i></button>' +
            "</div>"
          );
        })
        .join("");

      storiesList.querySelectorAll(".admin-delete-story-btn").forEach(function (btn) {
        btn.addEventListener("click", async function () {
          var sid = this.getAttribute("data-story-id");
          if (!adminBearerToken) return;
          try {
            var r = await fetch("/api/success-stories/" + sid, {
              method: "DELETE",
              headers: { Authorization: "Bearer " + adminBearerToken }
            });
            var j = await r.json();
            if (r.ok && j.ok) {
              renderSuccessStoriesGrid(j.data || []);
              loadAdminStoriesAndProjectsList();
              notifyToast({
                type: "info",
                kicker: "Homepage Showcase",
                title: "Success Story Removed",
                message: "The selected success story has been removed from the homepage."
              });
            }
          } catch (_e) {}
        });
      });
    }

    var projList = document.getElementById("admin-projects-list");
    if (projList) {
      try {
        var r = await fetch("/api/projects");
        var j = await r.json();
        cachedProjects = (j && j.data) || [];
        projList.innerHTML = cachedProjects
          .map(function (p) {
            return (
              '<div class="p-2.5 bg-white border rounded d-flex justify-content-between align-items-center gap-2 small">' +
              "<div><span class=\"dpr-code-tag\">" +
              escapeHtml(p.dpr_code) +
              "</span> <strong>" +
              escapeHtml(p.title) +
              '</strong><br><span class="text-muted">' +
              escapeHtml(p.mandal) +
              " · " +
              escapeHtml(p.budget) +
              "</span></div>" +
              '<button type="button" class="btn btn-sm btn-outline-danger py-0.5 px-2 fw-bold admin-delete-project-btn" data-project-id="' +
              p.id +
              '"><i class="bi bi-trash"></i></button>' +
              "</div>"
            );
          })
          .join("");

        projList.querySelectorAll(".admin-delete-project-btn").forEach(function (btn) {
          btn.addEventListener("click", async function () {
            var pid = this.getAttribute("data-project-id");
            if (!adminBearerToken) return;
            try {
              var delRes = await fetch("/api/projects/" + pid, {
                method: "DELETE",
                headers: { Authorization: "Bearer " + adminBearerToken }
              });
              var delJson = await delRes.json();
              if (delRes.ok && delJson.ok) {
                loadAdminStoriesAndProjectsList();
                document.dispatchEvent(new CustomEvent("projects:updated"));
                notifyToast({
                  type: "info",
                  kicker: "CSR Project Bank",
                  title: "Project Removed",
                  message: "Project removed from Available Projects."
                });
              }
            } catch (_e) {}
          });
        });
      } catch (_e) {}
    }
  }

  function updateAdminModalAuthState() {
    var loginPanel = document.getElementById("admin-login-panel");
    var dashPanel = document.getElementById("admin-dashboard-panel");
    var sessionBadge = document.getElementById("admin-active-session-badge");
    var logoutBtn = document.getElementById("admin-logout-btn");
    var headerLabel = document.getElementById("header-admin-btn-label");

    if (adminBearerToken && currentAdminUser) {
      if (loginPanel) loginPanel.classList.add("d-none");
      if (dashPanel) dashPanel.classList.remove("d-none");
      if (sessionBadge) {
        sessionBadge.textContent = "Admin: " + currentAdminUser.email;
        sessionBadge.classList.remove("d-none");
      }
      if (logoutBtn) logoutBtn.classList.remove("d-none");
      if (headerLabel) headerLabel.textContent = "Admin Desk (Active)";
      populateOfficerEditorFields();
      loadAdminProposalsAndInquiries();
      loadAdminStoriesAndProjectsList();
    } else {
      if (loginPanel) loginPanel.classList.remove("d-none");
      if (dashPanel) dashPanel.classList.add("d-none");
      if (sessionBadge) sessionBadge.classList.add("d-none");
      if (logoutBtn) logoutBtn.classList.add("d-none");
      if (headerLabel) headerLabel.textContent = "Admin Login";
    }
  }

  function bindAdminModalEvents() {
    var collectorFileInput = document.getElementById("admin_collector_photo_file");
    if (collectorFileInput) {
      collectorFileInput.addEventListener("change", function () {
        var file = this.files && this.files[0];
        if (!file) return;
        readAndPreparePhotoFile(file, function (dataUrl) {
          pendingCollectorPhotoDataUrl = dataUrl;
          var prev = document.getElementById("admin-collector-preview");
          if (prev) prev.src = dataUrl;
        });
      });
    }

    var jcFileInput = document.getElementById("admin_jc_photo_file");
    if (jcFileInput) {
      jcFileInput.addEventListener("change", function () {
        var file = this.files && this.files[0];
        if (!file) return;
        readAndPreparePhotoFile(file, function (dataUrl) {
          pendingJcPhotoDataUrl = dataUrl;
          var prev = document.getElementById("admin-jc-preview");
          if (prev) prev.src = dataUrl;
        });
      });
    }

    var loginForm = document.getElementById("adminLoginForm");
    if (loginForm) {
      loginForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        var emailInput = document.getElementById("admin_login_email");
        var passInput = document.getElementById("admin_login_password");
        var statusEl = document.getElementById("adminLoginStatus");
        var submitBtn = document.getElementById("adminLoginSubmitBtn");

        var email = emailInput ? emailInput.value.trim() : "";
        var password = passInput ? passInput.value : "";

        if (!email || !password) {
          if (statusEl) {
            statusEl.innerHTML =
              '<div class="eoi-form-status eoi-form-status--error">Please enter both Admin Email ID and Password.</div>';
          }
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        if (statusEl) statusEl.innerHTML = "";

        try {
          var res = await fetch("/api/admin/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email: email, password: password })
          });
          var json = await res.json();
          if (res.ok && json.ok && json.token) {
            adminBearerToken = json.token;
            currentAdminUser = json.admin;
            if (passInput) passInput.value = "";
            updateAdminModalAuthState();
            notifyToast({
              type: "success",
              kicker: "Collectorate Peshi Admin",
              title: "Administrator Authenticated",
              message: "Signed in as " + json.admin.email + ". Officer transfer and portal controls unlocked."
            });
          } else {
            var errMsg = (json && json.error) || "Invalid administrator credentials.";
            if (statusEl) {
              statusEl.innerHTML =
                '<div class="eoi-form-status eoi-form-status--error">' + escapeHtml(errMsg) + "</div>";
            }
            notifyToast({
              type: "error",
              kicker: "Authentication Failed",
              title: "Unable to Sign In",
              message: errMsg
            });
          }
        } catch (_err) {
          if (statusEl) {
            statusEl.innerHTML =
              '<div class="eoi-form-status eoi-form-status--error">Network error while signing in.</div>';
          }
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }

    var logoutBtn = document.getElementById("admin-logout-btn");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", async function () {
        if (adminBearerToken) {
          try {
            await fetch("/api/admin/logout", {
              method: "POST",
              headers: { Authorization: "Bearer " + adminBearerToken }
            });
          } catch (_e) {}
        }
        adminBearerToken = null;
        currentAdminUser = null;
        updateAdminModalAuthState();
        notifyToast({
          type: "info",
          kicker: "Collectorate Peshi Admin",
          title: "Administrator Signed Out",
          message: "Your in-memory administrator session has been closed."
        });
      });
    }

    var officersForm = document.getElementById("adminOfficersForm");
    if (officersForm) {
      officersForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!adminBearerToken) return;
        var saveBtn = document.getElementById("adminSaveOfficersBtn");
        var statusBox = document.getElementById("adminOfficersSaveStatus");
        if (saveBtn) saveBtn.disabled = true;
        if (statusBox) statusBox.innerHTML = "";

        var payload = {
          collector: {
            name: document.getElementById("admin_collector_name").value.trim(),
            shortName: document.getElementById("admin_collector_short_name").value.trim(),
            designation: document.getElementById("admin_collector_designation").value.trim(),
            email: document.getElementById("admin_collector_email").value.trim(),
            secondaryEmail: document.getElementById("admin_collector_secondary_email").value.trim(),
            message: document.getElementById("admin_collector_message").value.trim(),
            photoDataUrl: pendingCollectorPhotoDataUrl || undefined
          },
          joint_collector: {
            name: document.getElementById("admin_jc_name").value.trim(),
            shortName: document.getElementById("admin_jc_short_name").value.trim(),
            designation: document.getElementById("admin_jc_designation").value.trim(),
            email: document.getElementById("admin_jc_email").value.trim(),
            secondaryEmail: document.getElementById("admin_jc_secondary_email").value.trim(),
            message: document.getElementById("admin_jc_message").value.trim(),
            photoDataUrl: pendingJcPhotoDataUrl || undefined
          }
        };

        try {
          var res = await fetch("/api/officers", {
            method: "PUT",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + adminBearerToken
            },
            body: JSON.stringify(payload)
          });
          var json = await res.json();
          if (res.ok && json.ok && json.officers) {
            applyOfficersToDOM(json.officers);
            populateOfficerEditorFields();
            if (statusBox) {
              statusBox.innerHTML =
                '<div class="eoi-form-status eoi-form-status--success">Collector and Joint Collector profiles and photos have been updated live across the entire portal.</div>';
            }
            notifyToast({
              type: "success",
              kicker: "Officer Transfer Desk",
              title: "Collector & Joint Collector Profiles Updated",
              message: "Names, designations, official emails, messages, and portraits are now live across all pages."
            });
          } else {
            var errMsg = (json && json.error) || "Failed to update officer profiles.";
            if (statusBox) {
              statusBox.innerHTML =
                '<div class="eoi-form-status eoi-form-status--error">' + escapeHtml(errMsg) + "</div>";
            }
          }
        } catch (_err) {
          if (statusBox) {
            statusBox.innerHTML =
              '<div class="eoi-form-status eoi-form-status--error">Network error while saving officer profiles.</div>';
          }
        } finally {
          if (saveBtn) saveBtn.disabled = false;
        }
      });
    }

    var refreshPropBtn = document.getElementById("admin-refresh-proposals-btn");
    if (refreshPropBtn) {
      refreshPropBtn.addEventListener("click", loadAdminProposalsAndInquiries);
    }

    var addStoryForm = document.getElementById("adminAddStoryForm");
    if (addStoryForm) {
      addStoryForm.addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!adminBearerToken) return;
        var storyPayload = {
          title: document.getElementById("story_title").value.trim(),
          outlay: document.getElementById("story_outlay").value.trim(),
          mandal: document.getElementById("story_mandal").value.trim(),
          sector: document.getElementById("story_sector").value.trim(),
          partner: document.getElementById("story_partner").value.trim(),
          impactMetric: document.getElementById("story_impact").value.trim(),
          beforeState: document.getElementById("story_before").value.trim(),
          afterState: document.getElementById("story_after").value.trim(),
          quote: document.getElementById("story_quote").value.trim()
        };

        try {
          var res = await fetch("/api/success-stories", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + adminBearerToken
            },
            body: JSON.stringify(storyPayload)
          });
          var json = await res.json();
          if (res.ok && json.ok) {
            addStoryForm.reset();
            renderSuccessStoriesGrid(json.data || []);
            loadAdminStoriesAndProjectsList();
            notifyToast({
              type: "success",
              kicker: "Homepage Success Stories",
              title: "New CSR Case Study Published",
              message: storyPayload.title + " is now showcased on the homepage."
            });
          }
        } catch (_e) {}
      });
    }
  }

  window.openAdminWorkspaceModal = function () {
    ensureAdminWorkspaceModal();
    updateAdminModalAuthState();
    var modalEl = document.getElementById("adminWorkspaceModal");
    if (modalEl && window.bootstrap && window.bootstrap.Modal) {
      var instance =
        typeof window.bootstrap.Modal.getOrCreateInstance === "function"
          ? window.bootstrap.Modal.getOrCreateInstance(modalEl)
          : window.bootstrap.Modal.getInstance(modalEl) || new window.bootstrap.Modal(modalEl);
      instance.show();
    }
  };

  // Re-apply officer data whenever the centralized header finishes loading
  document.addEventListener("header:loaded", function () {
    if (cachedOfficers) {
      applyOfficersToDOM(cachedOfficers);
    } else {
      fetchAndHydrateOfficers();
    }
    updateAdminModalAuthState();
  });

  document.addEventListener("DOMContentLoaded", function () {
    ensureAdminWorkspaceModal();
    fetchAndHydrateOfficers();
    fetchAndRenderSuccessStories();

    // Auto-open Admin Workspace if URL contains ?admin=1
    try {
      var params = new URLSearchParams(window.location.search);
      if (params.get("admin") === "1") {
        setTimeout(function () {
          window.openAdminWorkspaceModal();
        }, 350);
      }
    } catch (_e) {}
  });
})();
