/**
 * Pure Logic Module for Sri Sathya Sai District CSR Impact Map Fund Filtering & Telemetry
 * Shared between browser (window.DistrictMapFilters) and Node unit tests (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DistrictMapFilters = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const ALL_FUNDS = ['CSR', 'DMF', 'P4'];

  const FUND_META = {
    CSR: {
      code: 'CSR',
      label: 'CSR Funds',
      color: '#10291a',
      stroke: '#08190f',
      accent: '#c6f35c'
    },
    DMF: {
      code: 'DMF',
      label: 'DMF Funds',
      color: '#4f8a12',
      stroke: '#36610a',
      accent: '#e9f9c2'
    },
    P4: {
      code: 'P4',
      label: 'P4 Funds',
      color: '#b45309',
      stroke: '#78350f',
      accent: '#fef3c7'
    }
  };

  function normalizeFundCategory(project) {
    const raw = String((project && project.fund_type) || '').trim().toUpperCase();
    if (raw === 'CSR' || raw === 'DMF' || raw === 'P4') return raw;
    // Newly submitted departmental CSR proposals map under CSR category
    return 'CSR';
  }

  function toggleFundCategory(activeFunds, category) {
    const code = String(category || '').trim().toUpperCase();
    if (!ALL_FUNDS.includes(code)) return Array.isArray(activeFunds) ? activeFunds.slice() : ALL_FUNDS.slice();
    const set = new Set(Array.isArray(activeFunds) ? activeFunds : ALL_FUNDS);
    if (set.has(code)) {
      set.delete(code);
    } else {
      set.add(code);
    }
    return ALL_FUNDS.filter((f) => set.has(f));
  }

  function filterProjectsByFunds(projects, activeFunds) {
    if (!Array.isArray(projects) || projects.length === 0) return [];
    const set = new Set(Array.isArray(activeFunds) ? activeFunds : ALL_FUNDS);
    if (set.size === 0) return [];
    return projects.filter((proj) => set.has(normalizeFundCategory(proj)));
  }

  function parseBudgetToLakhs(project) {
    if (!project) return 0;
    if (typeof project.estimated_cost_lakhs === 'number' && !Number.isNaN(project.estimated_cost_lakhs)) {
      return +project.estimated_cost_lakhs.toFixed(2);
    }
    const budgetStr = project.budget;
    if (!budgetStr || typeof budgetStr !== 'string') return 0;
    const numeric = parseFloat(budgetStr.replace(/[^0-9.]/g, '')) || 0;
    const lower = budgetStr.toLowerCase();
    if (lower.includes('crore')) {
      return +(numeric * 100).toFixed(2);
    }
    return +numeric.toFixed(2);
  }

  function getMandalVisualStyle(telemetry, activeFunds) {
    const funds = Array.isArray(activeFunds) ? activeFunds : ALL_FUNDS;
    const hasFilter = funds.length > 0 && funds.length < ALL_FUNDS.length;

    if (funds.length === 0) {
      return {
        fillColor: '#94a3b8',
        strokeColor: '#64748b',
        fillOpacity: 0.08,
        markerOpacity: 0.35,
        dashArray: '4 4',
        badgeClass: 'No Fund Category Selected'
      };
    }

    if (telemetry.totalWorks === 0) {
      const onlyDmfCovered = funds.includes('DMF');
      return {
        fillColor: onlyDmfCovered ? '#2c4434' : '#94a3b8',
        strokeColor: onlyDmfCovered ? '#1c3023' : '#64748b',
        fillOpacity: hasFilter && !onlyDmfCovered ? 0.07 : 0.14,
        markerOpacity: hasFilter && !onlyDmfCovered ? 0.38 : 0.72,
        dashArray: hasFilter && !onlyDmfCovered ? '3 4' : null,
        badgeClass: onlyDmfCovered ? 'DMF District Pool Coverage' : `No ${funds.join(' / ')} Itemized Works`
      };
    }

    // If filtering to a single fund category, color by that category's signature swatch
    if (funds.length === 1) {
      const meta = FUND_META[funds[0]] || FUND_META.CSR;
      return {
        fillColor: meta.color,
        strokeColor: meta.stroke,
        fillOpacity: 0.28,
        markerOpacity: 0.92,
        dashArray: null,
        badgeClass: `${meta.label} Active Block`
      };
    }

    // Multi-fund view: color by dominant fund category in this mandal so legend dots match map regions
    const counts = [
      { code: 'CSR', count: telemetry.csrCount + (telemetry.deptCount || 0) },
      { code: 'DMF', count: telemetry.dmfCount },
      { code: 'P4', count: telemetry.p4Count }
    ].filter((c) => funds.includes(c.code) && c.count > 0);

    if (counts.length > 0) {
      counts.sort((a, b) => b.count - a.count);
      const primary = FUND_META[counts[0].code] || FUND_META.CSR;
      const tier =
        telemetry.estLakhs >= 120
          ? 'Major Outlay Hub (≥ ₹120 L)'
          : telemetry.estLakhs >= 35
          ? 'Active Block (₹35 – ₹119.99 L)'
          : 'Targeted Outlay Block';
      return {
        fillColor: primary.color,
        strokeColor: primary.stroke,
        fillOpacity: telemetry.estLakhs >= 120 ? 0.28 : 0.2,
        markerOpacity: 0.88,
        dashArray: null,
        badgeClass: `${primary.code} Lead · ${tier}`
      };
    }

    return {
      fillColor: '#2c4434',
      strokeColor: '#1c3023',
      fillOpacity: 0.18,
      markerOpacity: 0.82,
      dashArray: null,
      badgeClass: 'Targeted Outlay Block'
    };
  }

  function computeFilteredDistrictSummary(officialFundsSummary, livePortalProjects, activeFunds) {
    const funds = Array.isArray(activeFunds) ? activeFunds : ALL_FUNDS;
    if (funds.length === 0) {
      return {
        works: 0,
        estimatedLakhs: 0,
        activeLabel: 'None Selected'
      };
    }

    const extraDeptWorks = (Array.isArray(livePortalProjects) ? livePortalProjects : []).filter(
      (p) => !String(p.source || '').includes('27.08.2026') && funds.includes(normalizeFundCategory(p))
    );
    const extraEst = extraDeptWorks.reduce((sum, p) => sum + parseBudgetToLakhs(p), 0);

    // Use authoritative 27.08.2026 category breakdown (includes the 46 balance DMF works)
    const fallbackCategories = {
      CSR: { works: 20, estimated_cost_lakhs: 2431.42 },
      DMF: { works: 58, estimated_cost_lakhs: 1039.85 },
      P4: { works: 14, estimated_cost_lakhs: 350.0 }
    };

    const categoriesMap = {};
    if (officialFundsSummary && Array.isArray(officialFundsSummary.categories)) {
      officialFundsSummary.categories.forEach((cat) => {
        const key = String(cat.fund_type || cat.code || '').toUpperCase();
        if (ALL_FUNDS.includes(key)) {
          categoriesMap[key] = {
            works: Number(cat.works) || fallbackCategories[key].works,
            estimated_cost_lakhs: Number(cat.estimated_cost_lakhs) || fallbackCategories[key].estimated_cost_lakhs
          };
        }
      });
    }

    let works = extraDeptWorks.length;
    let estimatedLakhs = extraEst;

    funds.forEach((code) => {
      const entry = categoriesMap[code] || fallbackCategories[code];
      if (entry) {
        works += entry.works;
        estimatedLakhs += entry.estimated_cost_lakhs;
      }
    });

    return {
      works,
      estimatedLakhs: +estimatedLakhs.toFixed(2),
      activeLabel: funds.join(' · ')
    };
  }

  return {
    ALL_FUNDS,
    FUND_META,
    normalizeFundCategory,
    toggleFundCategory,
    filterProjectsByFunds,
    parseBudgetToLakhs,
    getMandalVisualStyle,
    computeFilteredDistrictSummary
  };
});
