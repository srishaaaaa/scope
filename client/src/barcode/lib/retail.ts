// Money on labels and in the scan box: rupees with up to 2 decimals (prices come in as rupees, not paise).
export const formatCurrency = (value: number) => {
  const n = Math.round((Number(value) || 0) * 100) / 100
  return '₹' + (Number.isInteger(n) ? n.toLocaleString('en-IN') : n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
}
export const defaultLowStockThreshold = (): number => 3
