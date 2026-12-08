// Ô "Tên ứng dụng" ở Settings › Chung. Lưu qua PUT /api/branding (chỉ quản trị), đổi xong cả web thấy ngay.
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { APP_NAME_MAX, DEFAULT_APP_NAME, type Branding } from '@aios/shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { shellI18n } from '@/i18n/shell'
import { api } from '@/lib/api'
import { setAppNameLocal, useAppName } from '@/lib/app-name'

export function AppNameBlock({ isAdmin }: { isAdmin: boolean }) {
  const t = shellI18n.useT()
  const appName = useAppName()
  const [value, setValue] = useState(appName)
  const [saving, setSaving] = useState(false)
  useEffect(() => setValue(appName), [appName])

  async function save(next: string | null) {
    setSaving(true)
    try {
      const b = await api<Branding>('/branding', { method: 'PUT', body: JSON.stringify({ appName: next }) })
      setAppNameLocal(b.appName)
      setValue(b.appName)
      toast.success(t('settings.general.appNameSaved'))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  const dirty = value.trim() !== appName
  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (dirty) void save(value.trim() || null)
      }}
    >
      <Label htmlFor="app-name" className="sr-only">{t('settings.general.appNameTitle')}</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id="app-name"
          className="max-w-sm"
          value={value}
          maxLength={APP_NAME_MAX}
          placeholder={DEFAULT_APP_NAME}
          disabled={!isAdmin || saving}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button type="submit" disabled={!isAdmin || saving || !dirty}>{t('settings.general.appNameSave')}</Button>
        {appName !== DEFAULT_APP_NAME && (
          <Button type="button" variant="outline" disabled={!isAdmin || saving} onClick={() => void save(null)}>
            {t('settings.general.appNameReset')}
          </Button>
        )}
      </div>
      {!isAdmin && <p className="text-xs text-muted-foreground">{t('settings.general.appNameAdminOnly')}</p>}
    </form>
  )
}
