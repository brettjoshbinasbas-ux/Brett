import { AlertTriangle, Flame, ThumbsUp, TrendingUp } from 'lucide-react';
import type { PaceIndicator, PaceStatus } from '../lib/calculations';

interface PaceBannerProps {
  pace: PaceIndicator;
}

const STATUS_STYLES: Record<
  PaceStatus,
  { container: string; icon: typeof AlertTriangle }
> = {
  'on-track': {
    container: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200',
    icon: ThumbsUp,
  },
  close: {
    container: 'border-amber-500/30 bg-amber-500/10 text-amber-200',
    icon: TrendingUp,
  },
  fast: {
    container: 'border-orange-500/40 bg-orange-500/10 text-orange-200',
    icon: Flame,
  },
  over: {
    container: 'border-rose-500/40 bg-rose-500/10 text-rose-200',
    icon: AlertTriangle,
  },
};

export function PaceBanner({ pace }: PaceBannerProps) {
  const style = STATUS_STYLES[pace.status];
  const Icon = style.icon;

  return (
    <div
      role="status"
      className={`flex items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${style.container}`}
    >
      <Icon className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <p>{pace.message}</p>
    </div>
  );
}
