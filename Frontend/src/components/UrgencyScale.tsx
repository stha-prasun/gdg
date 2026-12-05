export const UrgencyScale = ({
  level,
}: {
  level: 'moderate' | 'high' | 'critical'
}) => {
  const label = { moderate: 'Moderate', high: 'High', critical: 'Critical' }
  const rank = { moderate: 0, high: 1, critical: 2 }
  return (
    <span className="inline-flex items-center gap-2">
      {[0, 1, 2].map((k) => (
        <span
          key={k}
          className={`flex gap-1 h-2 w-7 rounded-sm ${k <= rank[level] ? 'bar' : 'bg-line'}`}
        />
      ))}
      <span className="txt-c text-sm font-semibold">{label[level]}</span>
    </span>
  )
}
