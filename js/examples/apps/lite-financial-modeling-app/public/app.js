const SCENARIOS = {
  conservative: {
    initialInvestment: 2200000,
    startingRevenue: 2500000,
    revenueGrowthRate: 7.5,
    grossMargin: 52,
    operatingExpenses: 1100000,
    capexRate: 8,
    taxRate: 24,
    discountRate: 12.5,
    terminalGrowthRate: 2,
    forecastYears: 6,
  },
  base: {
    initialInvestment: 1800000,
    startingRevenue: 2800000,
    revenueGrowthRate: 11,
    grossMargin: 58,
    operatingExpenses: 1025000,
    capexRate: 7,
    taxRate: 22,
    discountRate: 10.5,
    terminalGrowthRate: 2.5,
    forecastYears: 6,
  },
  aggressive: {
    initialInvestment: 1750000,
    startingRevenue: 3000000,
    revenueGrowthRate: 16,
    grossMargin: 63,
    operatingExpenses: 980000,
    capexRate: 6.5,
    taxRate: 21,
    discountRate: 9.5,
    terminalGrowthRate: 3,
    forecastYears: 7,
  },
};

const CURRENCY_FORMATTER = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const PERCENT_FORMATTER = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const DECIMAL_FORMATTER = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const INPUT_IDS = Object.keys(SCENARIOS.base);

const modelForm = document.getElementById("model-form");
const scenarioButtons = Array.from(document.querySelectorAll("[data-scenario]"));
const calculateButton = document.getElementById("calculateButton");
const resetButton = document.getElementById("resetButton");
const downloadCsvButton = document.getElementById("downloadCsvButton");
const summaryCardsElement = document.getElementById("summaryCards");
const projectionRowsElement = document.getElementById("projectionRows");
const modelWarningElement = document.getElementById("modelWarning");

const appState = {
  assumptions: { ...SCENARIOS.base },
  result: null,
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function getInputValue(id) {
  const input = document.getElementById(id);
  if (!input) {
    throw new Error(`Expected input with id "${id}"`);
  }

  const parsed = Number.parseFloat(input.value);
  if (Number.isNaN(parsed)) {
    return SCENARIOS.base[id];
  }
  return parsed;
}

function readAssumptionsFromForm() {
  const raw = {};
  INPUT_IDS.forEach((id) => {
    raw[id] = getInputValue(id);
  });

  return {
    initialInvestment: clamp(raw.initialInvestment, 0, 1_000_000_000),
    startingRevenue: clamp(raw.startingRevenue, 0, 1_000_000_000),
    revenueGrowthRate: clamp(raw.revenueGrowthRate, -25, 120),
    grossMargin: clamp(raw.grossMargin, 0, 100),
    operatingExpenses: clamp(raw.operatingExpenses, 0, 1_000_000_000),
    capexRate: clamp(raw.capexRate, 0, 60),
    taxRate: clamp(raw.taxRate, 0, 50),
    discountRate: clamp(raw.discountRate, 0.1, 50),
    terminalGrowthRate: clamp(raw.terminalGrowthRate, 0, 8),
    forecastYears: clamp(Math.round(raw.forecastYears), 3, 15),
  };
}

function writeAssumptionsToForm(assumptions) {
  INPUT_IDS.forEach((id) => {
    const input = document.getElementById(id);
    if (input) {
      input.value = String(assumptions[id]);
    }
  });
}

function updateScenarioSelection(activeScenario) {
  scenarioButtons.forEach((button) => {
    const scenario = button.dataset.scenario;
    button.classList.toggle("active", scenario === activeScenario);
  });
}

function calculateNpv(rate, cashFlows) {
  return cashFlows.reduce((total, value, index) => total + value / (1 + rate) ** index, 0);
}

function calculateIrr(cashFlows) {
  let low = -0.99;
  let high = 3;
  let lowNpv = calculateNpv(low, cashFlows);
  let highNpv = calculateNpv(high, cashFlows);

  if (lowNpv * highNpv > 0) {
    return null;
  }

  for (let i = 0; i < 120; i += 1) {
    const mid = (low + high) / 2;
    const midNpv = calculateNpv(mid, cashFlows);
    if (Math.abs(midNpv) < 1e-7) {
      return mid;
    }
    if (lowNpv * midNpv <= 0) {
      high = mid;
      highNpv = midNpv;
    } else {
      low = mid;
      lowNpv = midNpv;
    }
  }

  return (low + high) / 2;
}

function runFinancialModel(assumptions) {
  const growthRate = assumptions.revenueGrowthRate / 100;
  const grossMargin = assumptions.grossMargin / 100;
  const capexRate = assumptions.capexRate / 100;
  const taxRate = assumptions.taxRate / 100;
  const discountRate = assumptions.discountRate / 100;
  const terminalGrowthRate = assumptions.terminalGrowthRate / 100;
  const years = assumptions.forecastYears;

  const rows = [];
  let revenue = assumptions.startingRevenue;
  let discountedCashFlowTotal = 0;

  for (let year = 1; year <= years; year += 1) {
    revenue *= 1 + growthRate;
    const ebit = revenue * grossMargin - assumptions.operatingExpenses;
    const tax = Math.max(0, ebit) * taxRate;
    const freeCashFlow = ebit - tax - revenue * capexRate;
    const discountFactor = (1 + discountRate) ** year;
    const discountedFcf = freeCashFlow / discountFactor;

    discountedCashFlowTotal += discountedFcf;
    rows.push({
      year,
      revenue,
      ebit,
      tax,
      freeCashFlow,
      discountFactor,
      discountedFcf,
    });
  }

  const finalYearCashFlow = rows[rows.length - 1]?.freeCashFlow ?? 0;
  const invalidTerminalAssumption = terminalGrowthRate >= discountRate;

  const terminalValue = invalidTerminalAssumption
    ? null
    : (finalYearCashFlow * (1 + terminalGrowthRate)) / (discountRate - terminalGrowthRate);

  const discountedTerminalValue =
    terminalValue === null ? 0 : terminalValue / (1 + discountRate) ** years;

  const enterpriseValue = discountedCashFlowTotal + discountedTerminalValue;

  const cashFlows = [-assumptions.initialInvestment, ...rows.map((row) => row.freeCashFlow)];
  if (terminalValue !== null) {
    cashFlows[cashFlows.length - 1] += terminalValue;
  }
  const irr = calculateIrr(cashFlows);

  const breakEvenYear = rows.find((row) => row.ebit >= 0)?.year ?? null;

  return {
    rows,
    discountedCashFlowTotal,
    terminalValue,
    discountedTerminalValue,
    enterpriseValue,
    irr,
    breakEvenYear,
    warning: invalidTerminalAssumption
      ? "Terminal value is omitted because terminal growth must be lower than discount rate."
      : "",
  };
}

function formatCurrency(value) {
  return CURRENCY_FORMATTER.format(value);
}

function formatRatio(value) {
  return PERCENT_FORMATTER.format(value);
}

function renderSummary(assumptions, result) {
  const irrValue = result.irr === null ? "n/a" : formatRatio(result.irr);
  const breakEven = result.breakEvenYear === null ? "Not reached" : `Year ${result.breakEvenYear}`;
  const paybackValue =
    result.enterpriseValue - assumptions.initialInvestment > 0
      ? "Positive"
      : "Below initial investment";

  const cards = [
    { label: "Enterprise value", value: formatCurrency(result.enterpriseValue) },
    { label: "PV of forecast FCF", value: formatCurrency(result.discountedCashFlowTotal) },
    { label: "Discounted terminal value", value: formatCurrency(result.discountedTerminalValue) },
    { label: "Model IRR", value: irrValue },
    { label: "Break-even year (EBIT)", value: breakEven },
    { label: "Value vs. initial investment", value: paybackValue },
  ];

  summaryCardsElement.innerHTML = cards
    .map(
      (card) => `
        <article class="summary-card">
          <div class="label">${card.label}</div>
          <div class="value">${card.value}</div>
        </article>
      `
    )
    .join("");
}

function renderProjectionRows(rows) {
  projectionRowsElement.innerHTML = rows
    .map(
      (row) => `
        <tr>
          <td>Year ${row.year}</td>
          <td>${formatCurrency(row.revenue)}</td>
          <td>${formatCurrency(row.ebit)}</td>
          <td>${formatCurrency(row.tax)}</td>
          <td>${formatCurrency(row.freeCashFlow)}</td>
          <td>${DECIMAL_FORMATTER.format(row.discountFactor)}</td>
          <td>${formatCurrency(row.discountedFcf)}</td>
        </tr>
      `
    )
    .join("");
}

function refreshModel() {
  const assumptions = readAssumptionsFromForm();
  const result = runFinancialModel(assumptions);
  appState.assumptions = assumptions;
  appState.result = result;

  modelWarningElement.textContent = result.warning;
  renderSummary(assumptions, result);
  renderProjectionRows(result.rows);
}

function serializeRowsToCsv(rows) {
  const header = [
    "year",
    "revenue",
    "ebit",
    "tax",
    "free_cash_flow",
    "discount_factor",
    "discounted_fcf",
  ];
  const lines = [header.join(",")];

  rows.forEach((row) => {
    lines.push(
      [
        row.year,
        row.revenue.toFixed(2),
        row.ebit.toFixed(2),
        row.tax.toFixed(2),
        row.freeCashFlow.toFixed(2),
        row.discountFactor.toFixed(6),
        row.discountedFcf.toFixed(2),
      ].join(",")
    );
  });

  return lines.join("\n");
}

function downloadProjectionAsCsv() {
  if (!appState.result) {
    return;
  }
  const csvContent = serializeRowsToCsv(appState.result.rows);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "financial-model-projections.csv";
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function applyScenario(scenarioName) {
  const selectedScenario = SCENARIOS[scenarioName];
  if (!selectedScenario) {
    return;
  }
  writeAssumptionsToForm(selectedScenario);
  updateScenarioSelection(scenarioName);
  refreshModel();
}

modelForm.addEventListener("submit", (event) => {
  event.preventDefault();
  refreshModel();
});

calculateButton.addEventListener("click", refreshModel);

resetButton.addEventListener("click", () => {
  applyScenario("base");
});

downloadCsvButton.addEventListener("click", downloadProjectionAsCsv);

scenarioButtons.forEach((button) => {
  button.addEventListener("click", () => {
    applyScenario(button.dataset.scenario || "base");
  });
});

applyScenario("base");
