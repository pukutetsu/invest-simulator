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
  let yearOpeningValue = 0;
  let tax = 0;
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
    const valueBeforeTax = prePurchaseValue + contribution;
    const paid = budget * (offset + 1);
    let annualProfit = null;
    let annualTax = 0;
    const elapsedMonths = (offset + 1) % 12;
    const taxMonths = elapsedMonths || 12;
    if (elapsedMonths === 0 || offset === series.length - 1) {
      annualProfit = valueBeforeTax - yearOpeningValue - budget * taxMonths;
      annualTax = Math.max(0, annualProfit) * (taxRate / 100) * (taxMonths / 12);
      index *= 1 - annualTax / valueBeforeTax;
      assess();
      tax += annualTax;
      yearOpeningValue = valueBeforeTax - annualTax;
    }
    previousValue = valueBeforeTax - annualTax;
    units = previousValue / price;
    previousPrice = price;
    return {month, price: usesSimpleInterest ? null : price, paid, value: previousValue, managementFee, annualProfit, annualTax, taxMonths: annualProfit === null ? null : taxMonths};
  });
  const {paid, value} = rows.at(-1);
  const retained = value * redemption / 100;
  const net = value - retained;
  return {paid, value, profit: net - paid, retained, tax, net, drawdown, rows};
}
