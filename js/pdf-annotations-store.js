/**
 * Pure Logic Store for Temporary Sticky-Note Annotations in Collectorate PDF Viewers
 * Shared between browser (window.PdfAnnotationsStore) and Node unit tests (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PdfAnnotationsStore = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const NOTE_COLORS = {
    gold: { id: 'gold', label: 'Collectorate Gold', bg: '#fef3c7', border: '#d97706', ink: '#451a03' },
    lime: { id: 'lime', label: 'Moss Lime', bg: '#e9f9c2', border: '#4f8a12', ink: '#10291a' },
    sky: { id: 'sky', label: 'Audit Sky', bg: '#e0f2fe', border: '#0284c7', ink: '#0c4a6e' },
    rose: { id: 'rose', label: 'Flagged Review', bg: '#ffe4e6', border: '#e11d48', ink: '#4c0519' }
  };

  function clampPct(val, min, max) {
    const n = Number(val);
    if (!Number.isFinite(n)) return min;
    return Math.min(max, Math.max(min, +n.toFixed(2)));
  }

  function createStickyNote(existingNotes, payload) {
    const list = Array.isArray(existingNotes) ? existingNotes.slice() : [];
    const text = String((payload && payload.text) || '').trim();
    if (!text) {
      throw new Error('Sticky note text is required');
    }

    const docId = String((payload && payload.docId) || 'default').trim();
    const author = String((payload && payload.author) || 'Collectorate Review Desk').trim() || 'Collectorate Review Desk';
    const pageRef = String((payload && payload.pageRef) || '').trim().slice(0, 40);
    const colorKey = payload && NOTE_COLORS[payload.color] ? payload.color : 'gold';

    // Default staggered pin coordinates if not explicitly pinned on canvas
    const docCount = list.filter((n) => n.docId === docId).length;
    const defaultX = 12 + ((docCount * 17) % 56);
    const defaultY = 14 + ((docCount * 15) % 58);

    const xPct = payload && typeof payload.xPct === 'number' ? clampPct(payload.xPct, 4, 82) : defaultX;
    const yPct = payload && typeof payload.yPct === 'number' ? clampPct(payload.yPct, 4, 78) : defaultY;

    const note = {
      id: (payload && payload.id) || `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      docId,
      author: author.slice(0, 60),
      pageRef,
      text: text.slice(0, 600),
      color: colorKey,
      xPct,
      yPct,
      minimized: Boolean(payload && payload.minimized),
      pinned: payload && typeof payload.pinned === 'boolean' ? payload.pinned : true,
      createdAt: (payload && payload.createdAt) || new Date().toISOString()
    };

    list.push(note);
    return { notes: list, note };
  }

  function updateStickyNote(existingNotes, noteId, patch) {
    if (!Array.isArray(existingNotes)) return [];
    return existingNotes.map((item) => {
      if (item.id !== noteId) return item;
      const next = { ...item };
      if (patch && typeof patch.text === 'string') {
        const trimmed = patch.text.trim();
        if (trimmed) next.text = trimmed.slice(0, 600);
      }
      if (patch && typeof patch.author === 'string') {
        next.author = (patch.author.trim() || item.author).slice(0, 60);
      }
      if (patch && typeof patch.pageRef === 'string') {
        next.pageRef = patch.pageRef.trim().slice(0, 40);
      }
      if (patch && patch.color && NOTE_COLORS[patch.color]) {
        next.color = patch.color;
      }
      if (patch && typeof patch.xPct === 'number') {
        next.xPct = clampPct(patch.xPct, 2, 86);
      }
      if (patch && typeof patch.yPct === 'number') {
        next.yPct = clampPct(patch.yPct, 2, 84);
      }
      if (patch && typeof patch.minimized === 'boolean') {
        next.minimized = patch.minimized;
      }
      if (patch && typeof patch.pinned === 'boolean') {
        next.pinned = patch.pinned;
      }
      return next;
    });
  }

  function deleteStickyNote(existingNotes, noteId) {
    if (!Array.isArray(existingNotes)) return [];
    return existingNotes.filter((item) => item.id !== noteId);
  }

  function clearDocNotes(existingNotes, docId) {
    if (!Array.isArray(existingNotes)) return [];
    return existingNotes.filter((item) => item.docId !== docId);
  }

  function getNotesForDoc(existingNotes, docId) {
    if (!Array.isArray(existingNotes)) return [];
    return existingNotes.filter((item) => item.docId === docId);
  }

  function formatReviewSummary(docTitle, notes) {
    const list = Array.isArray(notes) ? notes : [];
    const header = `Sri Sathya Sai District Collectorate — Temporary Internal Review Notes\nDocument: ${docTitle}\nNotes Count: ${list.length}\n`;
    if (list.length === 0) {
      return `${header}\n(No temporary review notes recorded in this session.)`;
    }
    const lines = list.map((n, idx) => {
      const loc = n.pageRef ? ` [${n.pageRef}]` : '';
      const colorTag = NOTE_COLORS[n.color] ? NOTE_COLORS[n.color].label : 'Note';
      return `${idx + 1}. (${colorTag} · ${n.author}${loc}): ${n.text}`;
    });
    return `${header}\n${lines.join('\n')}`;
  }

  return {
    NOTE_COLORS,
    clampPct,
    createStickyNote,
    updateStickyNote,
    deleteStickyNote,
    clearDocNotes,
    getNotesForDoc,
    formatReviewSummary
  };
});
