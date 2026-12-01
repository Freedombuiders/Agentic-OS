import { PlannedScreen } from '@/components/planned-screen'

export function ContentPage() {
  return (
    <PlannedScreen
      phase="P5"
      items={[
        'Lịch nội dung',
        'Soạn bài bằng Bot Nội dung (GenBot)',
        'Đăng Facebook Page',
        'Bình luận AI',
        'Học từ bài đã đăng',
      ]}
    />
  )
}
