# FlowSync 407

A static React + Vite inbound warehouse control demo. It runs in the browser, uses the sample model in `src/sampleData.json`, calculates its estimates locally, and saves edits to local storage. No server, sign-in or API key is required.

## Run locally

```sh
npm ci
npm run dev
```

## Verify

```sh
npm test
npm run build
```

## What works

- Control Tower KPIs, sample volume and staffing charts, dock visualization and alert links.
- Dock Schedule door/time editing with live conflict detection.
- Workforce shift capacity editing and overtime estimates.
- Detention countdowns and per-container 24-hour charge estimates.
- Supplier discrepancy ranking, reporting rates and sample trends.
- Financial Impact with before/after comparison, three scenarios, ROI and payback calculations in SAR.
- Rule-based recommendations with reason/impact, Apply and Reject. Applying an action updates the shared model and all derived views.
- Guided peak-day demo and light/dark theme switch.
- Browser-local persistence for model changes.

## Simulated

Every supplier, container, operational count, cost and trend is invented sample data. Detention rates, overtime rates, implementation/support costs, annualization and scenario multipliers are illustrative assumptions—not actual charges, savings, ROI, forecasts or performance. The countdown advances locally while the page is open. Recommendations are deterministic browser rules. There is no live warehouse, supplier, carrier, payroll, finance or authentication integration.

## GitHub Pages

This folder is the app root when published to the `flowsync-407-demo` repository. The Vite base path is `/flowsync-407-demo/`, and `.github/workflows/pages.yml` builds and deploys `dist` to GitHub Pages on pushes to `main` or a manual dispatch. Set the repository's Pages source to **GitHub Actions**.
