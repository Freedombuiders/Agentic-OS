// 4. Tổng hợp phát hiện: thẻ phỏng vấn theo số khách + bằng chứng theo 10 nhóm.
import { Section } from '../../ui/common'
import { useGrowthDb } from '../../growth-api'
import { EVIDENCE_CATEGORIES } from '../../domain/surveys-data'
import { groupEvidence, tagCounts } from '../../domain/surveys'
import { Tone } from './bits'

export function SynthesisTab() {
  const db = useGrowthDb()
  if (!db) return null
  const ev = db.list('evidence')
  const groups = groupEvidence(ev)
  const ivs = db.list('interview')
  const tags = (key: 'painTags' | 'triggerTags' | 'behaviorTags', title: string) => {
    const t = tagCounts(ivs, key)
    return (
      <Section title={title}>
        {t.length ? (
          <div className="space-y-1">
            {t.map((x) => (
              <div key={x.tag} className="flex items-center justify-between gap-2 text-sm">
                <span>{x.tag}</span>
                <Tone>{x.customers} khách</Tone>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Chưa có thẻ.</p>
        )}
      </Section>
    )
  }
  return (
    <div className="space-y-3">
      <div className="grid gap-3 md:grid-cols-3">
        {tags('painTags', 'Nỗi đau (thẻ phỏng vấn)')}
        {tags('triggerTags', 'Sự kiện kích hoạt')}
        {tags('behaviorTags', 'Hành vi')}
      </div>
      {Object.keys(EVIDENCE_CATEGORIES).map((cat) => {
        const g = groups.find((x) => x.category === cat)
        return (
          <Section key={cat} title={`${EVIDENCE_CATEGORIES[cat]} — ${g ? `${g.customers} khách · ${g.total} bằng chứng (${g.verbatim} nguyên văn)` : 'chưa có'}`}>
            {g ? (
              <ul className="space-y-1.5 text-sm">
                {g.items.slice(0, 12).map((e) => (
                  <li key={e.id}>
                    <Tone tone={e.author === 'khach-noi-nguyen-van' ? 'green' : e.author === 'ai-de-xuat' ? 'amber' : 'blue'}>
                      {e.author === 'khach-noi-nguyen-van' ? 'Nguyên văn' : e.author === 'ai-de-xuat' ? 'AI' : 'Nhận định'}
                    </Tone>{' '}
                    {e.content} <span className="text-xs text-muted-foreground">— {e.customerId} · {e.sourceField}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">Chưa có bằng chứng nhóm này.</p>
            )}
          </Section>
        )
      })}
    </div>
  )
}
