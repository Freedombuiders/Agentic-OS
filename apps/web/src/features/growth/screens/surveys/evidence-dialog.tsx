// Hộp "Ghi thành bằng chứng": chọn nhóm phân loại + có phải lời khách nguyên văn không (gE trong plugin).
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { CATEGORY_OPTIONS } from '../../domain/surveys'
import { LabeledField, Pick } from './bits'

export interface EvidenceDraft {
  title: string
  category: string
  verbatim: boolean
  /** Ẩn ô chọn nguyên văn (phỏng vấn đã tách sẵn). */
  fixedVerbatim?: boolean
}

export function EvidenceDialog({ draft, onCancel, onDone }: { draft: EvidenceDraft | null; onCancel: () => void; onDone: (category: string, verbatim: boolean) => void }) {
  return (
    <Dialog open={!!draft} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent>{draft && <Body key={draft.title + draft.category} draft={draft} onCancel={onCancel} onDone={onDone} />}</DialogContent>
    </Dialog>
  )
}

function Body({ draft, onCancel, onDone }: { draft: EvidenceDraft; onCancel: () => void; onDone: (c: string, v: boolean) => void }) {
  const [cat, setCat] = useState(draft.category)
  const [verb, setVerb] = useState(draft.verbatim)
  return (
    <>
      <DialogHeader>
        <DialogTitle>{draft.title}</DialogTitle>
      </DialogHeader>
      <div className="space-y-3">
        <LabeledField label="Nhóm phân loại">
          <Pick value={cat} options={CATEGORY_OPTIONS} onChange={setCat} />
        </LabeledField>
        {!draft.fixedVerbatim && (
          <label className="flex items-start gap-2 text-sm">
            <Checkbox checked={verb} onCheckedChange={(v) => setVerb(!!v)} className="mt-0.5" />
            Đây là lời khách nói NGUYÊN VĂN (bỏ chọn nếu là nhận định của nhân viên)
          </label>
        )}
      </div>
      <DialogFooter>
        <Button variant="ghost" onClick={onCancel}>
          Huỷ
        </Button>
        <Button onClick={() => onDone(cat, verb)}>Tạo bằng chứng</Button>
      </DialogFooter>
    </>
  )
}
