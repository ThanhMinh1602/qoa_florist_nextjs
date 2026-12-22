import { useEffect, useState } from 'react'
import { fetchVtpSettingsApi, saveVtpSettingsApi } from '../../../../api/vtpApi'
import { Button, Card, Input, Select } from '../../../../components/ui'
import SettingsSubpageShell, { SettingsLoading } from '../../components/settings/SettingsSubpageShell'

const newSender = () => ({ id: crypto.randomUUID(), label: '', name: '', phone: '', address: '' })

function SettingsVtpPage() {
  const [s, setS] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState({ text: '', error: false })

  useEffect(() => {
    fetchVtpSettingsApi().then(({ data }) => setS({ ...data, serviceAdd: data.serviceAdd || '', defaultNote: data.defaultNote || '' }))
      .catch((err) => setMsg({ text: err.message, error: true }))
  }, [])

  const set = (patch) => setS((cur) => ({ ...cur, ...patch }))
  const setSender = (id, patch) => set({ senders: s.senders.map((x) => (x.id === id ? { ...x, ...patch } : x)) })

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
            <h3 className="mb-3 font-semibold">Người gửi</h3>
            <div className="space-y-4">
              {s.senders.map((x) => (
                <div key={x.id} className="space-y-2 rounded-xl border border-line p-3">
                  <Input label="Tên gợi nhớ" value={x.label} onChange={(e) => setSender(x.id, { label: e.target.value })} />
                  <Input label="Họ tên" required value={x.name} onChange={(e) => setSender(x.id, { name: e.target.value })} />
                  <Input label="SĐT" required value={x.phone} onChange={(e) => setSender(x.id, { phone: e.target.value })} />
                  <Input label="Địa chỉ lấy hàng (tối đa 150 byte)" required value={x.address} onChange={(e) => setSender(x.id, { address: e.target.value })} />
                  <div className="flex gap-2">
                    <Button size="sm" variant={s.defaultSenderId === x.id ? 'primary' : 'secondary'} onClick={() => set({ defaultSenderId: x.id })}>
                      {s.defaultSenderId === x.id ? 'Mặc định' : 'Đặt mặc định'}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => set({ senders: s.senders.filter((y) => y.id !== x.id) })}>Xóa</Button>
                  </div>
                </div>
              ))}
              <Button variant="secondary" icon="add" onClick={() => set({ senders: [...s.senders, newSender()] })}>Thêm người gửi</Button>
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
