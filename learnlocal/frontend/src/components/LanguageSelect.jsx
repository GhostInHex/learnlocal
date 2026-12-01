/**
 * Grouped language <select> that respects the group field on each language
 * object returned by /api/feature1/languages.
 *
 * Groups (in this order, matching app/core/languages.py):
 *   top      — English, shown first with no optgroup header
 *   indian   — Indian languages, in the registry order
 *   arabic   — Arabic first, then famous world languages
 *   other    — Every remaining language, alphabetically sorted
 *
 * Falls back to a flat list when group information is absent (e.g. the
 * FALLBACK_LANGUAGES constant in HomeScreen that has no group field).
 *
 * Props:
 *   languages       array of language objects from the API
 *   value           controlled value
 *   onChange        change handler
 *   style           inline style for the <select>
 *   disabled        boolean
 *   includeAutoDetect  prepend an "Auto-detect" option (value="auto")
 *   format          "flag" (default) → "🇱🇰 Sinhala"
 *                   "code"           → "SI Sinhala"  (used in teacher views)
 */
export default function LanguageSelect({
  languages = [],
  value,
  onChange,
  style,
  disabled,
  includeAutoDetect,
  format = 'flag',
}) {
  const top     = languages.filter(l => l.group === 'top')
  const indian  = languages.filter(l => l.group === 'indian')
  const arabic  = languages.filter(l => l.group === 'arabic')
  const other   = languages.filter(l => l.group === 'other')
  const hasGroups = indian.length > 0 || arabic.length > 0 || other.length > 0

  function label(l) {
    if (format === 'code') return `${l.code.toUpperCase()} ${l.name}`
    return l.flag ? `${l.flag} ${l.name}` : l.name
  }

  return (
    <select value={value} onChange={onChange} style={style} disabled={disabled}>
      {includeAutoDetect && (
        <option value="auto">Detect for me</option>
      )}
      {hasGroups ? (
        <>
          {top.map(l => (
            <option key={l.code} value={l.code}>{label(l)}</option>
          ))}
          {indian.length > 0 && (
            <optgroup label="Indian languages">
              {indian.map(l => (
                <option key={l.code} value={l.code}>{label(l)}</option>
              ))}
            </optgroup>
          )}
          {arabic.length > 0 && (
            <optgroup label="Arabic and famous languages">
              {arabic.map(l => (
                <option key={l.code} value={l.code}>{label(l)}</option>
              ))}
            </optgroup>
          )}
          {other.length > 0 && (
            <optgroup label="Every language, A to Z">
              {other.map(l => (
                <option key={l.code} value={l.code}>{label(l)}</option>
              ))}
            </optgroup>
          )}
        </>
      ) : (
        languages.map(l => (
          <option key={l.code} value={l.code}>{label(l)}</option>
        ))
      )}
    </select>
  )
}
