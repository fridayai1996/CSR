/**
 * Sri Sathya Sai District CSR Connect — Google Forms & Departmental Proposal Intake Module
 * Uses client-side Google Workspace OAuth via Firebase Authentication.
 * Access tokens are held strictly in memory and never persisted to localStorage/sessionStorage.
 */

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";

export const SCOPES = [
  "https://www.googleapis.com/auth/drive",
  "https://www.googleapis.com/auth/drive.file",
  "https://www.googleapis.com/auth/drive.readonly",
  "https://www.googleapis.com/auth/forms.body",
  "https://www.googleapis.com/auth/forms.body.readonly",
  "https://www.googleapis.com/auth/forms.responses.readonly"
];

let auth = null;
let cachedAccessToken = null;
let isSigningIn = false;
let currentUser = null;
let linkedFormConfig = {
  formId: "",
  title: "Sri Sathya Sai District — Departmental CSR Project Proposal Form",
  responderUri: "",
  lastSyncedAt: null
};
let autoSyncIntervalId = null;
let pendingConfirmAction = null;

function createGoogleProvider() {
  const provider = new GoogleAuthProvider();
  SCOPES.forEach((scope) => provider.addScope(scope));
  return provider;
}

/**
 * Extract clean Form ID from either a raw ID or a full docs.google.com/forms/d/{id}/... URL
 */
export function extractFormId(input) {
  if (!input) return "";
  const trimmed = String(input).trim();
  const match = trimmed.match(/\/forms\/d\/(?:e\/)?([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return match[1];
  }
  return trimmed;
}

function setStatusBanner(message, type = "info") {
  const statusEl = document.getElementById("gforms-sync-status");
  if (!statusEl) return;
  if (!message) {
    statusEl.innerHTML = "";
    statusEl.className = "d-none";
    return;
  }
  const typeClass =
    type === "success"
      ? "eoi-form-status--success"
      : type === "error"
      ? "eoi-form-status--error"
      : "eoi-form-status--info";
  statusEl.className = `eoi-form-status ${typeClass} small mt-3 mb-0`;
  statusEl.innerHTML = message;
}

async function initFirebaseWorkspaceAuth() {
  try {
    const res = await fetch("/firebase-applet-config.json");
    if (!res.ok) return;
    const firebaseConfig = await res.json();
    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);

    onAuthStateChanged(auth, (user) => {
      currentUser = user;
      if (!user) {
        cachedAccessToken = null;
      }
      updateWorkspaceAuthUI();
    });
  } catch (_err) {
    setStatusBanner("Unable to load Google Workspace authentication configuration.", "error");
  }
}

export async function getAccessToken() {
  if (!auth) {
    await initFirebaseWorkspaceAuth();
  }
  if (cachedAccessToken) return cachedAccessToken;
  if (isSigningIn) return null;

  isSigningIn = true;
  try {
    const provider = createGoogleProvider();
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    cachedAccessToken = credential?.accessToken || null;
    currentUser = result.user || auth.currentUser;
    updateWorkspaceAuthUI();
    return cachedAccessToken;
  } catch (err) {
    const msg = err?.message || "Google Sign-In was cancelled or blocked by popup settings.";
    setStatusBanner(`Google Workspace Sign-In: ${msg}`, "error");
    return null;
  } finally {
    isSigningIn = false;
  }
}

export async function handleGoogleSignIn() {
  setStatusBanner("Connecting to Google Forms & Drive...", "info");
  const token = await getAccessToken();
  if (token) {
    setStatusBanner(
      `Connected to Google Workspace as <strong>${escapeHtml(
        currentUser?.email || currentUser?.displayName || "Authorized Officer"
      )}</strong>. You can now create, link, or sync Departmental Google Forms.`,
      "success"
    );
    await loadUserFormsFromDrive();
    if (linkedFormConfig.formId) {
      await syncGoogleFormResponses(linkedFormConfig.formId, { silent: false });
    }
  }
}

export async function handleGoogleSignOut() {
  cachedAccessToken = null;
  if (auth) {
    await signOut(auth);
  }
  currentUser = null;
  updateWorkspaceAuthUI();
  setStatusBanner("Signed out of Google Workspace. In-memory access token cleared.", "info");
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function updateWorkspaceAuthUI() {
  const signInBtn = document.getElementById("btn-google-workspace-signin");
  const signedInBox = document.getElementById("google-workspace-signedin-box");
  const userEmailLabel = document.getElementById("google-workspace-user-email");
  const workspaceControls = document.getElementById("google-forms-workspace-controls");
  const linkedBadge = document.getElementById("linked-form-status-badge");
  const embedBtn = document.getElementById("btn-open-embedded-google-form");

  const isConnected = Boolean(currentUser && cachedAccessToken);

  if (signInBtn) {
    signInBtn.classList.toggle("d-none", isConnected);
  }
  if (signedInBox) {
    signedInBox.classList.toggle("d-none", !isConnected);
  }
  if (userEmailLabel && currentUser) {
    userEmailLabel.textContent = currentUser.email || currentUser.displayName || "Authenticated";
  }
  if (workspaceControls) {
    workspaceControls.classList.toggle("d-none", !isConnected);
  }

  if (linkedBadge) {
    if (linkedFormConfig.formId) {
      linkedBadge.innerHTML = `<i class="bi bi-check-circle-fill text-success me-1"></i>Linked Form: <strong>${escapeHtml(
        linkedFormConfig.title || linkedFormConfig.formId
      )}</strong>`;
    } else {
      linkedBadge.innerHTML = `<i class="bi bi-file-earmark-text me-1"></i>On-Website Departmental Form Active (Connect Google Form to sync external responses)`;
    }
  }

  if (embedBtn) {
    const hasEmbedUri = Boolean(linkedFormConfig.responderUri || linkedFormConfig.formId);
    embedBtn.classList.toggle("d-none", !hasEmbedUri);
  }
}

/**
 * List existing Google Forms from user's Google Drive
 */
export async function loadUserFormsFromDrive() {
  const selectEl = document.getElementById("drive-forms-select");
  if (!selectEl) return;

  const token = await getAccessToken();
  if (!token) return;

  try {
    const query = encodeURIComponent("mimeType='application/vnd.google-apps.form' and trashed=false");
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files?q=${query}&pageSize=25&fields=files(id,name,webViewLink)`,
      {
        headers: { Authorization: `Bearer ${token}` }
      }
    );

    if (res.status === 401 || res.status === 403) {
      cachedAccessToken = null;
      updateWorkspaceAuthUI();
      setStatusBanner("Session expired or insufficient permission. Please sign in with Google again.", "error");
      return;
    }

    const data = await res.json();
    const files = Array.isArray(data.files) ? data.files : [];

    selectEl.innerHTML = `<option value="">-- Select an existing Google Form from your Drive (${files.length} found) --</option>`;
    files.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = f.id;
      opt.textContent = f.name;
      if (linkedFormConfig.formId === f.id) {
        opt.selected = true;
      }
      selectEl.appendChild(opt);
    });
  } catch (_err) {
    // Non-fatal
  }
}

/**
 * Show explicit confirmation modal before any mutating Google Workspace API call
 */
function requestWorkspaceActionConfirmation({ title, description, confirmLabel, onConfirm }) {
  const modalEl = document.getElementById("workspaceConfirmModal");
  if (!modalEl) return;

  const titleEl = document.getElementById("workspaceConfirmModalTitle");
  const descEl = document.getElementById("workspaceConfirmModalDesc");
  const confirmBtn = document.getElementById("workspaceConfirmModalBtn");

  if (titleEl) titleEl.textContent = title;
  if (descEl) descEl.innerHTML = description;
  if (confirmBtn) confirmBtn.textContent = confirmLabel || "Confirm & Proceed";

  pendingConfirmAction = onConfirm;
  const modal =
    typeof bootstrap.Modal.getOrCreateInstance === "function"
      ? bootstrap.Modal.getOrCreateInstance(modalEl)
      : bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
  modal.show();
}

/**
 * Request user confirmation, then create a complete Departmental CSR Project Intake Google Form
 * in the user's Google account using POST /v1/forms and POST /v1/forms/{id}:batchUpdate
 */
export function promptCreateOfficialCSRGoogleForm() {
  requestWorkspaceActionConfirmation({
    title: "Confirm Google Form Creation in Your Google Account",
    description: `
      <p class="mb-2">You are about to create a new official Google Form in your Google Drive:</p>
      <div class="p-3 bg-light border rounded-3 mb-2 small">
        <div class="fw-bold text-dark">Form Title: Sri Sathya Sai District — Departmental CSR Project Proposal Form</div>
        <div class="text-muted mt-1">Questions to be added via Google Forms API:</div>
        <ol class="mb-0 mt-1 ps-3">
          <li>Submitting Line Department &amp; Officer Designation</li>
          <li>Project Proposal Title</li>
          <li>Mandal / Habitation Location</li>
          <li>Schedule VII Priority Sector (12 statutory categories)</li>
          <li>Indicative Budget Outlay (e.g., ₹75.00 Lakhs / ₹1.50 Crores)</li>
          <li>Target Beneficiaries Count &amp; Profile</li>
          <li>Priority Level (High Priority / Medium Priority)</li>
          <li>Technical Scope &amp; Key Components</li>
          <li>Expected Measurable Development Outcomes</li>
        </ol>
      </div>
      <p class="small text-muted mb-0">Once created, responses submitted to this Google Form will automatically sync into the <strong>Available Projects to Contribute</strong> repository.</p>
    `,
    confirmLabel: "Create Google Form Now",
    onConfirm: executeCreateOfficialCSRGoogleForm
  });
}

async function executeCreateOfficialCSRGoogleForm() {
  const token = await getAccessToken();
  if (!token) return;

  setStatusBanner("Creating official Departmental CSR Proposal Google Form in your Google Workspace...", "info");

  try {
    // Step 1: Create blank form with title (only info.title is allowed on initial create)
    const createRes = await fetch("https://forms.googleapis.com/v1/forms", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        info: {
          title: "Sri Sathya Sai District — Departmental CSR Project Proposal Form",
          documentTitle: "SSS District CSR Departmental Project Intake Form"
        }
      })
    });

    if (!createRes.ok) {
      const errBody = await createRes.json().catch(() => ({}));
      throw new Error(errBody?.error?.message || `Failed to create form (HTTP ${createRes.status})`);
    }

    const createdForm = await createRes.json();
    const safeFormId = encodeURIComponent(String(createdForm.formId || "").trim());

    // Step 2: Populate description and departmental CSR proposal questions via batchUpdate
    const batchRequests = [
      {
        updateFormInfo: {
          info: {
            title: "Sri Sathya Sai District — Departmental CSR Project Proposal Form",
            description:
              "Official Departmental Proposal Intake Form for Sri Sathya Sai CSR Connect (District Administration, Govt. of Andhra Pradesh). Projects submitted here are automatically published to the CSR Project Bank for partner contribution."
          },
          updateMask: "description"
        }
      },
      {
        createItem: {
          item: {
            title: "Submitting Line Department",
            description: "e.g., RWS&S, School Education, DM&HO Health, Social Welfare, Panchayat Raj",
            questionItem: {
              question: {
                required: true,
                textQuestion: { paragraph: false }
              }
            }
          },
          location: { index: 0 }
        }
      },
      {
        createItem: {
          item: {
            title: "Project Title",
            description: "Clear, official title of the CSR development proposal",
            questionItem: {
              question: {
                required: true,
                textQuestion: { paragraph: false }
              }
            }
          },
          location: { index: 1 }
        }
      },
      {
        createItem: {
          item: {
            title: "Mandal Location",
            description: "Target Mandal(s) or Division across Sri Sathya Sai District (e.g., Puttaparthi, Penukonda, Kadiri, Dharmavaram, Hindupur)",
            questionItem: {
              question: {
                required: true,
                textQuestion: { paragraph: false }
              }
            }
          },
          location: { index: 2 }
        }
      },
      {
        createItem: {
          item: {
            title: "Schedule VII Priority Sector",
            questionItem: {
              question: {
                required: true,
                choiceQuestion: {
                  type: "DROP_DOWN",
                  options: [
                    { value: "Healthcare & Sanitation" },
                    { value: "Smart Education & Skills" },
                    { value: "Gender Equality & Women Care" },
                    { value: "Environmental Sustainability" },
                    { value: "Heritage & Culture" },
                    { value: "Armed Forces & Veteran Welfare" },
                    { value: "Rural & Olympic Sports" },
                    { value: "Socio-Economic Welfare Funds" },
                    { value: "Incubators, R&D & SDGs" },
                    { value: "Rural Development Projects" },
                    { value: "Slum Area Development" },
                    { value: "Disaster Management" }
                  ]
                }
              }
            }
          },
          location: { index: 3 }
        }
      },
      {
        createItem: {
          item: {
            title: "Estimated Budget Outlay",
            description: "Indicative cost estimate in Lakhs or Crores (e.g., ₹65.00 Lakhs or ₹1.40 Crores)",
            questionItem: {
              question: {
                required: true,
                textQuestion: { paragraph: false }
              }
            }
          },
          location: { index: 4 }
        }
      },
      {
        createItem: {
          item: {
            title: "Target Beneficiaries",
            description: "Number and category of direct beneficiaries (e.g., 1,800 ZP High School students)",
            questionItem: {
              question: {
                required: true,
                textQuestion: { paragraph: false }
              }
            }
          },
          location: { index: 5 }
        }
      },
      {
        createItem: {
          item: {
            title: "Priority Level",
            questionItem: {
              question: {
                required: true,
                choiceQuestion: {
                  type: "RADIO",
                  options: [{ value: "High Priority" }, { value: "Medium Priority" }]
                }
              }
            }
          },
          location: { index: 6 }
        }
      },
      {
        createItem: {
          item: {
            title: "Technical Scope & Components",
            description: "Itemized civil/equipment components included in the proposal",
            questionItem: {
              question: {
                required: true,
                textQuestion: { paragraph: true }
              }
            }
          },
          location: { index: 7 }
        }
      },
      {
        createItem: {
          item: {
            title: "Expected Development Outcomes",
            description: "Measurable social impact and key performance indicators",
            questionItem: {
              question: {
                required: true,
                textQuestion: { paragraph: true }
              }
            }
          },
          location: { index: 8 }
        }
      }
    ];

    const batchRes = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}:batchUpdate`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        includeFormInResponse: true,
        requests: batchRequests
      })
    });

    if (!batchRes.ok) {
      const errBody = await batchRes.json().catch(() => ({}));
      throw new Error(errBody?.error?.message || `Failed to configure form questions (HTTP ${batchRes.status})`);
    }

    const updatedData = await batchRes.json();
    const finalForm = updatedData.form || createdForm;

    await saveLinkedFormToServer({
      formId: finalForm.formId,
      title: finalForm.info?.title || "Sri Sathya Sai District — Departmental CSR Project Proposal Form",
      responderUri:
        finalForm.responderUri || `https://docs.google.com/forms/d/${encodeURIComponent(finalForm.formId)}/viewform`
    });

    const inputEl = document.getElementById("google-form-id-input");
    if (inputEl) inputEl.value = finalForm.formId;

    await loadUserFormsFromDrive();
    updateWorkspaceAuthUI();

    setStatusBanner(
      `Official Google Form created and linked (ID: <code>${escapeHtml(
        finalForm.formId
      )}</code>). Departments can now fill out the form directly on this website or via Google Forms to publish available projects.`,
      "success"
    );

    openEmbeddedGoogleFormModal();
  } catch (err) {
    setStatusBanner(`Google Forms Error: ${escapeHtml(err.message || "Unable to create Google Form.")}`, "error");
  }
}

async function saveLinkedFormToServer({ formId, title, responderUri }) {
  try {
    const res = await fetch("/api/forms/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formId, title, responderUri })
    });
    const data = await res.json();
    if (data.ok && data.linkedForm) {
      linkedFormConfig = data.linkedForm;
    }
  } catch (_err) {
    linkedFormConfig = { formId, title, responderUri, lastSyncedAt: new Date().toISOString() };
  }
  updateWorkspaceAuthUI();
}

/**
 * Link an existing Google Form selected from Drive or entered by Form ID / URL
 */
export async function linkExistingGoogleForm(rawInput) {
  const formId = extractFormId(rawInput);
  if (!formId) {
    setStatusBanner("Please select a Google Form from your Drive or enter a valid Google Form ID / URL.", "error");
    return;
  }

  const token = await getAccessToken();
  if (!token) return;

  const safeFormId = encodeURIComponent(formId.trim());
  setStatusBanner("Verifying Google Form schema and fetching submitted department projects...", "info");

  try {
    const formRes = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!formRes.ok) {
      const errBody = await formRes.json().catch(() => ({}));
      throw new Error(
        errBody?.error?.message ||
          `Unable to read Google Form (HTTP ${formRes.status}). Make sure you have edit access to this form.`
      );
    }

    const formMeta = await formRes.json();
    await saveLinkedFormToServer({
      formId: formMeta.formId || formId,
      title: formMeta.info?.title || "Departmental CSR Proposal Form",
      responderUri: formMeta.responderUri || `https://docs.google.com/forms/d/${safeFormId}/viewform`
    });

    await syncGoogleFormResponses(formMeta.formId || formId, { silent: false, preloadedFormMeta: formMeta });
  } catch (err) {
    setStatusBanner(`Could not link Google Form: ${escapeHtml(err.message)}`, "error");
  }
}

/**
 * Fetch responses from Google Forms API and upsert into /api/projects/sync-forms
 */
export async function syncGoogleFormResponses(targetFormId, options = { silent: false }) {
  const rawId = targetFormId || linkedFormConfig.formId;
  const formId = extractFormId(rawId);
  if (!formId) {
    if (!options.silent) {
      setStatusBanner("No Google Form is linked yet. Create or select a Google Form first.", "error");
    }
    return;
  }

  const token = cachedAccessToken || (options.silent ? null : await getAccessToken());
  if (!token) return;

  const safeFormId = encodeURIComponent(formId.trim());

  try {
    let formMeta = options.preloadedFormMeta;
    if (!formMeta) {
      const metaRes = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!metaRes.ok) {
        if (metaRes.status === 401 || metaRes.status === 403) {
          cachedAccessToken = null;
          updateWorkspaceAuthUI();
        }
        throw new Error(`Unable to fetch form questions (HTTP ${metaRes.status})`);
      }
      formMeta = await metaRes.json();
    }

    // Map questionId -> normalized field key based on question title
    const questionIdToField = {};
    const items = Array.isArray(formMeta.items) ? formMeta.items : [];
    items.forEach((item, idx) => {
      const qId = item?.questionItem?.question?.questionId;
      if (!qId) return;
      const t = String(item.title || "").toLowerCase();

      if (t.includes("department")) questionIdToField[qId] = "department";
      else if (t.includes("title") || t.includes("project name") || t.includes("proposal"))
        questionIdToField[qId] = "title";
      else if (t.includes("mandal") || t.includes("location") || t.includes("habitation"))
        questionIdToField[qId] = "mandal";
      else if (t.includes("sector") || t.includes("schedule")) questionIdToField[qId] = "sector";
      else if (t.includes("budget") || t.includes("outlay") || t.includes("cost") || t.includes("estimate"))
        questionIdToField[qId] = "budget";
      else if (t.includes("beneficiar")) questionIdToField[qId] = "beneficiaries";
      else if (t.includes("priority")) questionIdToField[qId] = "priority";
      else if (t.includes("scope") || t.includes("component") || t.includes("specification"))
        questionIdToField[qId] = "components";
      else if (t.includes("outcome") || t.includes("impact")) questionIdToField[qId] = "outcomes";
      else {
        // Fallback positional mapping if custom question titles are used
        const fallbackKeys = [
          "department",
          "title",
          "mandal",
          "sector",
          "budget",
          "beneficiaries",
          "priority",
          "components",
          "outcomes"
        ];
        questionIdToField[qId] = fallbackKeys[idx] || `field_${idx}`;
      }
    });

    const respRes = await fetch(`https://forms.googleapis.com/v1/forms/${safeFormId}/responses`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!respRes.ok) {
      throw new Error(`Unable to fetch Google Form responses (HTTP ${respRes.status})`);
    }

    const respData = await respRes.json();
    const rawResponses = Array.isArray(respData.responses) ? respData.responses : [];

    const parsedProjects = rawResponses
      .map((r) => {
        const answersObj = r.answers || {};
        const record = {
          responseId: r.responseId,
          submittedAt: r.lastSubmittedTime || r.createTime || new Date().toISOString()
        };

        Object.keys(answersObj).forEach((qId) => {
          const fieldKey = questionIdToField[qId];
          const textArr = answersObj[qId]?.textAnswers?.answers || [];
          const val = textArr.map((a) => a.value).filter(Boolean).join(", ");
          if (fieldKey && val) {
            record[fieldKey] = val;
          } else if (val && !record.title) {
            record.title = val;
          }
        });

        return record;
      })
      .filter((p) => p.title);

    const syncRes = await fetch("/api/projects/sync-forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        formId: formMeta.formId || formId,
        formTitle: formMeta.info?.title || linkedFormConfig.title,
        responderUri: formMeta.responderUri || linkedFormConfig.responderUri,
        responses: parsedProjects
      })
    });

    const syncResult = await syncRes.json();
    if (syncResult.ok) {
      await refreshAvailableProjectsOnPage(syncResult.data);
      if (!options.silent) {
        setStatusBanner(
          `Synced <strong>${parsedProjects.length}</strong> Google Form response(s) (${syncResult.addedCount || 0} newly added). Available Projects to Contribute updated automatically.`,
          "success"
        );
        if (typeof window.showCivicToast === "function") {
          window.showCivicToast({
            type: "success",
            kicker: "Google Forms Live Sync",
            title: "Departmental Responses Synced",
            message: `Processed ${parsedProjects.length} Google Form response(s). Available Projects to Contribute has been updated.`,
            referenceCode: `${syncResult.addedCount || 0} New Proposal(s) Added`
          });
        }
      } else if (syncResult.addedCount > 0 && typeof window.showCivicToast === "function") {
        window.showCivicToast({
          type: "success",
          kicker: "Google Forms Auto-Sync",
          title: "New Departmental Proposal Added",
          message: `${syncResult.addedCount} new departmental CSR proposal(s) synced from Google Forms into Available Projects to Contribute.`,
          referenceCode: "Live Repository Updated"
        });
      }
    }
  } catch (err) {
    if (!options.silent) {
      setStatusBanner(`Google Forms Sync Error: ${escapeHtml(err.message)}`, "error");
    }
  }
}

/**
 * Open Embedded Google Form Modal so departments can fill out the actual Google Form on the website
 */
export function openEmbeddedGoogleFormModal() {
  const modalEl = document.getElementById("embeddedGoogleFormModal");
  const iframeEl = document.getElementById("embeddedGoogleFormIframe");
  const titleEl = document.getElementById("embeddedGoogleFormModalLabel");

  if (!modalEl || !iframeEl) return;

  let embedUrl = "";
  if (linkedFormConfig.responderUri) {
    embedUrl = linkedFormConfig.responderUri.includes("?")
      ? `${linkedFormConfig.responderUri}&embedded=true`
      : `${linkedFormConfig.responderUri}?embedded=true`;
  } else if (linkedFormConfig.formId) {
    embedUrl = `https://docs.google.com/forms/d/${encodeURIComponent(
      linkedFormConfig.formId.trim()
    )}/viewform?embedded=true`;
  }

  if (!embedUrl) {
    setStatusBanner("Please create or link a Google Form first, or use the Instant Departmental Form.", "info");
    return;
  }

  if (titleEl) {
    titleEl.textContent = linkedFormConfig.title || "Departmental CSR Project Proposal Google Form";
  }
  iframeEl.src = embedUrl;

  const modal =
    typeof bootstrap.Modal.getOrCreateInstance === "function"
      ? bootstrap.Modal.getOrCreateInstance(modalEl)
      : bootstrap.Modal.getInstance(modalEl) || new bootstrap.Modal(modalEl);
  modal.show();
}

let homeAllProjects = [];
let showAllHomeProposals = false;
let homeSearchControlsWired = false;

function syncDynamicDepartmentsDropdown(projects) {
  const deptSelect = document.getElementById("home-projects-dept-filter");
  if (!deptSelect || !Array.isArray(projects)) return;

  const existingValues = Array.from(deptSelect.options).map((o) => o.value.toLowerCase());
  projects.forEach((p) => {
    const dept = (p.department || "").trim();
    if (!dept) return;
    const alreadyCovered = existingValues.some(
      (val) => val !== "all" && (dept.toLowerCase().includes(val) || val.includes(dept.toLowerCase()))
    );
    if (!alreadyCovered) {
      const opt = document.createElement("option");
      opt.value = dept;
      opt.textContent = dept;
      deptSelect.appendChild(opt);
      existingValues.push(dept.toLowerCase());
    }
  });
}

function renderHomeAvailableProjects() {
  const homeShowcase = document.getElementById("home-projects-showcase");
  if (!homeShowcase) return;

  const searchInput = document.getElementById("home-projects-search-input");
  const clearBtn = document.getElementById("home-projects-search-clear");
  const mandalSelect = document.getElementById("home-projects-mandal-filter");
  const deptSelect = document.getElementById("home-projects-dept-filter");
  const fundSelect = document.getElementById("home-projects-fund-filter");
  const statusSelect = document.getElementById("home-projects-status-filter");
  const resultsCountEl = document.getElementById("home-projects-results-count");
  const toggleAllBtn = document.getElementById("home-projects-toggle-all-btn");

  const query = (searchInput?.value || "").trim().toLowerCase();
  const selectedMandal = mandalSelect?.value || "All";
  const selectedDept = deptSelect?.value || "All";
  const selectedFund = fundSelect?.value || "All";
  const selectedStatus = statusSelect?.value || "All";

  if (clearBtn) {
    clearBtn.classList.toggle("d-none", !query);
  }

  const isFiltering =
    Boolean(query) ||
    selectedMandal !== "All" ||
    selectedDept !== "All" ||
    selectedFund !== "All" ||
    selectedStatus !== "All";

  const filtered = homeAllProjects.filter((p) => {
    const title = String(p.title || "").toLowerCase();
    const mandal = String(p.mandal || "").toLowerCase();
    const constituency = String(p.constituency || "").toLowerCase();
    const dept = String(p.department || "").toLowerCase();
    const sponsor = String(p.sponsor || "").toLowerCase();
    const sector = String(p.sector || "").toLowerCase();
    const fundType = String(p.fund_type || "").toLowerCase();
    const status = String(p.status || "").toLowerCase();
    const dprCode = String(p.dpr_code || "").toLowerCase();
    const components = String(p.components || "").toLowerCase();
    const outcomes = String(p.outcomes || "").toLowerCase();
    const remarks = String(p.remarks || "").toLowerCase();

    const matchesQuery =
      !query ||
      title.includes(query) ||
      mandal.includes(query) ||
      constituency.includes(query) ||
      dept.includes(query) ||
      sponsor.includes(query) ||
      sector.includes(query) ||
      fundType.includes(query) ||
      dprCode.includes(query) ||
      components.includes(query) ||
      outcomes.includes(query) ||
      remarks.includes(query);

    let matchesMandal = true;
    if (selectedMandal !== "All") {
      const mNorm = selectedMandal.toLowerCase().replace(/\./g, "").trim();
      const pMandalNorm = mandal.replace(/\./g, "");
      matchesMandal =
        pMandalNorm.includes(mNorm) ||
        pMandalNorm.includes("various mandals") ||
        pMandalNorm.includes("all 32 mandals");
    }

    let matchesDept = true;
    if (selectedDept !== "All") {
      const dNorm = selectedDept.toLowerCase().trim();
      matchesDept = dept.includes(dNorm) || sector.includes(dNorm);
    }

    let matchesFund = true;
    if (selectedFund !== "All") {
      matchesFund = fundType === selectedFund.toLowerCase();
    }

    let matchesStatus = true;
    if (selectedStatus !== "All") {
      matchesStatus = status === selectedStatus.toLowerCase();
    }

    return matchesQuery && matchesMandal && matchesDept && matchesFund && matchesStatus;
  });

  const displayList = isFiltering || showAllHomeProposals ? filtered : filtered.slice(0, 6);

  if (resultsCountEl) {
    if (isFiltering) {
      resultsCountEl.textContent = `Showing ${filtered.length} Matching of ${homeAllProjects.length} Register Entries (92 Total Works)`;
    } else {
      resultsCountEl.textContent = `Showing ${displayList.length} of ${homeAllProjects.length} Register Entries (20 CSR · 58 DMF · 14 P4)`;
    }
  }

  if (toggleAllBtn) {
    if (isFiltering) {
      toggleAllBtn.classList.add("d-none");
    } else {
      toggleAllBtn.classList.remove("d-none");
      toggleAllBtn.textContent = showAllHomeProposals
        ? "Show Featured 6 Works"
        : `Show All ${homeAllProjects.length} Work Entries`;
    }
  }

  if (displayList.length === 0) {
    homeShowcase.innerHTML = `
      <div class="col-12">
        <div class="bg-white p-4 p-lg-5 rounded-3 border text-center">
          <i class="bi bi-search text-primary fs-3 d-block mb-2"></i>
          <h3 class="h5 fw-bold text-dark mb-1">No Matching Sanctioned Works Found</h3>
          <p class="text-muted small mb-3 mx-auto" style="max-width: 520px;">
            No CSR, DMF, or P4 works matched your current keyword, mandal, fund category, or department filter. Reset filters to view all district records or submit a partnership EoI below.
          </p>
          <div class="d-flex justify-content-center gap-2">
            <button type="button" class="btn btn-sm btn-primary px-3.5 py-1.5 fw-bold" id="home-empty-reset-btn">
              Reset Search &amp; Filters
            </button>
            <a href="#partner-form" class="btn btn-sm btn-outline-primary px-3.5 py-1.5 fw-bold">
              Submit Partnership / Co-Funding EoI
            </a>
          </div>
        </div>
      </div>`;
    document.getElementById("home-empty-reset-btn")?.addEventListener("click", resetHomeProjectsSearchFilters);
    return;
  }

  homeShowcase.innerHTML = displayList
    .map((p) => {
      const fundLabel = p.fund_type ? `${p.fund_type} Fund` : p.source === "Google Forms" ? "Dept. Form" : "Dept. Proposal";
      const statusText = p.status || "Sanctioned";
      const statusClass =
        statusText === "Completed"
          ? "bg-success bg-opacity-10 text-success border border-success border-opacity-25"
          : statusText === "In Progress"
          ? "bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25"
          : "bg-warning bg-opacity-10 text-dark border border-warning border-opacity-25";

      const deptLabel = p.department || "District Nodal Dept";
      const sponsorText = p.sponsor && p.sponsor !== "Open for Adoption" ? p.sponsor : "Open for CSR / P4 Adoption";
      const estDisplay =
        typeof p.estimated_cost_lakhs === "number"
          ? `₹${p.estimated_cost_lakhs.toFixed(2)} Lakhs`
          : escapeHtml(p.budget);
      const expBalDisplay =
        typeof p.expenditure_lakhs === "number"
          ? `₹${p.expenditure_lakhs.toFixed(2)} L Exp · ₹${Number(p.balance_lakhs || 0).toFixed(2)} L Bal`
          : escapeHtml(p.beneficiaries || "Community Wide");

      const locLabel = p.constituency && p.constituency !== p.mandal
        ? `${p.mandal} Mandal (${p.constituency} Const.)`
        : `${p.mandal} Mandal`;

      return `
        <div class="col-lg-6">
          <div class="pdf-project-card">
            <div class="d-flex justify-content-between align-items-center gap-2 mb-1.5">
              <span class="dpr-code-tag">${escapeHtml(p.dpr_code || "DPR-SSS")} · ${escapeHtml(fundLabel)}</span>
              <span class="badge ${statusClass}" style="font-size: 0.7rem;">${escapeHtml(statusText)}${p.remarks ? ` · ${escapeHtml(p.remarks)}` : ""}</span>
            </div>
            <h3 class="project-title">${escapeHtml(p.title)}</h3>
            <div class="project-meta d-flex flex-wrap align-items-center gap-1">
              <span class="fw-semibold text-dark">${escapeHtml(sponsorText)}</span>
              <span class="mx-1">·</span>
              <span><i class="bi bi-geo-alt text-primary me-0.5"></i>${escapeHtml(locLabel)}</span>
              <span class="dept-source-badge ms-1"><i class="bi bi-building-check"></i> ${escapeHtml(deptLabel)}</span>
            </div>
            <div class="pdf-metric-grid">
              <div>
                <span class="pdf-metric-lbl">Estimated Cost</span>
                <span class="pdf-metric-val">${estDisplay}</span>
              </div>
              <div>
                <span class="pdf-metric-lbl">Expenditure &amp; Balance</span>
                <span class="pdf-metric-val" style="font-size: 0.92rem;">${expBalDisplay}</span>
              </div>
            </div>
            <div class="pdf-project-specs">
              <p class="mb-2"><strong>Work Scope &amp; Agency:</strong> ${escapeHtml(
                p.components || "Departmental specification."
              )}</p>
              <p class="mb-0"><strong>Financial &amp; Sector Status:</strong> ${escapeHtml(
                p.sector
              )} · ${escapeHtml(p.outcomes || "Monitored by Collectorate CSR Cell.")}</p>
            </div>
            <div class="d-flex gap-2 pt-3 border-top mt-auto">
              <a href="#partner-form" class="btn btn-sm btn-primary px-3 py-1.5 fw-bold text-nowrap adopt-trigger-btn"
                 data-project-title="${escapeHtml((p.dpr_code ? p.dpr_code + ": " : "") + p.title)}"
                 data-project-sector="${escapeHtml(p.sector)}">
                ${statusText === "Completed" ? "Replicate / Scale Similar Work" : "Express Interest / Co-Fund"}
              </a>
              <a href="projects.html" class="btn btn-sm btn-outline-secondary px-3 py-1.5 fw-bold text-nowrap">
                Inspect Work Details
              </a>
            </div>
          </div>
        </div>`;
    })
    .join("");

  homeShowcase.querySelectorAll(".adopt-trigger-btn").forEach((btn) => {
    btn.addEventListener("click", function () {
      const title = this.getAttribute("data-project-title");
      const sector = this.getAttribute("data-project-sector");
      if (typeof window.applyEoIPrefill === "function") {
        window.applyEoIPrefill(title, sector);
      }
    });
  });
}

function resetHomeProjectsSearchFilters() {
  const searchInput = document.getElementById("home-projects-search-input");
  const mandalSelect = document.getElementById("home-projects-mandal-filter");
  const deptSelect = document.getElementById("home-projects-dept-filter");
  const fundSelect = document.getElementById("home-projects-fund-filter");
  const statusSelect = document.getElementById("home-projects-status-filter");

  if (searchInput) searchInput.value = "";
  if (mandalSelect) mandalSelect.value = "All";
  if (deptSelect) deptSelect.value = "All";
  if (fundSelect) fundSelect.value = "All";
  if (statusSelect) statusSelect.value = "All";

  document.querySelectorAll("#home-available-projects-filter-bar .quick-filter-chip").forEach((chip) => {
    chip.classList.toggle("is-active", chip.getAttribute("data-quick-filter") === "all");
  });

  renderHomeAvailableProjects();
}

function wireHomeAvailableProjectsSearchToolbar() {
  if (homeSearchControlsWired) return;
  const toolbar = document.getElementById("home-available-projects-filter-bar");
  if (!toolbar) return;
  homeSearchControlsWired = true;

  const searchInput = document.getElementById("home-projects-search-input");
  const clearBtn = document.getElementById("home-projects-search-clear");
  const mandalSelect = document.getElementById("home-projects-mandal-filter");
  const deptSelect = document.getElementById("home-projects-dept-filter");
  const fundSelect = document.getElementById("home-projects-fund-filter");
  const statusSelect = document.getElementById("home-projects-status-filter");
  const resetBtn = document.getElementById("home-projects-reset-btn");
  const toggleAllBtn = document.getElementById("home-projects-toggle-all-btn");

  searchInput?.addEventListener("input", () => {
    renderHomeAvailableProjects();
  });

  clearBtn?.addEventListener("click", () => {
    if (searchInput) {
      searchInput.value = "";
      searchInput.focus();
    }
    renderHomeAvailableProjects();
  });

  mandalSelect?.addEventListener("change", () => renderHomeAvailableProjects());
  deptSelect?.addEventListener("change", () => renderHomeAvailableProjects());
  fundSelect?.addEventListener("change", () => renderHomeAvailableProjects());
  statusSelect?.addEventListener("change", () => renderHomeAvailableProjects());

  resetBtn?.addEventListener("click", resetHomeProjectsSearchFilters);

  toggleAllBtn?.addEventListener("click", () => {
    showAllHomeProposals = !showAllHomeProposals;
    renderHomeAvailableProjects();
  });

  toolbar.querySelectorAll(".quick-filter-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      toolbar.querySelectorAll(".quick-filter-chip").forEach((c) => c.classList.remove("is-active"));
      chip.classList.add("is-active");

      const isAll = chip.getAttribute("data-quick-filter") === "all";
      const quickFund = chip.getAttribute("data-quick-fund");
      const quickDept = chip.getAttribute("data-quick-dept");
      const quickMandal = chip.getAttribute("data-quick-mandal");

      if (searchInput) searchInput.value = "";
      if (mandalSelect) mandalSelect.value = "All";
      if (deptSelect) deptSelect.value = "All";
      if (fundSelect) fundSelect.value = "All";
      if (statusSelect) statusSelect.value = "All";

      if (!isAll) {
        if (quickFund && fundSelect) {
          fundSelect.value = quickFund;
        } else if (quickDept && deptSelect) {
          deptSelect.value = quickDept;
        } else if (quickMandal && mandalSelect) {
          mandalSelect.value = quickMandal;
        }
      }

      renderHomeAvailableProjects();
    });
  });

  window.applyHomeProjectsMandalSearch = function (mandalName) {
    if (!mandalName) return;
    if (deptSelect) deptSelect.value = "All";
    if (fundSelect) fundSelect.value = "All";
    if (statusSelect) statusSelect.value = "All";
    if (mandalSelect) {
      let matchedOption = null;
      const normTarget = mandalName.toLowerCase().replace(/\./g, "").trim();
      for (const opt of mandalSelect.options) {
        const optValNorm = opt.value.toLowerCase().replace(/\./g, "").trim();
        if (optValNorm !== "all" && (optValNorm === normTarget || normTarget.includes(optValNorm))) {
          matchedOption = opt.value;
          break;
        }
      }
      mandalSelect.value = matchedOption || "All";
      if (!matchedOption && searchInput) {
        searchInput.value = mandalName;
      } else if (searchInput) {
        searchInput.value = "";
      }
    }
    toolbar.querySelectorAll(".quick-filter-chip").forEach((c) => {
      c.classList.toggle("is-active", c.getAttribute("data-quick-mandal") === mandalName);
    });
    renderHomeAvailableProjects();
  };
}

/**
 * Refresh the Available Projects to Contribute grid on both projects.html and index.html
 */
export async function refreshAvailableProjectsOnPage(preloadedProjects) {
  let projects = preloadedProjects;
  if (!Array.isArray(projects)) {
    try {
      const res = await fetch("/api/projects");
      const data = await res.json();
      if (data.ok && Array.isArray(data.data)) {
        projects = data.data;
        if (data.linkedForm) {
          linkedFormConfig = data.linkedForm;
        }
      }
    } catch (_e) {
      projects = [];
    }
  }

  if (!Array.isArray(projects) || projects.length === 0) return;

  if (typeof window.updateProjectBankData === "function") {
    window.updateProjectBankData(projects);
  }

  if (typeof window.refreshDistrictImpactMap === "function") {
    window.refreshDistrictImpactMap(projects);
  }

  const homeShowcase = document.getElementById("home-projects-showcase");
  if (homeShowcase) {
    homeAllProjects = projects;
    const countBtn = document.getElementById("home-view-all-proposals-btn");
    if (countBtn) {
      countBtn.innerHTML = `View Full CSR, DMF &amp; P4 Register (${projects.length} Entries) <i class="bi bi-arrow-right ms-1"></i>`;
    }
    syncDynamicDepartmentsDropdown(projects);
    wireHomeAvailableProjectsSearchToolbar();
    renderHomeAvailableProjects();
  }
}

/**
 * Handle Instant On-Website Departmental CSR Proposal Form Submission
 * Immediately adds the department's project to Available Projects to Contribute
 */
async function handleDepartmentalWebsiteFormSubmit(e) {
  e.preventDefault();
  const form = e.currentTarget;
  const submitBtn = document.getElementById("deptFormSubmitBtn");
  const statusEl = document.getElementById("deptFormModalStatus");

  if (!form.checkValidity()) {
    form.classList.add("was-validated");
    return;
  }

  const payload = {
    department: form.dept_name.value.trim(),
    title: form.project_title.value.trim(),
    mandal: form.mandal_location.value.trim(),
    sector: form.schedule_sector.value,
    budget: form.budget_outlay.value.trim(),
    beneficiaries: form.target_beneficiaries.value.trim(),
    priority: form.priority_level.value,
    components: form.technical_components.value.trim(),
    outcomes: form.expected_outcomes.value.trim()
  };

  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Publishing Project to CSR Bank...';
  }

  try {
    const res = await fetch("/api/projects", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await res.json();

    if (res.ok && result.ok) {
      await refreshAvailableProjectsOnPage();
      form.reset();
      form.classList.remove("was-validated");

      const dprCode = result.project?.dpr_code || "DPR-DEPT";
      const projTitle = result.project?.title || payload.title;
      const deptName = result.project?.department || payload.department;

      if (statusEl) {
        statusEl.innerHTML = `
          <div class="eoi-form-status eoi-form-status--success small mt-2">
            <strong>Department Proposal Published (${escapeHtml(dprCode)})</strong><br>
            "${escapeHtml(projTitle)}" is now live under <strong>Available Projects to Contribute</strong>.
          </div>`;
      }

      setStatusBanner(
        `New departmental proposal <strong>"${escapeHtml(
          projTitle
        )}"</strong> (${escapeHtml(dprCode)}) submitted by <strong>${escapeHtml(
          deptName
        )}</strong> is now live in Available Projects to Contribute.`,
        "success"
      );

      if (typeof window.showCivicToast === "function") {
        window.showCivicToast({
          type: "success",
          kicker: `Form CSR-DEPT-02 · ${deptName}`,
          title: "Departmental CSR Proposal Published",
          message: `"${projTitle}" is now live under Available Projects to Contribute for CSR partner adoption.`,
          referenceCode: `DPR Code: ${dprCode}`
        });
      }

      const modalEl = document.getElementById("deptProposalIntakeModal");
      if (modalEl) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
      }
      if (statusEl) statusEl.innerHTML = "";
    } else {
      const errMsg = result.error || "Please complete all required fields.";
      if (statusEl) {
        statusEl.innerHTML = `<div class="eoi-form-status eoi-form-status--error small mt-2">${escapeHtml(
          errMsg
        )}</div>`;
      }
      if (typeof window.showCivicToast === "function") {
        window.showCivicToast({
          type: "error",
          kicker: "Departmental Form Validation",
          title: "Could Not Publish Proposal",
          message: errMsg
        });
      }
    }
  } catch (_err) {
    if (statusEl) {
      statusEl.innerHTML = `<div class="eoi-form-status eoi-form-status--error small mt-2">Network error while publishing proposal.</div>`;
    }
    if (typeof window.showCivicToast === "function") {
      window.showCivicToast({
        type: "error",
        kicker: "Network Error",
        title: "Submission Failed",
        message: "Unable to publish departmental proposal. Please check your connection and try again."
      });
    }
  } finally {
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = "Publish Proposal to Available Projects";
    }
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  await initFirebaseWorkspaceAuth();
  await refreshAvailableProjectsOnPage();
  updateWorkspaceAuthUI();

  // Wire buttons
  document.getElementById("btn-google-workspace-signin")?.addEventListener("click", handleGoogleSignIn);
  document.getElementById("btn-google-workspace-signout")?.addEventListener("click", handleGoogleSignOut);
  document.getElementById("btn-create-official-google-form")?.addEventListener("click", promptCreateOfficialCSRGoogleForm);

  document.getElementById("btn-link-google-form")?.addEventListener("click", () => {
    const driveSelect = document.getElementById("drive-forms-select");
    const manualInput = document.getElementById("google-form-id-input");
    const target = (manualInput?.value || "").trim() || (driveSelect?.value || "").trim();
    linkExistingGoogleForm(target);
  });

  document.getElementById("drive-forms-select")?.addEventListener("change", (e) => {
    const val = e.target.value;
    const manualInput = document.getElementById("google-form-id-input");
    if (val && manualInput) {
      manualInput.value = val;
    }
  });

  document.getElementById("btn-sync-google-form-now")?.addEventListener("click", () => {
    const manualInput = document.getElementById("google-form-id-input");
    const driveSelect = document.getElementById("drive-forms-select");
    const target =
      (manualInput?.value || "").trim() || (driveSelect?.value || "").trim() || linkedFormConfig.formId;
    syncGoogleFormResponses(target, { silent: false });
  });

  document.getElementById("btn-open-embedded-google-form")?.addEventListener("click", openEmbeddedGoogleFormModal);

  document.getElementById("btn-sync-after-embedded-submit")?.addEventListener("click", async () => {
    await syncGoogleFormResponses(linkedFormConfig.formId, { silent: false });
    const modalEl = document.getElementById("embeddedGoogleFormModal");
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }
  });

  document.getElementById("workspaceConfirmModalBtn")?.addEventListener("click", async () => {
    const modalEl = document.getElementById("workspaceConfirmModal");
    if (modalEl) {
      const modal = bootstrap.Modal.getInstance(modalEl);
      if (modal) modal.hide();
    }
    if (typeof pendingConfirmAction === "function") {
      const fn = pendingConfirmAction;
      pendingConfirmAction = null;
      await fn();
    }
  });

  document.getElementById("deptProjectIntakeForm")?.addEventListener("submit", handleDepartmentalWebsiteFormSubmit);

  // Automatic background sync every 30 seconds when a Google Form is linked and token is active
  if (autoSyncIntervalId) clearInterval(autoSyncIntervalId);
  autoSyncIntervalId = setInterval(() => {
    if (cachedAccessToken && linkedFormConfig.formId) {
      syncGoogleFormResponses(linkedFormConfig.formId, { silent: true });
    }
  }, 30000);
});
