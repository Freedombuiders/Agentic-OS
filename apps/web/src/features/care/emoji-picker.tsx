import { useState } from 'react'
import { Smile } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

const GROUPS = [
  { icon: '😀', label: 'Cảm xúc', list: '😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😋 😛 😜 🤪 😝 🤗 🤭 🤫 🤔 🤐 😐 😑 😶 😏 😒 🙄 😬 😌 😔 😪 😴 😷 🤒 🥵 🥶 😵 🤯 🥳 😎 🤓 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 😤 😡 😠 🤬' },
  { icon: '👍', label: 'Cử chỉ', list: '👍 👎 👌 🤌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👋 🤚 🖐️ ✋ 👏 🙌 👐 🤲 🤝 🙏 💪 ✍️ 💅 🫶 👀 🙋 🙆 🙅 🤷 🤦 🙇 💁' },
  { icon: '❤️', label: 'Trái tim', list: '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✨ ⭐ 🌟 🔥 💥 🎉 🎊 🎁 🏆 🥇' },
  { icon: '🌸', label: 'Thiên nhiên', list: '🌸 🌹 🌺 🌻 🌼 🌷 🌱 🌿 🍀 🍁 🌈 ☀️ 🌤️ ⛅ 🌧️ ⛈️ ❄️ 🌊 🐶 🐱 🐰 🐻 🐼 🐨 🐯 🦁 🐷 🐸 🐵 🐔 🐧 🦋' },
  { icon: '☕', label: 'Đồ ăn', list: '☕ 🍵 🧋 🥤 🍺 🍻 🥂 🍷 🍰 🎂 🧁 🍩 🍪 🍫 🍬 🍭 🍎 🍊 🍋 🍉 🍇 🍓 🥭 🍍 🥥 🍜 🍲 🍛 🍣 🍱 🥟 🍕 🍔 🍟' },
  { icon: '📦', label: 'Đồ vật', list: '📦 🛒 💰 💵 💳 🧾 📱 💻 📞 📩 📧 📌 📍 📅 ⏰ ⌛ 🔔 📢 ✅ ☑️ ❌ ⚠️ ❓ ❗ 🆗 🆕 🆓 🔝 🚚 🏠 🏢 🚗 ✈️' },
].map((g) => ({ ...g, items: g.list.split(' ') }))

/** Bảng emoji: bấm chọn không đóng (chọn nhiều liên tiếp như Zalo). */
export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const [group, setGroup] = useState(0)
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label="Biểu tượng cảm xúc"
          title="Biểu tượng cảm xúc"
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
              key={g.label}
              type="button"
              title={g.label}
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
