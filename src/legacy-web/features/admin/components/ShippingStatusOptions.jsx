import { SHIPPING_STATUS_GROUPS, SHIPPING_STATUS_LABELS } from '../../../constants/customRequestDefaults'

function ShippingStatusOptions() {
  return SHIPPING_STATUS_GROUPS.map((group) => (
    <optgroup key={group.label} label={group.label}>
      {group.values.map((value) => (
        <option key={value} value={value}>{SHIPPING_STATUS_LABELS[value]}</option>
      ))}
    </optgroup>
  ))
}

export default ShippingStatusOptions
