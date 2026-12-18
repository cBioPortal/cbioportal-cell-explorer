import { DOT_HEX, SECTION_KEYS, readinessText, statusInfo, type SectionStatuses } from './readinessSections'

/** One dot per readiness section (Explore, Metadata, Chat), coloured by its status. */
export default function ReadinessDots({ statuses }: { statuses: SectionStatuses }) {
  return (
    <span role="img" aria-label={readinessText(statuses)} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
      {SECTION_KEYS.map((k) => {
        const color = statusInfo(k, statuses[k]).color
        return (
          <span
            key={k}
            data-dot={color}
            style={{ display: 'inline-block', width: 9, height: 9, borderRadius: '50%', background: DOT_HEX[color] }}
          />
        )
      })}
    </span>
  )
}
