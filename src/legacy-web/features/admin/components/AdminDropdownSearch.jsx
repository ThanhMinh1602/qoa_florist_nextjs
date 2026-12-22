import { ImeInput } from '../../../components/common/ImeTextField'
import MaterialIcon from '../../../components/common/MaterialIcon'

export const pickerTriggerClass =
  'flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-xl border border-line-strong bg-surface-container-lowest px-3 text-left text-sm text-on-surface-variant outline-none transition-[border-color,box-shadow] duration-150 hover:border-primary/30 focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/12 data-[open=true]:border-primary data-[open=true]:ring-[3px] data-[open=true]:ring-primary/12 disabled:cursor-not-allowed disabled:opacity-60'

export const pickerOptionClass =
  'group flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm outline-none transition-colors duration-150 hover:bg-surface-container-low focus-visible:bg-surface-container-low'

export const pickerActiveOptionClass = 'bg-primary/8 ring-1 ring-inset ring-primary/20'

export const pickerEmptyClass =
  'flex flex-col items-center gap-1 px-3 py-5 text-center text-[13px] text-on-surface-variant'

function AdminDropdownSearch({ value, onChange, inputRef, placeholder, label, count, onKeyDown, compact = false }) {
  return (
    <div className={`${compact ? '' : 'shrink-0 border-b border-line'} bg-surface-container-lowest p-2.5`}>
      {!compact && <div className="mb-2 flex items-center justify-between gap-2 px-0.5 text-xs font-medium text-on-surface-variant">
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
          className="h-9 w-full rounded-xl border border-line-strong bg-surface-container-low pl-9 pr-3 text-sm text-on-surface outline-none transition-colors placeholder:text-on-surface-variant/70 focus:border-primary/40 focus:bg-surface-container-lowest focus:ring-2 focus:ring-primary/15"
        />
      </div>
    </div>
  )
}

export default AdminDropdownSearch
