// Accept UTF-8 date,close data in ascending order, with no missing values.
export function parsePriceCsv(csv) {
  const [header, ...lines] = csv.replace(/^\uFEFF/, "").trim().split(/\r?\n/);
  if (header.trim() !== "date,close" || !lines.length) {
    throw Error("CSVの先頭行は date,close にしてください。");
  }
  let previous = "";
  return lines.map((line, index) => {
    const [date, priceText, ...rest] = line.split(",").map(field => field.trim());
    const timestamp = Date.parse(date);
    const price = Number(priceText);
    if (rest.length || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== date ||
        date <= previous || !/^\d+(\.\d+)?$/.test(priceText ?? "") ||
        !Number.isFinite(price) || price <= 0) {
      throw Error(`CSVの${index + 2}行目の日付か価格を確認してください。`);
    }
    previous = date;
    return {date, price};
  });
}
