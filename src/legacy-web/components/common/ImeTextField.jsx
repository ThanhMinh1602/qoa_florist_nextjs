import { useEffect, useRef, useState } from 'react'

function createImeField(Tag) {
  return function ImeField({ value, onChange, onDraftChange, onBlur, onCompositionStart, onCompositionUpdate, onCompositionEnd, ...props }) {
    const [draft, setDraft] = useState(() => String(value ?? ''))
    const composing = useRef(false)

    useEffect(() => {
      if (!composing.current) setDraft(String(value ?? ''))
    }, [value])

    function commit(event) {
      setDraft(event.currentTarget.value)
      onDraftChange?.(event)
      onChange?.(event)
    }

    return <Tag
      {...props}
      value={draft}
      onChange={(event) => {
        setDraft(event.currentTarget.value)
        onDraftChange?.(event)
        if (!composing.current && !event.nativeEvent?.isComposing) onChange?.(event)
      }}
      onCompositionStart={(event) => {
        composing.current = true
        onCompositionStart?.(event)
      }}
      onCompositionUpdate={(event) => {
        setDraft(event.currentTarget.value)
        onDraftChange?.(event)
        onCompositionUpdate?.(event)
      }}
      onCompositionEnd={(event) => {
        composing.current = false
        commit(event)
        onCompositionEnd?.(event)
      }}
      onBlur={(event) => {
        if (composing.current) {
          composing.current = false
          commit(event)
        }
        onBlur?.(event)
      }}
    />
  }
}

export const ImeInput = createImeField('input')
export const ImeTextarea = createImeField('textarea')
