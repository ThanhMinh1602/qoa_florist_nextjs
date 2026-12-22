/** Ghép className, bỏ giá trị rỗng/false */
export function cx(...parts) {
  return parts.filter(Boolean).join(' ')
}
