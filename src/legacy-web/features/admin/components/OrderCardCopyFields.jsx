function OrderCardCopyFields({ item, onCopy }) {
  const fields = [
    { label: 'Mã đơn', value: item.code },
    { label: 'SĐT khách', value: item.secondaryPhone },
    { label: 'Mã vận đơn', value: item.trackingCode },
  ]

  return (
    <div className="space-y-0.5 rounded-lg bg-surface-container-low/60 px-2 py-1.5">
      {fields.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 items-center gap-1.5 text-[10px]">
          <span className="w-[4.5rem] shrink-0 text-on-surface-variant">{label}</span>
          {value ? (
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); void onCopy(value, label) }}
              className="min-w-0 flex-1 truncate rounded text-left font-mono text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
              aria-label={`Sao chép ${label.toLowerCase()} ${value}`}
              title={`Bấm để sao chép ${label.toLowerCase()}: ${value}`}
            >
              {value}
            </button>
          ) : (
            <span className="min-w-0 flex-1 truncate font-mono text-on-surface-variant">Chưa có</span>
          )}
        </div>
      ))}
    </div>
  )
}

export default OrderCardCopyFields
