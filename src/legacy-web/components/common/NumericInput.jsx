import { useEffect, useRef, useState } from 'react'

const digitsOnly = (raw) => String(raw).replace(/[^\d]/g, '')
const plainFormat = (next) => String(next ?? '')

/** Keep the browser's IME draft intact until composition ends, then normalize it. */
function NumericInput({ value, onChange, parse = digitsOnly, format = plainFormat, inputMode = 'numeric', onCompositionStart, onCompositionEnd, onBlur, ...props }) {
  const composing = useRef(false)
  const [draft, setDraft] = useState(() => format(value))

  useEffect(() => {
    if (!composing.current) setDraft(format(value))
  }, [value, format])

  function commit(raw) {
    const parsed = parse(raw)
    setDraft(format(parsed))
    onChange(parsed)
  }

  return <input
    {...props}
    type="text"
    inputMode={inputMode}
    value={draft}
    onChange={(event) => {
      if (composing.current || event.nativeEvent?.isComposing) setDraft(event.currentTarget.value)
      else commit(event.currentTarget.value)
    }}
    onCompositionStart={(event) => {
      composing.current = true
      onCompositionStart?.(event)
    }}
    onCompositionEnd={(event) => {
      composing.current = false
      commit(event.currentTarget.value)
      onCompositionEnd?.(event)
    }}
    onBlur={(event) => {
      if (composing.current) {
        composing.current = false
        commit(event.currentTarget.value)
      }
      onBlur?.(event)
    }}
  />
}

export default NumericInput
