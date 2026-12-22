import { useEffect, useState } from 'react'
import { fetchVtpInventoryApi, fetchVtpSettingsApi, saveVtpSettingsApi } from '../../../../api/vtpApi'
import { Button, Card, Input, Select } from '../../../../components/ui'
import SettingsSubpageShell, { SettingsLoading } from '../../components/settings/SettingsSubpageShell'

const linked = (x) => Boolean(x.groupaddressId && x.cusId && x.provinceId && x.districtId && x.wardsId)
const fromWarehouse = (w, old = {}) => ({ ...w, id: old.id || String(w.groupaddressId), label: old.label || w.name })

function SettingsVtpPage() {
  const [s, setS] = useState(null)
  const [busy, setBusy] = useState(false)
  const [inventory, setInventory] = useState(null)
  const [loadingInv, setLoadingInv] = useState(false)
  const [msg, setMsg] = useState({ text: '', error: false })

  useEffect(() => {
    fetchVtpSettingsApi().then(({ data }) => setS({ ...data, serviceAdd: data.serviceAdd || '', defaultNote: data.defaultNote || '' }))
      .catch((err) => setMsg({ text: err.message, error: true }))
  }, [])

  const set = (patch) => setS((cur) => ({ ...cur, ...patch }))
  const setSender = (id, patch) => set({ senders: s.senders.map((x) => (x.id === id ? { ...x, ...patch } : x)) })

  async function loadInventory() {
    setLoadingInv(true); setMsg({ text: '', error: false })
    try {
      const { data } = await fetchVtpInventoryApi()
      setInventory(data)
      // Làm mới SĐT/địa chỉ/ID của các kho đã chọn theo dữ liệu VTP.
      set({ senders: s.senders.map((x) => { const w = data.find((y) => y.groupaddressId === x.groupaddressId); return w ? fromWarehouse(w, x) : x }) })
    } catch (err) {
      setMsg({ text: err.message || 'Không tải được kho từ VTP.', error: true })
    } finally { setLoadingInv(false) }
  }

  function toggleWarehouse(w) {
    const exists = s.senders.find((x) => x.groupaddressId === w.groupaddressId)
    if (!exists) return set({ senders: [...s.senders, fromWarehouse(w)] })
    const rest = s.senders.filter((x) => x !== exists)
    set({ senders: rest, defaultSenderId: s.defaultSenderId === exists.id ? rest[0]?.id || '' : s.defaultSenderId })
  }

  async function save() {
    setBusy(true); setMsg({ text: '', error: false })
    try {
      const { data } = await saveVtpSettingsApi(s)
      setS(data); setMsg({ text: 'Đã lưu.', error: false })
    } catch (err) {
      setMsg({ text: err.message || 'Không lưu được.', error: true })
    } finally { setBusy(false) }
  }

  const actions = <Button loading={busy} onClick={() => void save()}>Lưu</Button>

  return (
    <SettingsSubpageShell title="Viettel Post" description="Người gửi, dịch vụ và tem khi lên đơn VTP." actions={actions}>
      {!s ? (msg.text ? <p className="text-danger">{msg.text}</p> : <SettingsLoading />) : (
        <div className="max-w-2xl space-y-5">
          <Card>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="font-semibold">Kho gửi (từ VTP)</h3>
              <Button size="sm" variant="secondary" icon="cloud_download" loading={loadingInv} onClick={() => void loadInventory()}>Tải kho từ VTP</Button>
            </div>
            {inventory ? (
              <div className="mb-4 space-y-1">
                <p className="text-sm text-on-surface-variant">Chọn kho hiện trong hộp thoại lên đơn:</p>
                {inventory.map((w) => (
                  <label key={w.groupaddressId} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-1" checked={s.senders.some((x) => x.groupaddressId === w.groupaddressId)} onChange={() => toggleWarehouse(w)} />
                    <span><b>{w.name}</b> · {w.phone}<br /><span className="text-on-surface-variant">{w.address}</span></span>
                  </label>
                ))}
              </div>
            ) : null}
            <div className="space-y-3">
              {!s.senders.length ? <p className="text-sm text-on-surface-variant">Chưa có kho. Bấm Tải kho từ VTP rồi chọn kho.</p> : null}
              {s.senders.map((x) => (
                <div key={x.id} className="space-y-2 rounded-xl border border-line p-3 text-sm">
                  <Input label="Tên gợi nhớ" value={x.label} onChange={(e) => setSender(x.id, { label: e.target.value })} />
                  <p>{x.name} · {x.phone}<br /><span className="text-on-surface-variant">{x.address}</span></p>
                  {linked(x) ? null : <p className="text-danger">Kho chưa liên kết VTP, bấm Tải kho từ VTP.</p>}
                  <div className="flex gap-2">
                    <Button size="sm" variant={s.defaultSenderId === x.id ? 'primary' : 'secondary'} onClick={() => set({ defaultSenderId: x.id })}>
                      {s.defaultSenderId === x.id ? 'Mặc định' : 'Đặt mặc định'}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => set({ senders: s.senders.filter((y) => y.id !== x.id) })}>Bỏ</Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <div className="space-y-3">
              <Input label="Mã dịch vụ" hint="Đơn hiện tại dùng VSL7" value={s.service} onChange={(e) => set({ service: e.target.value })} />
              <Input label="Dịch vụ cộng thêm (mã, tùy chọn)" value={s.serviceAdd} onChange={(e) => set({ serviceAdd: e.target.value })} />
              <Input label="Khối lượng mặc định mỗi đơn (g)" numeric value={s.defaultWeightGram} onChange={(e) => set({ defaultWeightGram: e.target.value })} />
              <Select label="Người trả cước (khi có COD)" value={String(s.codPayment)} onChange={(e) => set({ codPayment: Number(e.target.value) })}
                options={[{ value: '3', label: 'Shop trả cước, COD tiền hàng (mặc định)' }, { value: '2', label: 'Người nhận trả cước, COD hàng + cước' }]} />
              <Input label="Ghi chú mặc định" hint="Vd: Cho xem hàng, không thử" value={s.defaultNote} onChange={(e) => set({ defaultNote: e.target.value })} />
              <Select label="Khổ tem" value={s.labelSize} onChange={(e) => set({ labelSize: e.target.value })}
                options={[{ value: 'A5', label: 'A5' }, { value: 'A6', label: 'A6' }, { value: 'A7', label: 'A7' }]} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={s.showPostage !== false} onChange={(e) => set({ showPostage: e.target.checked })} /> Hiện cước trên tem
              </label>
            </div>
          </Card>
          {msg.text ? <p role="status" className={msg.error ? 'text-danger' : 'text-success'}>{msg.text}</p> : null}
        </div>
      )}
    </SettingsSubpageShell>
  )
}

export default SettingsVtpPage
