/** Convert rupees (number) to integer paise */
export const rupeesToPaise = (rs: number): number => Math.round(rs * 100)

/** Convert paise to rupees string e.g. "₹65.00" */
export const paiseToRupeesStr = (paise: number): string =>
  `₹${(paise / 100).toFixed(2)}`

/** Safe integer paise from possibly float price */
export const toPaise = (val: number): number => Math.round(val)
