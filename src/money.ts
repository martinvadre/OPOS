const bahtWhole = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 0, maximumFractionDigits: 0 })
const bahtFrac = new Intl.NumberFormat('th-TH', { style: 'currency', currency: 'THB', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const formatBaht = (satang: number) => (satang % 100 === 0 ? bahtWhole : bahtFrac).format(satang / 100)
