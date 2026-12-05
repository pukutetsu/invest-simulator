import {simulate} from "./simulation.mjs?v=5";
import {parsePriceCsv} from "./price-csv.mjs";
const names = {stock: "株式", crypto: "暗号資産", etf: "非レバレッジ指数連動ETF", index: "インデックス（指数）"};
const seriesByAsset = new Map();
const byId = id => document.getElementById(id);
const yen = new Intl.NumberFormat("ja-JP", {style: "currency", currency: "JPY"});
const percent = new Intl.NumberFormat("ja-JP", {style: "percent", minimumFractionDigits: 2});
let currentRows = [];
let exportRows = [];

const rateSelect = byId("annual-rate");
for (let rate = 0; rate <= 100; rate++) {
  rateSelect.add(new Option(`${rate}％`, String(rate)));
}
rateSelect.addEventListener("change", () => {
  byId("interest-method").disabled = rateSelect.value === "";
});

function drawChart() {
  if (!currentRows.length) return;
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
  const x = i => left + i * (right - left) / Math.max(1, currentRows.length - 1);
  const y = value => bottom - value * (bottom - top) / maximum;
  const axis = new Intl.NumberFormat("ja-JP", {notation: "compact", maximumFractionDigits: 1});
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
    context.fillText(label + "円", 2, position + 4);
  }
  for (const [key, color] of [["paid", "#8a5423"], ["value", "#087d6b"]]) {
    context.strokeStyle = color;
    context.lineWidth = 2.5;
    context.beginPath();
    currentRows.forEach((row, i) => context[i ? "lineTo" : "moveTo"](x(i), y(row[key])));
    context.stroke();
  }
  context.fillText(currentRows[0].month, left, height - 6);
  if (currentRows.length > 1) {
    context.textAlign = "right";
    context.fillText(currentRows.at(-1).month, right, height - 6);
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
      month: `${offset + 1}か月目`,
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
    const period = `${count.toLocaleString("ja-JP")}か月`;
    byId("range").textContent = isFixedRate
      ? `${names[asset]} / 年率${annualRate}％（${isSimple ? "単利" : "複利"}） / ${period}`
      : `${names[asset]}（架空） / ${series[0].month}〜${series.at(-1).month}（${period}）`;
    for (const key of ["paid", "profit", "value", "retained", "tax", "net"]) byId(key).textContent = yen.format(result[key]);
    byId("drawdown").textContent = percent.format(result.drawdown);
    byId("history").replaceChildren(...result.rows.map(row => {
      const tr = document.createElement("tr");
      for (const value of [row.month, row.price === null ? "—" : yen.format(row.price), yen.format(row.paid), yen.format(row.value)]) {
        const td = document.createElement("td");
        td.textContent = value;
        tr.append(td);
      }
      return tr;
    }));
    currentRows = result.rows;
    exportRows = [
      ["計算条件", byId("range").textContent],
      ["月額（円）", budget], ["期間（か月）", count], ["買付手数料（％）", buyFee],
      ["運用管理費用（年率％）", management], ["留保額率（％）", redemption], ["税率（％）", taxRate],
      ["累計投資額（円）", result.paid], ["解約前評価額（円）", result.value],
      ["留保額（円）", result.retained], ["税額（円）", result.tax], ["受取額（円）", result.net],
      ["費用・税引後損益（円）", result.profit], ["最大下落率（％）", result.drawdown * 100],
      [], ["月", "計算上の価格", "累計投資額（円）", "評価額（円）", "月次運用管理費用（円）"],
      ...result.rows.map(row => [row.month, row.price, row.paid, row.value, row.managementFee]),
    ];
    byId("results").hidden = false;
    byId("error").hidden = true;
    drawChart();
    if (focus) byId("results-title").focus();
  } catch (error) {
    byId("error").textContent = error.message;
    byId("error").hidden = false;
  }
}
byId("settings").addEventListener("submit", event => {event.preventDefault(); calculate(true);});
window.addEventListener("resize", drawChart);
byId("export").addEventListener("click", () => {
  const csv = exportRows.map(row => row.map(value =>
    typeof value === "number" ? value : '"' + String(value ?? "").replaceAll('"', '""') + '"'
  ).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], {type: "text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "積立投資シミュレーション.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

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
  byId("error").textContent = "サンプル価格を読み込めませんでした。ページを再読み込みしてください。";
  byId("error").hidden = false;
}
