import { useMemo, useState } from 'react'
import { Check, Monitor, Moon, RotateCcw, Search, Shuffle, Sun } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  DEFAULT_MODE,
  DEFAULT_PRESET_ID,
  TWEAKCN_PRESET_LIST,
  getPresetVars,
  resetTheme,
  setThemeMode,
  setThemePreset,
  useTheme,
  type ThemeMode,
} from '@/lib/theme'
import { TWEAKCN_PRESETS } from '@/lib/tweakcn-presets'
import { cn } from '@/lib/utils'

const MODES: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Sáng', icon: Sun },
  { value: 'dark', label: 'Tối', icon: Moon },
  { value: 'system', label: 'Hệ thống', icon: Monitor },
]

export function ThemeCard() {
  const { preset, mode, resolvedMode } = useTheme()
  const [query, setQuery] = useState('')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return TWEAKCN_PRESET_LIST
    return TWEAKCN_PRESET_LIST.filter(
      ({ id, preset: p }) => p.label.toLowerCase().includes(q) || id.toLowerCase().includes(q),
    )
  }, [query])

  const activeLabel = TWEAKCN_PRESETS[preset]?.label ?? preset
  const isDefault = preset === DEFAULT_PRESET_ID && mode === DEFAULT_MODE

  const pickRandom = () => {
    const others = TWEAKCN_PRESET_LIST.filter((e) => e.id !== preset)
    const next = others[Math.floor(Math.random() * others.length)]
    if (next) setThemePreset(next.id)
  }

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Giao diện & Theme</CardTitle>
            <Badge variant="secondary">{activeLabel}</Badge>
          </div>
          <CardDescription>
            {TWEAKCN_PRESET_LIST.length} bộ màu từ tweakcn — áp dụng ngay và lưu trên trình duyệt này.
          </CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ToggleGroup
            type="single"
            variant="outline"
            value={mode}
            onValueChange={(v) => { if (v === 'light' || v === 'dark' || v === 'system') setThemeMode(v) }}
            aria-label="Chế độ sáng tối"
          >
            {MODES.map(({ value, label, icon: Icon }) => (
              <ToggleGroupItem key={value} value={value} className="h-8 gap-1.5 px-2.5 text-xs">
                <Icon className="size-3.5" aria-hidden />
                {label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Button type="button" variant="outline" size="sm" className="h-8" onClick={pickRandom}>
            <Shuffle className="size-3.5" aria-hidden />
            Ngẫu nhiên
          </Button>
          <Button type="button" variant="ghost" size="sm" className="h-8" disabled={isDefault} onClick={resetTheme}>
            <RotateCcw className="size-3.5" aria-hidden />
            Mặc định
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="relative max-w-xs">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Tìm trong ${TWEAKCN_PRESET_LIST.length} theme…`}
            aria-label="Tìm theme"
            className="pl-8"
          />
        </div>
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Không tìm thấy theme khớp “{query}”.</p>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
            {filtered.map(({ id, preset: p }) => {
              const active = id === preset
              const v = getPresetVars(id, resolvedMode)
              const radius = v.radius || '0.5rem'
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setThemePreset(id)}
                  className={cn(
                    'group flex flex-col gap-2 rounded-lg border p-2 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    active
                      ? 'border-primary bg-accent/40 ring-2 ring-primary/30'
                      : 'border-border hover:border-foreground/30 hover:bg-muted/40',
                  )}
                >
                  {/* Xem trước bảng màu & bo góc của theme theo chế độ sáng/tối hiện tại */}
                  <div
                    className="flex h-12 w-full overflow-hidden border"
                    style={{
                      backgroundColor: v.background,
                      borderColor: v.border,
                      borderRadius: `min(${radius}, 0.5rem)`,
                    }}
                  >
                    <div
                      className="flex w-7 shrink-0 flex-col gap-1 border-r p-1.5"
                      style={{ backgroundColor: v.sidebar || v.muted, borderColor: v['sidebar-border'] || v.border }}
                    >
                      <span className="h-1.5 w-full rounded-xs" style={{ backgroundColor: v['sidebar-primary'] || v.primary }} />
                      <span className="h-1 w-3/4 rounded-xs opacity-50" style={{ backgroundColor: v['sidebar-foreground'] || v.foreground }} />
                      <span className="h-1 w-1/2 rounded-xs opacity-35" style={{ backgroundColor: v['sidebar-foreground'] || v.foreground }} />
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-between p-1.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="h-1.5 w-10 rounded-xs opacity-80" style={{ backgroundColor: v.foreground }} />
                        <span className="h-2.5 w-5 rounded-xs" style={{ backgroundColor: v.primary, borderRadius: `min(${radius}, 0.25rem)` }} />
                      </div>
                      <div
                        className="flex items-center gap-1 border px-1.5 py-1"
                        style={{
                          backgroundColor: v.card,
                          borderColor: v.border,
                          borderRadius: `min(${radius}, 0.3rem)`,
                        }}
                      >
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: v.primary }} />
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: v.secondary }} />
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: v.accent }} />
                        <span className="size-2.5 rounded-full" style={{ backgroundColor: v.destructive }} />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1 px-0.5">
                    <span className="truncate text-xs font-medium">{p.label}</span>
                    {active ? <Check className="size-3.5 shrink-0 text-primary" aria-hidden /> : null}
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
