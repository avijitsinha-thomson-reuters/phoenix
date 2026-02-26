# Lite Financial Modeling App

A lightweight browser-based app for quick financial modeling and valuation.

## Features

- Discounted cash flow (DCF) projections by year
- Scenario presets (Conservative, Base, Aggressive)
- Core metrics:
  - Enterprise value
  - Present value of projected free cash flow
  - Discounted terminal value
  - IRR
  - EBIT break-even year
- CSV export for projection rows

## Run locally

From the repository root:

```bash
cd js/examples/apps/lite-financial-modeling-app
pnpm start
```

Open:

```text
http://localhost:4173
```

You can override the port with `PORT`:

```bash
PORT=5050 pnpm start
```

## Model assumptions and formulas

- Revenue grows each year by `revenue growth %`.
- EBIT = `revenue * gross margin - operating expenses`.
- Tax = `max(0, EBIT) * tax rate`.
- Free cash flow = `EBIT - tax - (revenue * CapEx %)`.
- Discounted FCF = `FCF / (1 + discount rate)^year`.
- Terminal value (perpetuity growth):
  - `TV = FCF_last * (1 + terminal growth) / (discount rate - terminal growth)`.
  - TV is omitted when terminal growth is greater than or equal to discount rate.
- Enterprise value = `sum(discounted FCF) + discounted terminal value`.
- IRR is solved using bisection on:
  - `[-initial investment, FCF1, ..., FCFN (+ TV in final year)]`.
