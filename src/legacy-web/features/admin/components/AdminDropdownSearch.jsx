import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'

export const pickerTriggerClass =
  'flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest px-3 text-left text-sm text-on-surface-variant shadow-sm outline-none transition-colors duration-150 hover:border-primary/40 hover:bg-primary/5 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/20 data-[open=true]:border-primary/50 data-[open=true]:ring-2 data-[open=true]:ring-primary/10 disabled:cursor-not-allowed disabled:opacity-60'

export const pickerOptionClass =
  'group flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm outline-none transition-colors duration-150 hover:bg-primary/10 focus-visible:bg-primary/10'

export const pickerActiveOptionClass = 'bg-primary/10 ring-1 ring-inset ring-primary/25'

export const pickerEmptyClass =
  'flex flex-col items-center gap-1 px-3 py-5 text-center text-xs text-on-surface-variant'

function AdminDropdownSearch({ value, onChange, inputRef, placeholder, label, count, onKeyDown, compact = false }) {
  return (
    <div className={`${compact ? '' : 'shrink-0 border-b border-outline-variant/20'} bg-surface-container-lowest p-2.5`}>
      {!compact && <div className="mb-2 flex items-center justify-between gap-2 px-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
        <span>{label}</span>
        <span className="whitespace-nowrap rounded-full bg-surface-container-low px-2 py-0.5 tabular-nums">{count} kết quả</span>
      </div>}
      <div className="relative">
        <MaterialIcon name="search" className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-lg text-on-surface-variant" />
        <ImeInput
          ref={inputRef}
          type="search"
          value={value}
          onDraftChange={onChange}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          aria-label={placeholder}
          className="h-9 w-full rounded-lg border border-outline-variant/25 bg-surface-container-low pl-9 pr-3 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/70 focus:border-primary/40 focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary/15"
        />
      </div>
    </div>
  )
}

export default AdminDropdownSearch
