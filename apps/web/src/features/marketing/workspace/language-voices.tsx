// Giọng theo ngôn ngữ video: mỗi nhân vật chọn một giọng cho tiếng Việt, một giọng cho tiếng Anh.
// Video chọn ngôn ngữ thì AIOS tự lấy đúng giọng (apps/server/src/marketing/workspace/video.ts).
import { useState } from 'react'
import { Link } from 'react-router'
import { Languages, Plus } from 'lucide-react'
import { VOICE_LANGUAGES, voiceLang, type MarketingPersona, type PersonaVoice, type VoiceLanguage } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { marketingI18n } from '@/i18n/marketing'
import { Field, SelectField, fmtVoice } from './fields'
import { slug } from './workspace-api'

const LANG_KEYS: Record<VoiceLanguage, 'persona.lang.vi' | 'persona.lang.en'> = { vi: 'persona.lang.vi', en: 'persona.lang.en' }

export function LanguageVoices({ persona: p, saving, onSave }: { persona: MarketingPersona; saving: boolean; onSave: (next: MarketingPersona) => void }) {
  const t = marketingI18n.useT()
  const [elId, setElId] = useState('')
  const [elName, setElName] = useState('')
  const [elLang, setElLang] = useState<VoiceLanguage>('en')
  const byLang = p.voiceByLang ?? { vi: null, en: null }

  // Giọng đang dùng cho từng ngôn ngữ (theo đúng thứ tự server chọn) để hiện "tự chọn: …".
  const autoFor = (lang: VoiceLanguage) => p.voices.find((v) => voiceLang(v.language) === lang)

  function addElevenLabs() {
    const voiceId = elId.trim()
    if (!voiceId) return
    const existing = p.voices.find((v) => v.provider === 'elevenlabs' && v.voiceId === voiceId)
    const entry: PersonaVoice = existing ?? {
      id: slug(`${p.id}-el-${elLang}-${voiceId}`).slice(0, 60),
      name: elName.trim() || `${p.name} · ${t(LANG_KEYS[elLang])}`,
      provider: 'elevenlabs',
      voiceId,
      language: elLang,
      pronunciation: '',
    }
    const voices = existing ? p.voices : [...p.voices, entry]
    onSave({ ...p, voices, defaultVoiceId: p.defaultVoiceId ?? entry.id, voiceByLang: { ...byLang, [elLang]: entry.id } })
    setElId('')
    setElName('')
  }

  return (
    <div className="space-y-3 rounded-lg border bg-card p-3.5">
      <div className="flex items-center gap-2">
        <Languages className="size-4 text-muted-foreground" aria-hidden />
        <span className="text-sm font-semibold">{t('persona.lang.title')}</span>
      </div>
      <p className="text-xs leading-relaxed text-muted-foreground">{t('persona.lang.hint')}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {VOICE_LANGUAGES.map((lang) => {
          const auto = autoFor(lang)
          return (
            <SelectField
              key={lang}
              label={t(LANG_KEYS[lang])}
              value={byLang[lang] ?? ''}
              disabled={saving}
              onChange={(id) => onSave({ ...p, voiceByLang: { ...byLang, [lang]: id || null } })}
            >
              <option value="">{auto ? t('persona.lang.auto', { voice: fmtVoice(auto) }) : t('persona.lang.none')}</option>
              {p.voices.map((v) => <option key={v.id} value={v.id}>{fmtVoice(v)} · {v.language || '?'}</option>)}
            </SelectField>
          )
        })}
      </div>

      <form
        className="grid gap-3 border-t pt-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_140px_auto] sm:items-end"
        onSubmit={(e) => { e.preventDefault(); addElevenLabs() }}
      >
        <Field label={t('persona.lang.elId')} value={elId} onChange={setElId} placeholder="PzuBz8h2SxBvQ7lnUC44" />
        <Field label={t('persona.lang.elName')} value={elName} onChange={setElName} placeholder={`${p.name} · ${t(LANG_KEYS[elLang])}`} />
        <SelectField label={t('persona.lang.elLang')} value={elLang} onChange={(v) => setElLang(v as VoiceLanguage)}>
          {VOICE_LANGUAGES.map((l) => <option key={l} value={l}>{t(LANG_KEYS[l])}</option>)}
        </SelectField>
        <Button type="submit" variant="outline" disabled={saving || !elId.trim()}><Plus aria-hidden />{t('persona.lang.elAdd')}</Button>
      </form>
      <p className="text-xs leading-relaxed text-muted-foreground">
        {t('persona.lang.elNote')} <Link className="underline underline-offset-2" to="/connections">{t('persona.lang.elConnections')}</Link>
      </p>
    </div>
  )
}
