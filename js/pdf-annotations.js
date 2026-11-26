/**
 * Temporary Sticky-Note Annotations Controller for District Collectorate PDF Modals
 * Powers internal review annotations on:
 *   - #csrProposalPdfModal (docId: "csr-proposal")
 *   - #fundsReportPdfModal (docId: "funds-statement")
 * Notes are stored in sessionStorage only (temporary internal review session).
 */
(function () {
  'use strict';

  const Store = window.PdfAnnotationsStore;
  if (!Store) return;

  const SESSION_KEY = 'sss_collectorate_pdf_sticky_notes_v1';

  const DOC_CONFIGS = [
    {
      modalId: 'csrProposalPdfModal',
      docId: 'csr-proposal',
      title: 'CSR Portal Proposal Concept Note'
    },
    {
      modalId: 'fundsReportPdfModal',
      docId: 'funds-statement',
      title: 'Official CSR, DMF & P4 Funds Statement (27.08.2026)'
    }
  ];

  function loadAllNotes() {
    try {
      const raw = window.sessionStorage.getItem(SESSION_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (_e) {
      return [];
    }
  }

  function saveAllNotes(notes) {
    try {
      window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(notes));
    } catch (_e) {}
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatTime(isoStr) {
    try {
      const d = new Date(isoStr);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch (_e) {
      return '';
    }
  }

  function initModalAnnotations(cfg) {
    const modalEl = document.getElementById(cfg.modalId);
    if (!modalEl) return;

    const shellEl = modalEl.querySelector('.pdf-review-shell');
    const stageEl = modalEl.querySelector('.pdf-viewer-stage');
    const canvasEl = modalEl.querySelector('.pdf-sticky-canvas');
    const pinBannerEl = modalEl.querySelector('.pdf-pin-mode-banner');
    const sidebarEl = modalEl.querySelector('.pdf-notes-sidebar');
    const toggleSidebarBtn = modalEl.querySelector('[data-pdf-notes-toggle]');
    const countBadges = modalEl.querySelectorAll('[data-pdf-notes-count]');
    const pinModeBtn = modalEl.querySelector('[data-pdf-pin-mode-btn]');
    const togglePinsVisBtn = modalEl.querySelector('[data-pdf-toggle-pins-vis]');
    const clearAllBtn = modalEl.querySelector('[data-pdf-clear-notes]');
    const copySummaryBtn = modalEl.querySelector('[data-pdf-copy-summary]');
    const formEl = modalEl.querySelector('.pdf-note-composer-form');
    const authorSelect = modalEl.querySelector('[data-pdf-note-author]');
    const pageRefInput = modalEl.querySelector('[data-pdf-note-page]');
    const textArea = modalEl.querySelector('[data-pdf-note-text]');
    const colorBtns = Array.from(modalEl.querySelectorAll('[data-pdf-note-color]'));
    const errorEl = modalEl.querySelector('[data-pdf-note-error]');
    const listEl = modalEl.querySelector('[data-pdf-notes-list]');

    if (!shellEl || !stageEl || !canvasEl || !listEl) return;

    let selectedColor = 'gold';
    let isPinMode = false;
    let pinsVisible = true;
    let activeHighlightId = null;
    let editingNoteId = null;

    function setError(msg) {
      if (!errorEl) return;
      if (msg) {
        errorEl.textContent = msg;
        errorEl.classList.remove('d-none');
      } else {
        errorEl.textContent = '';
        errorEl.classList.add('d-none');
      }
    }

    function setPinMode(enabled) {
      isPinMode = Boolean(enabled);
      canvasEl.classList.toggle('is-pin-mode', isPinMode);
      if (pinBannerEl) {
        pinBannerEl.classList.toggle('d-none', !isPinMode);
      }
      if (pinModeBtn) {
        pinModeBtn.classList.toggle('is-active', isPinMode);
        pinModeBtn.setAttribute('aria-pressed', isPinMode ? 'true' : 'false');
        pinModeBtn.innerHTML = isPinMode
          ? '<i class="bi bi-x-circle me-1"></i>Cancel Pinning'
          : '<i class="bi bi-pin-angle me-1"></i>Pin Note on PDF';
      }
    }

    function selectColor(colorKey) {
      if (!Store.NOTE_COLORS[colorKey]) return;
      selectedColor = colorKey;
      colorBtns.forEach((btn) => {
        const isOn = btn.getAttribute('data-pdf-note-color') === colorKey;
        btn.classList.toggle('is-selected', isOn);
        btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      });
    }

    colorBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectColor(btn.getAttribute('data-pdf-note-color'));
      });
    });

    if (toggleSidebarBtn && sidebarEl) {
      toggleSidebarBtn.addEventListener('click', () => {
        const collapsed = shellEl.classList.toggle('is-sidebar-collapsed');
        toggleSidebarBtn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      });
    }

    if (pinModeBtn) {
      pinModeBtn.addEventListener('click', () => {
        if (!pinsVisible) {
          pinsVisible = true;
          updatePinsVisibilityUI();
        }
        setPinMode(!isPinMode);
      });
    }

    function updatePinsVisibilityUI() {
      canvasEl.classList.toggle('pins-hidden', !pinsVisible);
      if (togglePinsVisBtn) {
        togglePinsVisBtn.setAttribute('aria-pressed', pinsVisible ? 'true' : 'false');
        togglePinsVisBtn.innerHTML = pinsVisible
          ? '<i class="bi bi-eye me-1"></i>Hide Pins'
          : '<i class="bi bi-eye-slash me-1"></i>Show Pins';
      }
    }

    if (togglePinsVisBtn) {
      togglePinsVisBtn.addEventListener('click', () => {
        pinsVisible = !pinsVisible;
        if (!pinsVisible && isPinMode) setPinMode(false);
        updatePinsVisibilityUI();
      });
    }

    // Cancel pin mode on Escape
    modalEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && isPinMode) {
        e.stopPropagation();
        setPinMode(false);
      }
    });

    // Click on PDF stage canvas while in Pin Mode to place a sticky note at exact (xPct, yPct)
    canvasEl.addEventListener('click', (e) => {
      if (!isPinMode) return;
      if (e.target.closest('.pdf-sticky-pin')) return;

      const rect = canvasEl.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const xPct = ((e.clientX - rect.left) / rect.width) * 100;
      const yPct = ((e.clientY - rect.top) / rect.height) * 100;

      const draftText = textArea ? textArea.value.trim() : '';
      const author = authorSelect ? authorSelect.value : 'Collector Peshi';
      const pageRef = pageRefInput ? pageRefInput.value.trim() : '';

      const allNotes = loadAllNotes();
      const { notes, note } = Store.createStickyNote(allNotes, {
        docId: cfg.docId,
        author,
        pageRef,
        text: draftText || 'Internal review note — click edit to update remarks.',
        color: selectedColor,
        xPct,
        yPct,
        pinned: true,
        minimized: false
      });

      saveAllNotes(notes);
      if (draftText && textArea) textArea.value = '';
      if (pageRefInput && draftText) pageRefInput.value = '';
      setError('');
      setPinMode(false);
      activeHighlightId = note.id;
      if (!draftText) {
        editingNoteId = note.id;
      }
      render();
    });

    // Quick Add Form submission
    if (formEl) {
      formEl.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = textArea ? textArea.value.trim() : '';
        if (!text) {
          setError('Please enter a review remark before adding a sticky note.');
          if (textArea) textArea.focus();
          return;
        }
        const author = authorSelect ? authorSelect.value : 'Collector Peshi';
        const pageRef = pageRefInput ? pageRefInput.value.trim() : '';

        const allNotes = loadAllNotes();
        const { notes, note } = Store.createStickyNote(allNotes, {
          docId: cfg.docId,
          author,
          pageRef,
          text,
          color: selectedColor,
          pinned: true,
          minimized: false
        });
        saveAllNotes(notes);

        if (textArea) textArea.value = '';
        if (pageRefInput) pageRefInput.value = '';
        setError('');
        activeHighlightId = note.id;
        editingNoteId = null;
        if (!pinsVisible) {
          pinsVisible = true;
          updatePinsVisibilityUI();
        }
        render();
      });
    }

    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        const remaining = Store.clearDocNotes(loadAllNotes(), cfg.docId);
        saveAllNotes(remaining);
        activeHighlightId = null;
        editingNoteId = null;
        render();
      });
    }

    if (copySummaryBtn) {
      copySummaryBtn.addEventListener('click', async () => {
        const docNotes = Store.getNotesForDoc(loadAllNotes(), cfg.docId);
        const summaryText = Store.formatReviewSummary(cfg.title, docNotes);
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(summaryText);
          }
          const orig = copySummaryBtn.innerHTML;
          copySummaryBtn.innerHTML = '<i class="bi bi-check2 me-1"></i>Copied';
          setTimeout(() => {
            copySummaryBtn.innerHTML = orig;
          }, 1600);
        } catch (_err) {
          if (typeof window.showCivicToast === 'function') {
            window.showCivicToast({
              type: 'info',
              kicker: 'Internal Review Summary',
              title: `${docNotes.length} Temporary Note(s) Ready`,
              message: 'Notes remain available for this browser session.'
            });
          }
        }
      });
    }

    function attachDragBehavior(pinEl, noteId) {
      const handle = pinEl.querySelector('.pdf-sticky-pin-head');
      if (!handle) return;

      handle.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button')) return;
        e.preventDefault();
        const rect = canvasEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const pinRect = pinEl.getBoundingClientRect();
        const offsetX = e.clientX - pinRect.left;
        const offsetY = e.clientY - pinRect.top;

        pinEl.classList.add('is-dragging');
        handle.setPointerCapture(e.pointerId);

        let lastXPct = parseFloat(pinEl.style.left) || 10;
        let lastYPct = parseFloat(pinEl.style.top) || 10;

        const onMove = (ev) => {
          const xPx = ev.clientX - rect.left - offsetX;
          const yPx = ev.clientY - rect.top - offsetY;
          lastXPct = Store.clampPct((xPx / rect.width) * 100, 2, 84);
          lastYPct = Store.clampPct((yPx / rect.height) * 100, 2, 82);
          pinEl.style.left = `${lastXPct}%`;
          pinEl.style.top = `${lastYPct}%`;
        };

        const onUp = () => {
          pinEl.classList.remove('is-dragging');
          handle.removeEventListener('pointermove', onMove);
          handle.removeEventListener('pointerup', onUp);
          handle.removeEventListener('pointercancel', onUp);
          const updated = Store.updateStickyNote(loadAllNotes(), noteId, {
            xPct: lastXPct,
            yPct: lastYPct
          });
          saveAllNotes(updated);
        };

        handle.addEventListener('pointermove', onMove);
        handle.addEventListener('pointerup', onUp);
        handle.addEventListener('pointercancel', onUp);
      });
    }

    function render() {
      const allNotes = loadAllNotes();
      const docNotes = Store.getNotesForDoc(allNotes, cfg.docId);

      countBadges.forEach((badge) => {
        badge.textContent = String(docNotes.length);
      });

      if (clearAllBtn) {
        clearAllBtn.disabled = docNotes.length === 0;
      }
      if (copySummaryBtn) {
        copySummaryBtn.disabled = docNotes.length === 0;
      }

      // 1. Render pinned sticky notes floating over the PDF stage
      canvasEl.innerHTML = '';
      docNotes.forEach((note, idx) => {
        if (!note.pinned) return;
        const tone = Store.NOTE_COLORS[note.color] || Store.NOTE_COLORS.gold;
        const isHighlighted = note.id === activeHighlightId;
        const isEditing = note.id === editingNoteId;

        const pinEl = document.createElement('div');
        pinEl.className = `pdf-sticky-pin ${note.minimized ? 'is-minimized' : ''} ${isHighlighted ? 'is-highlighted' : ''}`;
        pinEl.setAttribute('data-note-id', note.id);
        pinEl.style.left = `${note.xPct}%`;
        pinEl.style.top = `${note.yPct}%`;
        pinEl.style.setProperty('--note-bg', tone.bg);
        pinEl.style.setProperty('--note-border', tone.border);
        pinEl.style.setProperty('--note-ink', tone.ink);

        if (note.minimized) {
          pinEl.innerHTML = `
            <button type="button" class="pdf-sticky-dot-btn" data-action="expand" aria-label="Expand sticky note #${idx + 1}: ${escapeHtml(note.author)}" title="Click to expand Note #${idx + 1}">
              <span>#${idx + 1}</span>
            </button>
          `;
        } else {
          pinEl.innerHTML = `
            <div class="pdf-sticky-pin-head" title="Drag to reposition sticky note">
              <span class="pdf-sticky-pin-num">#${idx + 1} · ${escapeHtml(note.author)}</span>
              <div class="pdf-sticky-pin-actions">
                <button type="button" data-action="minimize" aria-label="Minimize note #${idx + 1}" title="Minimize to pin"><i class="bi bi-dash"></i></button>
                <button type="button" data-action="delete" aria-label="Delete note #${idx + 1}" title="Delete note"><i class="bi bi-x"></i></button>
              </div>
            </div>
            ${note.pageRef ? `<div class="pdf-sticky-pin-ref">${escapeHtml(note.pageRef)}</div>` : ''}
            ${
              isEditing
                ? `<div class="pdf-sticky-pin-edit">
                     <textarea class="form-control form-control-sm pdf-inline-edit-input" rows="2" aria-label="Edit sticky note #${idx + 1}">${escapeHtml(note.text)}</textarea>
                     <div class="d-flex justify-content-end gap-1 mt-1">
                       <button type="button" class="btn btn-xs btn-dark py-0 px-2" data-action="save-edit">Save</button>
                       <button type="button" class="btn btn-xs btn-outline-secondary py-0 px-2" data-action="cancel-edit">Cancel</button>
                     </div>
                   </div>`
                : `<div class="pdf-sticky-pin-body">${escapeHtml(note.text)}</div>
                   <div class="pdf-sticky-pin-foot">
                     <span>${formatTime(note.createdAt)}</span>
                     <button type="button" class="pdf-sticky-link-btn" data-action="start-edit">Edit</button>
                   </div>`
            }
          `;
        }

        pinEl.addEventListener('click', (e) => {
          const actionBtn = e.target.closest('[data-action]');
          if (!actionBtn) {
            activeHighlightId = note.id;
            return;
          }
          const action = actionBtn.getAttribute('data-action');
          if (action === 'expand') {
            saveAllNotes(Store.updateStickyNote(loadAllNotes(), note.id, { minimized: false }));
            activeHighlightId = note.id;
            render();
          } else if (action === 'minimize') {
            saveAllNotes(Store.updateStickyNote(loadAllNotes(), note.id, { minimized: true }));
            editingNoteId = null;
            render();
          } else if (action === 'delete') {
            saveAllNotes(Store.deleteStickyNote(loadAllNotes(), note.id));
            if (activeHighlightId === note.id) activeHighlightId = null;
            if (editingNoteId === note.id) editingNoteId = null;
            render();
          } else if (action === 'start-edit') {
            editingNoteId = note.id;
            activeHighlightId = note.id;
            render();
            const ta = canvasEl.querySelector(`[data-note-id="${note.id}"] .pdf-inline-edit-input`);
            if (ta) ta.focus();
          } else if (action === 'cancel-edit') {
            editingNoteId = null;
            render();
          } else if (action === 'save-edit') {
            const ta = pinEl.querySelector('.pdf-inline-edit-input');
            const val = ta ? ta.value.trim() : '';
            if (val) {
              saveAllNotes(Store.updateStickyNote(loadAllNotes(), note.id, { text: val }));
            }
            editingNoteId = null;
            render();
          }
        });

        attachDragBehavior(pinEl, note.id);
        canvasEl.appendChild(pinEl);
      });

      // 2. Render sidebar notes list
      if (docNotes.length === 0) {
        listEl.innerHTML = `
          <div class="pdf-notes-empty">
            <i class="bi bi-sticky mb-1 d-block" style="font-size: 1.25rem; opacity: 0.65;"></i>
            <strong>No temporary review notes yet</strong>
            <p class="mb-0 mt-1">Add a remark above or click <strong>Pin Note on PDF</strong> to drop a movable sticky note over any section for Collectorate internal review.</p>
          </div>
        `;
        return;
      }

      listEl.innerHTML = docNotes
        .map((note, idx) => {
          const tone = Store.NOTE_COLORS[note.color] || Store.NOTE_COLORS.gold;
          const isHighlighted = note.id === activeHighlightId;
          return `
            <article
              class="pdf-note-list-card ${isHighlighted ? 'is-highlighted' : ''}"
              data-list-note-id="${escapeHtml(note.id)}"
              style="--note-bg:${tone.bg}; --note-border:${tone.border}; --note-ink:${tone.ink};">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                <div class="d-flex align-items-center flex-wrap gap-1">
                  <span class="pdf-note-index-badge">#${idx + 1}</span>
                  <strong class="pdf-note-author">${escapeHtml(note.author)}</strong>
                  ${note.pageRef ? `<span class="pdf-note-page-chip">${escapeHtml(note.pageRef)}</span>` : ''}
                </div>
                <span class="pdf-note-time">${formatTime(note.createdAt)}</span>
              </div>
              <p class="pdf-note-card-text mb-2">${escapeHtml(note.text)}</p>
              <div class="d-flex align-items-center justify-content-between gap-2 pt-1 border-top" style="border-color: rgba(16, 41, 26, 0.1) !important;">
                <div class="d-flex align-items-center gap-2">
                  <button type="button" class="pdf-note-card-action" data-card-action="focus">
                    <i class="bi bi-crosshair"></i> Locate Pin
                  </button>
                  <button type="button" class="pdf-note-card-action" data-card-action="toggle-pin">
                    <i class="bi ${note.pinned ? 'bi-pin-fill' : 'bi-pin'}"></i> ${note.pinned ? 'Pinned' : 'Pin'}
                  </button>
                </div>
                <button type="button" class="pdf-note-card-action text-danger" data-card-action="delete" aria-label="Delete sticky note #${idx + 1}">
                  <i class="bi bi-trash3"></i> Delete
                </button>
              </div>
            </article>
          `;
        })
        .join('');

      listEl.querySelectorAll('.pdf-note-list-card').forEach((card) => {
        const noteId = card.getAttribute('data-list-note-id');
        card.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-card-action]');
          if (!btn) return;
          const act = btn.getAttribute('data-card-action');
          if (act === 'delete') {
            saveAllNotes(Store.deleteStickyNote(loadAllNotes(), noteId));
            if (activeHighlightId === noteId) activeHighlightId = null;
            render();
          } else if (act === 'toggle-pin') {
            const current = loadAllNotes().find((n) => n.id === noteId);
            if (current) {
              saveAllNotes(Store.updateStickyNote(loadAllNotes(), noteId, { pinned: !current.pinned, minimized: false }));
              if (!current.pinned && !pinsVisible) {
                pinsVisible = true;
                updatePinsVisibilityUI();
              }
              render();
            }
          } else if (act === 'focus') {
            if (!pinsVisible) {
              pinsVisible = true;
              updatePinsVisibilityUI();
            }
            saveAllNotes(Store.updateStickyNote(loadAllNotes(), noteId, { pinned: true, minimized: false }));
            activeHighlightId = noteId;
            render();
          }
        });
      });
    }

    // Re-render whenever modal opens so cross-modal session state stays fresh
    modalEl.addEventListener('show.bs.modal', () => {
      setPinMode(false);
      render();
    });

    selectColor('gold');
    updatePinsVisibilityUI();
    render();
  }

  document.addEventListener('DOMContentLoaded', () => {
    DOC_CONFIGS.forEach(initModalAnnotations);
  });
})();
