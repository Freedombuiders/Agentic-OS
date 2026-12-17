import { useId, useState } from 'react'
import { Check, ChevronsUpDown, Landmark, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

// Supported entries from https://qr.sepay.vn/banks.json. Keep short_name as the
// gateway value. Codes, Vietnamese names and aliases are for search only.
const banks = [
  ['ABBANK', 'ABB', 'An Bình'],
  ['ACB', 'ACB', 'Á Châu'],
  ['Agribank', 'VBA', 'Nông nghiệp và Phát triển Nông thôn Việt Nam'],
  ['BacABank', 'BAB', 'Bắc Á'],
  ['BIDV', 'BIDV', 'Đầu tư và Phát triển Việt Nam'],
  ['Eximbank', 'EIB', 'Xuất Nhập khẩu Việt Nam'],
  ['HDBank', 'HDB', 'Phát triển Thành phố Hồ Chí Minh'],
  ['KienLongBank', 'KLB', 'Kiên Long'],
  ['LienVietPostBank', 'LPB', 'Lộc Phát Việt Nam', 'LPBank'],
  ['MBBank', 'MB', 'Quân đội', 'MB Bank'],
  ['MSB', 'MSB', 'Hàng Hải Việt Nam'],
  ['OCB', 'OCB', 'Phương Đông'],
  ['PublicBank', 'PBVN', 'Public Việt Nam'],
  ['Sacombank', 'STB', 'Sài Gòn Thương Tín'],
  ['SeABank', 'SEAB', 'Đông Nam Á'],
  ['ShinhanBank', 'SHBVN', 'Shinhan Việt Nam'],
  ['Techcombank', 'TCB', 'Kỹ thương Việt Nam'],
  ['TPBank', 'TPB', 'Tiên Phong'],
  ['VIB', 'VIB', 'Quốc tế Việt Nam'],
  ['VietCapitalBank', 'VCCB', 'Bản Việt', 'BVBank'],
  ['Vietcombank', 'VCB', 'Ngoại Thương Việt Nam'],
  ['VietinBank', 'ICB', 'Công thương Việt Nam'],
  ['VPBank', 'VPB', 'Việt Nam Thịnh Vượng'],
] as const

const normalize = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{Mark}/gu, '').replace(/đ/g, 'd').replace(/\s/g, '')

export function SePayBankPicker({ value, onChange }: { value: string; onChange: (bank: string) => void }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const id = useId()
  const selected = banks.find(([bank]) => bank.toLowerCase() === value.toLowerCase())
  const search = normalize(query)
  const results = banks.filter(row => row.some(text => normalize(text).includes(search)))

  function choose(bank: string) {
    onChange(bank)
    setOpen(false)
  }

  return <div className="min-w-0 space-y-2">
    <span id={id}>Ngân hàng</span>
    <Popover open={open} onOpenChange={next => {
      setOpen(next)
      setQuery('')
      setIndex(Math.max(0, banks.findIndex(row => row === selected)))
    }}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-labelledby={id + ' ' + id + '-value'} className="flex w-full justify-start font-normal">
          <Landmark className="size-4 text-muted-foreground" />
          <span id={id + '-value'} className="truncate">{selected?.[0] || value || 'Chọn ngân hàng'}</span>
          <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} aria-label="Chọn ngân hàng"
        className="max-h-[var(--radix-popover-content-available-height)] w-[max(19rem,var(--radix-popover-trigger-width))] max-w-[calc(100vw-24px)] gap-1 p-1.5">
        <div className="relative">
          <Search aria-hidden className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" />
          <Input role="combobox" aria-label="Tìm ngân hàng" aria-expanded aria-controls={id+'-list'}
            aria-activedescendant={results[index] ? id+'-'+index : undefined} autoComplete="off"
            placeholder="Tìm tên hoặc mã ngân hàng" className="h-9 pl-8" value={query}
            onChange={e => { setQuery(e.target.value); setIndex(0) }}
            onKeyDown={e => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') {
                e.preventDefault()
                const row = results[index]
                if (row) choose(row[0])
              }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                if (results.length) setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length)
              }
            }} />
        </div>
        <div id={id+'-list'} role="listbox" aria-labelledby={id} className="max-h-72 overflow-y-auto overscroll-contain">
          {results.map(([bank,code,name], i) =>
            <button type="button" role="option" tabIndex={-1} id={id+'-'+i} key={bank}
              aria-selected={selected?.[0] === bank}
              ref={el => { if (el && i === index) el.scrollIntoView({block:'nearest'}) }}
              className={'flex w-full items-center gap-2 rounded-lg p-2 text-left hover:bg-accent ' + (index === i ? 'bg-muted' : '')}
              onClick={() => choose(bank)}>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{bank}</span>
                <span className="block truncate text-xs text-muted-foreground">{name}</span>
              </span>
              <span className="text-xs font-medium text-muted-foreground">{code}</span>
              {selected?.[0] === bank && <Check className="size-4 text-emerald-600" />}
            </button>)}
          {!results.length && <p role="status" className="p-3 text-sm text-muted-foreground">Không tìm thấy ngân hàng phù hợp.</p>}
        </div>
      </PopoverContent>
    </Popover>
  </div>
}
