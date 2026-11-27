# Sri Sathya Sai CSR Connect — District CSR, DMF & P4 Portal

Official single-window facilitation portal for the Corporate Social Responsibility (CSR) Cell of **Sri Sathya Sai District, Government of Andhra Pradesh**. It publishes the official **27.08.2026 District CSR, DMF & P4 Funds Statement** (92 sanctioned works totaling ₹3,821.27 Lakhs across 32 mandals), interactive mandal-level project mapping, departmental proposals, and Expression of Interest (EoI) intake.

- **Production Domain:** https://www.srisathyasaicsr.com/
- **Cloudflare Worker URL:** https://sss-csr-portal.sss-collector-peshi.workers.dev/
- **Official District Portal:** https://srisathyasai.ap.gov.in/

## Pages & Shared Components

| File | Purpose |
|---|---|
| [`index.html`](index.html) | Homepage — Mossline 5-beat scroll story, 27.08.2026 district funds abstract, 32-mandal Leaflet impact map, Collector & Joint Collector messages, success stories, and Form CSR-01 (EoI) |
| [`projects.html`](projects.html) | District Project Register — searchable/filterable CSR, DMF & P4 sanctioned works, departmental proposals, and downloadable DPR PDF briefs |
| [`about-district.html`](about-district.html) | District Profile — administrative divisions, demographics, economy, and 32 mandals |
| [`contact-us.html`](contact-us.html) | Helpdesk & Officers — Collectorate CSR Cell contacts and inquiry form |
| [`privacy-policy.html`](privacy-policy.html) | Privacy Policy & DPDP Act 2023 notice |
| [`website-policies.html`](website-policies.html) | Website, copyright, and content policies |
| [`sitemap.html`](sitemap.html) | HTML portal site map |
| [`header.html`](header.html), [`footer.html`](footer.html) | Shared institutional header and footer loaded via `main.js` on subpages |

## Tech Stack

- **Runtime & Hosting:**
  - **Cloudflare Workers + Workers Static Assets + D1 (`sss-csr-db`)** via [`src/index.js`](src/index.js) and [`wrangler.jsonc`](wrangler.jsonc) (`run_worker_first: true`)
  - **Local Node.js / Express 5 server** via [`server.js`](server.js) for local development and full Google Forms / admin persistence
- **Frontend:**
  - Bootstrap 5 (CDN), Bootstrap Icons, Inter Tight + JetBrains Mono fonts
  - Leaflet 1.9.4 for the 32-mandal interactive map ([`js/district-map.js`](js/district-map.js), [`js/district-map-filters.js`](js/district-map-filters.js))
  - jsPDF 2.5.1 for DPR brief generation ([`js/pdf-generator.js`](js/pdf-generator.js)) and PDF sticky-note annotations ([`js/pdf-annotations.js`](js/pdf-annotations.js))
  - Firebase v11 Auth + Google Forms sync ([`js/google-forms-sync.js`](js/google-forms-sync.js)), Collectorate admin workspace ([`js/officers-admin.js`](js/officers-admin.js)), and English/Telugu i18n ([`js/i18n.js`](js/i18n.js))
  - Custom design system stylesheets in [`css/`](css/) (`tokens.css`, `base.css`, `premium.css`, `ui21.css`, `mossline.css`) and [`style.css`](style.css)

## Project Structure

```text
index.html                  Homepage (Mossline scroll story, map, EoI form)
projects.html               Searchable CSR, DMF & P4 project register
about-district.html         District profile & 32 mandals
contact-us.html             Helpdesk & officer directory
header.html / footer.html   Shared subpage chrome
src/index.js                Cloudflare Worker (API, D1, security headers, static guard)
server.js                   Local Express 5 server
wrangler.jsonc              Cloudflare Workers & D1 configuration
package.json                Scripts (dev, lint, test, deploy) & dependencies
css/                        Design tokens, premium styles, Mossline styles
js/                         Map, i18n, PDF generator, admin & forms modules
img/                        Emblem (csr_logo.png), officer portraits, district imagery
data/                       Official 27.08.2026 abstract JSON & portal state (blocked from public HTTP)
public/assets/              Attached official PDFs (Proposal & 27.08.2026 Statement)
tests/                      Node test runner unit tests (tests/*.test.js)
```

## Running & Testing Locally

```bash
npm install
npm run lint
npm test
npm run dev
```

## Deployment

Deployed to **Cloudflare Workers** with Static Assets and D1 database (`sss-csr-db`):

```bash
npm run deploy
```

Ensure `ADMIN_EMAIL` and `ADMIN_PASSWORD_HASH` are configured via environment variables / Wrangler secrets in production.

## Data & Statutory Notes

- District fund totals (92 sanctioned works, ₹3,821.27 Lakhs estimated cost, ₹1,797.60 Lakhs expenditure, ₹2,023.67 Lakhs balance) and completed work highlights are sourced from the official **District CSR, DMF & P4 Funds Statement dated 27.08.2026**.
- All personal data collection on Form CSR-01 and the Helpdesk form requires affirmative consent under the **Digital Personal Data Protection (DPDP) Act, 2023**.
