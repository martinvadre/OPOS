const bahtWhole = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const bahtFrac = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function money(satang: number) {
  return (satang % 100 === 0 ? bahtWhole : bahtFrac).format(satang / 100)
}

export function moneyOrDash(satang: number | null) {
  return satang === null ? '—' : money(satang)
}

export const formatBaht = money
