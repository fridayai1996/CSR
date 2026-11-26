const test = require('node:test');
const assert = require('node:assert/strict');
const MapFilters = require('../js/district-map-filters.js');
const PdfStore = require('../js/pdf-annotations-store.js');

test('toggleFundCategory toggles CSR, DMF, and P4 cleanly and preserves canonical order', () => {
  let active = ['CSR', 'DMF', 'P4'];
  active = MapFilters.toggleFundCategory(active, 'DMF');
  assert.deepEqual(active, ['CSR', 'P4']);

  active = MapFilters.toggleFundCategory(active, 'CSR');
  assert.deepEqual(active, ['P4']);

  active = MapFilters.toggleFundCategory(active, 'DMF');
  assert.deepEqual(active, ['DMF', 'P4']);

  active = MapFilters.toggleFundCategory(active, 'CSR');
  assert.deepEqual(active, ['CSR', 'DMF', 'P4']);
});

test('filterProjectsByFunds filters projects accurately and maps departmental proposals under CSR', () => {
  const sample = [
    { dpr_code: 'CSR-01', fund_type: 'CSR', estimated_cost_lakhs: 150 },
    { dpr_code: 'DMF-01', fund_type: 'DMF', estimated_cost_lakhs: 55 },
    { dpr_code: 'P4-01', fund_type: 'P4', estimated_cost_lakhs: 45 },
    { dpr_code: 'DEPT-01', fund_type: '', estimated_cost_lakhs: 20 }
  ];

  assert.equal(MapFilters.filterProjectsByFunds(sample, ['CSR']).length, 2);
  assert.equal(MapFilters.filterProjectsByFunds(sample, ['DMF']).length, 1);
  assert.equal(MapFilters.filterProjectsByFunds(sample, ['P4']).length, 1);
  assert.equal(MapFilters.filterProjectsByFunds(sample, ['DMF', 'P4']).length, 2);
  assert.equal(MapFilters.filterProjectsByFunds(sample, []).length, 0);
});

test('computeFilteredDistrictSummary returns exact official 27.08.2026 subtotals per fund toggle', () => {
  const all = MapFilters.computeFilteredDistrictSummary(null, [], ['CSR', 'DMF', 'P4']);
  assert.equal(all.works, 92);
  assert.equal(all.estimatedLakhs, 3821.27);

  const csrOnly = MapFilters.computeFilteredDistrictSummary(null, [], ['CSR']);
  assert.equal(csrOnly.works, 20);
  assert.equal(csrOnly.estimatedLakhs, 2431.42);

  const dmfAndP4 = MapFilters.computeFilteredDistrictSummary(null, [], ['DMF', 'P4']);
  assert.equal(dmfAndP4.works, 72);
  assert.equal(dmfAndP4.estimatedLakhs, 1389.85);

  const none = MapFilters.computeFilteredDistrictSummary(null, [], []);
  assert.equal(none.works, 0);
  assert.equal(none.estimatedLakhs, 0);
});

test('getMandalVisualStyle differentiates single-fund active vs empty mandals', () => {
  const p4Active = MapFilters.getMandalVisualStyle({ totalWorks: 1, estLakhs: 45, csrCount: 0, dmfCount: 0, p4Count: 1 }, ['P4']);
  assert.equal(p4Active.fillColor, MapFilters.FUND_META.P4.color);
  assert.equal(p4Active.dashArray, null);

  const p4Empty = MapFilters.getMandalVisualStyle({ totalWorks: 0, estLakhs: 0, csrCount: 0, dmfCount: 0, p4Count: 0 }, ['P4']);
  assert.equal(p4Empty.dashArray, '3 4');
  assert.match(p4Empty.badgeClass, /No P4 Itemized Works/);
});

test('PdfAnnotationsStore creates, updates, moves, isolates by docId, and deletes sticky notes', () => {
  let state = [];
  const created1 = PdfStore.createStickyNote(state, {
    docId: 'csr-proposal',
    author: 'Collector Peshi',
    pageRef: 'Page 2',
    text: 'Check Schedule VII clause wording.',
    color: 'gold',
    xPct: 30,
    yPct: 40
  });
  state = created1.notes;
  assert.equal(state.length, 1);
  assert.equal(created1.note.color, 'gold');
  assert.equal(created1.note.xPct, 30);

  const created2 = PdfStore.createStickyNote(state, {
    docId: 'funds-statement',
    author: 'Joint Collector Desk',
    pageRef: 'Page 1 · Abstract',
    text: 'Verify DMF 46 balance works total.',
    color: 'lime',
    xPct: 120, // should clamp
    yPct: -10  // should clamp
  });
  state = created2.notes;
  assert.equal(created2.note.xPct, 82);
  assert.equal(created2.note.yPct, 4);

  assert.equal(PdfStore.getNotesForDoc(state, 'csr-proposal').length, 1);
  assert.equal(PdfStore.getNotesForDoc(state, 'funds-statement').length, 1);

  state = PdfStore.updateStickyNote(state, created1.note.id, {
    text: 'Confirmed Schedule VII clause.',
    minimized: true,
    xPct: 55.5
  });
  const updated = PdfStore.getNotesForDoc(state, 'csr-proposal')[0];
  assert.equal(updated.text, 'Confirmed Schedule VII clause.');
  assert.equal(updated.minimized, true);
  assert.equal(updated.xPct, 55.5);

  const summary = PdfStore.formatReviewSummary('CSR Portal Proposal', PdfStore.getNotesForDoc(state, 'csr-proposal'));
  assert.match(summary, /Confirmed Schedule VII clause/);
  assert.match(summary, /Collector Peshi/);

  state = PdfStore.deleteStickyNote(state, created1.note.id);
  assert.equal(PdfStore.getNotesForDoc(state, 'csr-proposal').length, 0);
  assert.equal(PdfStore.getNotesForDoc(state, 'funds-statement').length, 1);

  state = PdfStore.clearDocNotes(state, 'funds-statement');
  assert.equal(state.length, 0);
});

test('PdfAnnotationsStore rejects empty sticky note text', () => {
  assert.throws(() => {
    PdfStore.createStickyNote([], { docId: 'csr-proposal', text: '   ' });
  }, /required/i);
});
