export function FssaiVegIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      aria-label="Vegetarian product"
      className="fssai-veg-svg"
    >
      <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="1.5" stroke="#145A3E" strokeWidth="1.5" />
      <circle cx="8" cy="8" r="4" fill="#145A3E" />
    </svg>
  )
}

export function FopnlHexagon({
  label,
  size = 44,
}: {
  label: string
  size?: number
}) {
  return (
    <span className="fopnl-hex-badge" role="img" aria-label={`FoPNL warning: ${label}`}>
      <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <polygon
          points="24,2 44,13 44,35 24,46 4,35 4,13"
          fill="#B91C1C"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      </svg>
      <span>{label}</span>
    </span>
  )
}
