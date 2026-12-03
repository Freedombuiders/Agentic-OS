import { useState } from 'react'
import { Smile } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { careI18n } from '@/i18n/care'

const GROUPS = [
  { icon: '😀', labelKey: 'emoji.group.emotions' as const, list: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤗 🤭 🤫 🤔 🤐 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🥵 🥶 😵 🤯 🥳 😎 🤓 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 😤 😡 😠 🤬' },
  { icon: '👍', labelKey: 'emoji.group.gestures' as const, list: '👍 👎 👌 🤌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👋 🤚 🖐️ ✋ 👏 🙌 👐 🤲 🤝 🙏 💪 ✍️ 💅 🫶 👀 🙋 🙆 🙅 🤷 🤦 🙇 💁' },
  { icon: '❤️', labelKey: 'emoji.group.hearts' as const, list: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✨ ⭐ 🌟 🔥 💥 🎉 🎊 🎁 🏆 🥇' },
  { icon: '🌸', labelKey: 'emoji.group.nature' as const, list: '🌸 🌹 🌺 🌻 🌼 🌷 🌱 🌿 🍀 🍁 🌈 ☀️ 🌤️ ⛅ 🌧️ ⛈️ ❄️ 🌊 🐶 🐱 🐰 🐻 🐼 🐨 🐯 🦁 🐷 🐸 🐵 🐔 🐧 🦋' },
  { icon: '☕', labelKey: 'emoji.group.food' as const, list: '☕ 🍵 🧋 🥤 🍺 🍻 🥂 🍷 🍰 🎂 🧁 🍩 🍪 🍫 🍬 🍭 🍎 🍊 🍋 🍉 🍇 🍓 🥭 🍍 🥥 🍜 🍲 🍛 🍣 🍱 🥟 🍕 🍔 🍟' },
  { icon: '📦', labelKey: 'emoji.group.objects' as const, list: '📦 🛒 💰 💵 💳 🧾 📱 💻 📞 📩 📧 📌 📍 📅 ⏰ ⌛ 🔔 📢 ✅ ☑️ ❌ ⚠️ ❓ ❗ 🆗 🆕 🆓 🔝 🚚 🏠 🏢 🚗 ✈️' },
].map((g) => ({ ...g, items: g.list.split(' ') }))

/** Bảng emoji: bấm chọn không đóng (chọn nhiều liên tiếp như Zalo). */
export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const t = careI18n.useT()
  const [group, setGroup] = useState(0)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={t('emoji.label')}
          title={t('emoji.label')}
          className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-zalo disabled:opacity-40"
        >
          <Smile className="size-5" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" className="w-80 p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="grid max-h-64 grid-cols-8 gap-0.5 overflow-y-auto p-2">
          {GROUPS[group].items.map((e) => (
            <button
              key={e}
              type="button"
              className="flex aspect-square items-center justify-center rounded-md text-[22px] leading-none transition-transform hover:scale-110 hover:bg-muted"
              onClick={() => onPick(e)}
            >
              {e}
            </button>
          ))}
        </div>
        <div className="flex border-t p-1">
          {GROUPS.map((g, i) => (
            <button
              key={g.labelKey}
              type="button"
              title={t(g.labelKey)}
              onClick={() => setGroup(i)}
              className={cn('flex-1 rounded-md py-1 text-lg hover:bg-muted', i === group && 'bg-zalo-soft')}
            >
              {g.icon}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
