function OrderCardCopyFields({ item, onCopy }) {
  const fields = [
    { label: 'Mã đơn', value: item.code },
    { label: 'SĐT khách', value: item.secondaryPhone },
    { label: 'Mã vận đơn', value: item.trackingCode },
  ]

  return (
    <div className="space-y-1 rounded-xl bg-surface-container-low px-2.5 py-2">
      {fields.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 items-center gap-1.5 text-xs">
          <span className="w-20 shrink-0 text-on-surface-variant">{label}</span>
          {value ? (
            <button
              type="button"
              onClick={(event) => { event.stopPropagation(); void onCopy(value, label) }}
              className="min-w-0 flex-1 truncate min-h-6 rounded text-left font-mono text-primary hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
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
