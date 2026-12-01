import { Link } from 'wouter-preact';

/** The real learning workflow, shared by the two downstream empty states. */
export function DreamLearningSteps({ current }: { current: 'formulas' | 'ideas' }) {
  const steps = [
    ['Theo dõi kênh', '/m/dream'],
    ['Phân tích video', '/m/dream/videos'],
    ['Tạo công thức', '/m/dream/formulas'],
    ['Nhận ý tưởng', '/m/dream/ideas'],
  ];
  return <ol className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-4" aria-label="Các bước học nội dung">
    {steps.map(([label, href], index) => <li key={href} className="flex items-center gap-3 text-sm">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground">{index + 1}</span>
      <Link href={href!} className="text-primary underline-offset-4 hover:underline" aria-current={(current === 'formulas' ? index === 2 : index === 3) ? 'step' : undefined}>{label}</Link>
    </li>)}
  </ol>;
}
