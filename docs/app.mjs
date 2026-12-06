import {simulate} from "./simulation.mjs?v=7";
import {recordUsage} from "./feedback.mjs?v=3";
import {parsePriceCsv} from "./price-csv.mjs";
const english = document.documentElement.lang === "en";
const locale = english ? "en-US" : "ja-JP";
const t = (ja, en) => english ? en : ja;
const names = {stock: "株式", crypto: "暗号資産", etf: "非レバレッジ指数連動ETF", index: "インデックス（指数）", "us-stock": "米国株式", "europe-stock": "欧州株式"};
const englishNames = {stock: "Stocks", crypto: "Crypto", etf: "Non-leveraged index ETF", index: "Market index", "us-stock": "U.S. stocks", "europe-stock": "European stocks"};
const seriesByAsset = new Map();
const byId = id => document.getElementById(id);
const money = new Intl.NumberFormat(locale, {style: "currency", currency: english ? "USD" : "JPY"});
const percent = new Intl.NumberFormat(locale, {style: "percent", minimumFractionDigits: 2});
let currentRows = [];
let workbookData;
let chartStartMonth;

const rateSelect = byId("annual-rate");
for (let rate = 0; rate <= 100; rate++) {
  rateSelect.add(new Option(`${rate}${t("％", "%")}`, String(rate)));
}
rateSelect.addEventListener("change", () => {
  byId("interest-method").disabled = rateSelect.value === "";
});

function drawChart() {
  if (!currentRows.length) return;
  const unit = byId("chart-unit").value;
  const daily = unit === "day";
  byId("daily-note").hidden = !daily;
  const rows = unit === "year"
    ? currentRows.filter((_, index) => (index + 1) % 12 === 0 || index === 0 || index === currentRows.length - 1)
    : currentRows;
  const canvas = byId("chart");
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width < 100) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  const left = width < 400 ? 66 : 88;
  const right = width - 12;
  const top = 14;
  const bottom = height - 28;
  const maximum = Math.max(...currentRows.flatMap(row => [row.paid, row.value]));
  // Daily view holds each monthly observation until the next purchase.
  const monthDate = index => new Date(Date.UTC(chartStartMonth.year, chartStartMonth.month + index, 1));
  const lastDay = new Date(monthDate(currentRows.length).getTime() - 86400000);
  const duration = daily ? lastDay - monthDate(0) : Math.max(1, currentRows.length - 1);
  const x = index => left + (daily ? monthDate(index) - monthDate(0) : index) * (right - left) / duration;
  const y = value => bottom - value * (bottom - top) / maximum;
  const axis = new Intl.NumberFormat(locale, {notation: "compact", maximumFractionDigits: 1});
  context.font = "12px system-ui";
  context.fillStyle = "#365469";
  for (const ratio of [0, .25, .5, .75, 1]) {
    const position = y(maximum * ratio);
    context.strokeStyle = "#dbe6ea";
    context.beginPath();
    context.moveTo(left, position);
    context.lineTo(right, position);
    context.stroke();
    const amount = maximum * ratio;
    const label = amount >= 1e16 ? amount.toExponential(1) : axis.format(amount);
    context.fillText(t(label + "円", "$" + label), 2, position + 4);
  }
  for (const [key, color] of [["paid", "#8a5423"], ["value", "#087d6b"]]) {
    context.strokeStyle = color;
    context.lineWidth = 2.5;
    context.beginPath();
    rows.forEach((row, i) => {
      const position = x(daily ? i : currentRows.indexOf(row));
      if (daily && i) context.lineTo(position, y(rows[i - 1][key]));
      context[i ? "lineTo" : "moveTo"](position, y(row[key]));
    });
    if (daily) context.lineTo(right, y(rows.at(-1)[key]));
    if (!daily && rows.length === 1) {
      context.fillStyle = color;
      context.arc(x(0), y(rows[0][key]), 3, 0, Math.PI * 2);
      context.fill();
    }
    context.stroke();
  }
  context.fillStyle = "#365469";
  const dayLabel = date => date.toISOString().slice(0, 10);
  context.fillText(daily ? dayLabel(monthDate(0)) : rows[0].month, left, height - 6);
  if (daily || rows.length > 1) {
    context.textAlign = "right";
    context.fillText(daily ? dayLabel(lastDay) : rows.at(-1).month, right, height - 6);
  }
}

function calculate(focus = false) {
  const asset = byId("asset").value;
  const count = byId("period").valueAsNumber;
  const isFixedRate = rateSelect.value !== "";
  const annualRate = Number(rateSelect.value);
  const isSimple = isFixedRate && byId("interest-method").value === "simple";
  try {
    const sample = seriesByAsset.get(asset);
    const growth = 1 + annualRate / 100;
    const series = isFixedRate ? Array.from({length: count}, (_, offset) => ({
      month: t(`${offset + 1}か月目`, `Month ${offset + 1}`),
      price: isSimple ? 100 : 100 * growth ** (offset / 12),
    })) : count <= sample.length ? sample.slice(-count) : Array.from({length: count}, (_, offset) => {
      const sampleRow = sample[offset % sample.length];
      const year = Number(sampleRow.month.slice(0, 4)) + Math.floor(offset / sample.length);
      return {month: year + sampleRow.month.slice(4), price: sampleRow.price};
    });
    const budget = byId("budget").valueAsNumber;
    const buyFee = byId("fee").valueAsNumber;
    const management = byId("management").valueAsNumber;
    const redemption = byId("redemption").valueAsNumber;
    const taxRate = byId("tax-rate").valueAsNumber;
    const result = simulate(series, budget, buyFee, isSimple ? annualRate / 1200 : undefined,
      {management, redemption, taxRate});
    const months = count.toLocaleString(locale);
    const period = t(`${months}か月`, `${months} ${count === 1 ? "month" : "months"}`);
    const assetName = t(names[asset], englishNames[asset]);
    byId("range").textContent = isFixedRate
      ? t(`${assetName} / 年率${annualRate}％（${isSimple ? "単利" : "複利"}） / ${period}`,
          `${assetName} / ${annualRate}% annual return (${isSimple ? "simple" : "compound"}) / ${period}`)
      : t(`${assetName}（架空） / ${series[0].month}〜${series.at(-1).month}（${period}）`,
          `${assetName} (simulated) / ${series[0].month} to ${series.at(-1).month} (${period})`);
    for (const key of ["paid", "profit", "value", "retained", "tax", "net"]) byId(key).textContent = money.format(result[key]);
    byId("drawdown").textContent = percent.format(result.drawdown);
    byId("history").replaceChildren(...result.rows.map(row => {
      const tr = document.createElement("tr");
      for (const value of [row.month, row.price === null ? "—" : money.format(row.price), money.format(row.paid), money.format(row.value), row.annualProfit === null ? "—" : money.format(row.annualProfit), row.annualProfit === null ? "—" : money.format(row.annualTax)]) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }));
    currentRows = result.rows;
    const [year, month] = isFixedRate ? [2025, 1] : series[0].month.split("-").map(Number);
    chartStartMonth = {year, month: month - 1};
    const summary = [
      [t("計算条件", "Calculation settings"), byId("range").textContent],
      [t("月額（円）", "Monthly contribution (USD)"), budget], [t("期間（か月）", "Period (months)"), count], [t("買付手数料（％）", "Purchase fee (%)"), buyFee],
      [t("運用管理費用（年率％）", "Annual management fee (%)"), management], [t("留保額率（％）", "Redemption fee (%)"), redemption], [t("税率（％）", "Tax rate (%)"), taxRate],
      [t("累計投資額（円）", "Total contributions (USD)"), result.paid], [t("解約前評価額（円）", "Value before redemption (USD)"), result.value],
      [t("留保額（円）", "Redemption fee (USD)"), result.retained], [t("税額（円）", "Tax (USD)"), result.tax], [t("受取額（円）", "Net proceeds (USD)"), result.net],
      [t("費用・税引後損益（円）", "Gain or loss after fees and tax (USD)"), result.profit], [t("最大下落率（％）", "Max drawdown (%)"), result.drawdown * 100],
    ];
    const history = [
      [t("月", "Month"), t("計算上の価格", "Model price"), t("累計投資額（円）", "Total contributions (USD)"), t("税引後評価額（円）", "Value after tax (USD)"), t("月次運用管理費用（円）", "Monthly management fee (USD)"), t("課税期間の利益（円）", "Gain in tax period (USD)"), t("税額（円）", "Tax (USD)")],
      ...result.rows.map(row => [row.month, row.price, row.paid, row.value, row.managementFee, row.annualProfit, row.annualTax]),
    ];
    const years = [
      [t("運用年", "Investment year"), t("締め月", "Closing month"), t("対象月数", "Months covered"), t("期間利益（円）", "Period gain (USD)"), t("税額（円）", "Tax (USD)"), t("税引後残高（円）", "Balance after tax (USD)")],
      ...result.rows.filter(row => row.annualProfit !== null)
        .map((row, i) => [i + 1, row.month, row.taxMonths, row.annualProfit, row.annualTax, row.value]),
    ];
    workbookData = [[t("計算結果", "Results"), summary], [t("月ごとの明細", "Monthly breakdown"), history], [t("年間の税額", "Annual taxes"), years]];
    byId("results").hidden = false;
    byId("error").hidden = true;
    drawChart();
    if (focus) byId("results-title").focus();
    return true;
  } catch (error) {
    byId("error").textContent = t(error.message, "The calculation could not run. Check the input values.");
    byId("error").hidden = false;
  }
}
const settings = byId("settings");
const persistedSettings = [...settings.querySelectorAll("input, select")];
for (const link of document.querySelectorAll(".languages a:not([aria-current])")) {
  link.addEventListener("click", () => {
    try {
      sessionStorage.setItem("invest-language-transfer", JSON.stringify(Object.fromEntries(
        persistedSettings.filter(field => field.id !== "budget").map(field => [field.id, field.type === "checkbox" ? field.checked : field.value])
      )));
    } catch { /* Language links also work when storage is unavailable. */ }
  });
}
try {
  const values = JSON.parse(sessionStorage.getItem("invest-language-transfer")) ?? {};
  sessionStorage.removeItem("invest-language-transfer");
  for (const field of persistedSettings) {
    if (field.id === "budget" || !Object.hasOwn(values, field.id)) continue;
    if (field.type === "checkbox") field.checked = values[field.id];
    else field.value = values[field.id];
  }
  byId("interest-method").disabled = rateSelect.value === "";
} catch { /* Keep defaults when storage is unavailable. */ }
let refreshTimer;
function recalculate() {
  clearTimeout(refreshTimer);
  if (!byId("calculate").disabled && settings.checkValidity()) calculate();
}
settings.addEventListener("input", event => {
  if (event.target.id === "period") {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(recalculate, 180);
  }
});
settings.addEventListener("change", recalculate);
settings.addEventListener("submit", event => {
  event.preventDefault();
  clearTimeout(refreshTimer);
  if (calculate(true)) {
    recordUsage("calculate");
    if (byId("auto-export").checked) exportWorkbook();
  }
});
byId("chart-unit").addEventListener("change", drawChart);
window.addEventListener("resize", drawChart);
function exportWorkbook(monthlyOnly = false) {
  if (!workbookData) return;
  const spreadsheet = globalThis.XLSX;
  const workbook = spreadsheet.utils.book_new();
  const sheets = monthlyOnly ? [workbookData[1]] : workbookData;
  for (const [name, rows] of sheets) {
    spreadsheet.utils.book_append_sheet(workbook, spreadsheet.utils.aoa_to_sheet(rows), name);
  }
  const filename = monthlyOnly
    ? t("月ごとの積立明細.xlsx", "monthly-investment-breakdown.xlsx")
    : t("積立投資シミュレーション.xlsx", "monthly-investment-simulation.xlsx");
  spreadsheet.writeFile(workbook, filename);
  recordUsage("export");
}
byId("export").addEventListener("click", () => exportWorkbook());
byId("export-monthly").addEventListener("click", () => exportWorkbook(true));

try {
  await Promise.all(Object.keys(names).map(async asset => {
    const response = await fetch(`./prices/${asset}.csv`);
    if (!response.ok) throw Error();
    const prices = parsePriceCsv(await response.text());
    const rows = prices.map(({date, price}) => ({month: date.slice(0, 7), price}));
    const months = Array.from({length: 12}, (_, offset) => "2025-" + String(offset + 1).padStart(2, "0"));
    if (rows.length !== months.length || rows.some((row, index) => row.month !== months[index])) throw Error();
    seriesByAsset.set(asset, rows);
  }));
  byId("calculate").disabled = false;
  calculate();
} catch {
  byId("error").textContent = t("サンプル価格を読み込めませんでした。ページを再読み込みしてください。", "Sample prices could not be loaded. Reload the page and try again.");
  byId("error").hidden = false;
}
