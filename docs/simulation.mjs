export function simulate(series, budget, feePercent) {
  if (!series.length || series.some(row => !Number.isFinite(row.price) || row.price <= 0) ||
      !Number.isFinite(budget) || budget <= 0 || !Number.isFinite(feePercent) || feePercent < 0 || feePercent >= 100) {
    throw new Error("価格・積立額・手数料を確認してください。");
  }
  let units = 0;
  let index = 1;
  let peak = 1;
  let drawdown = 0;
  let previousPrice;
  const fee = budget * feePercent / 100;

  function assess() {
    peak = Math.max(peak, index);
    drawdown = Math.max(drawdown, (peak - index) / peak);
  }

  const rows = series.map(({month, price}, offset) => {
    const prePurchaseValue = units * price;
    if (previousPrice !== undefined) {
      index *= price / previousPrice;
      assess();
    }
    index *= 1 - fee / (prePurchaseValue + budget);
    assess();
    units += (budget - fee) / price;
    previousPrice = price;
    return {month, price, paid: budget * (offset + 1), value: units * price};
  });
  const {paid, value} = rows.at(-1);
  return {paid, value, profit: value - paid, drawdown, rows};
}
