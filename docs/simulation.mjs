export function simulate(series, budget, feePercent, simpleMonthlyRate, {management = 0, redemption = 0, taxRate = 0} = {}) {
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

  const usesSimpleInterest = simpleMonthlyRate !== undefined;
  const contribution = budget - fee;
  let previousValue = 0;
  const monthlyRetention = (1 - management / 100) ** (1 / 12);

  function assess() {
    peak = Math.max(peak, index);
    drawdown = Math.max(drawdown, (peak - index) / peak);
  }

  const rows = series.map(({month, price}, offset) => {
    const grossValue = usesSimpleInterest
      ? previousValue + contribution * offset * simpleMonthlyRate
      : units * price;
    const managementFee = offset ? grossValue * (1 - monthlyRetention) : 0;
    const prePurchaseValue = grossValue - managementFee;
    if (previousPrice !== undefined) {
      index *= usesSimpleInterest ? prePurchaseValue / previousValue : price / previousPrice * monthlyRetention;
      assess();
    }
    index *= 1 - fee / (prePurchaseValue + budget);
    assess();
    units = (prePurchaseValue + contribution) / price;
    previousValue = prePurchaseValue + contribution;
    previousPrice = price;
    return {month, price: usesSimpleInterest ? null : price, paid: budget * (offset + 1), value: previousValue, managementFee};
  });
  const {paid, value} = rows.at(-1);
  const retained = value * redemption / 100;
  const tax = Math.max(0, value - retained - paid) * taxRate / 100;
  const net = value - retained - tax;
  return {paid, value, profit: net - paid, retained, tax, net, drawdown, rows};
}
