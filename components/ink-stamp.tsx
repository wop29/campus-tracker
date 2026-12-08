import { cityStampSrc, type CityStamp } from '@/lib/art';
import { cn } from '@/lib/utils';

/**
 * A passport stamp drawn in one ink colour. The stamp files are black ink on a transparent background,
 * so they are used as a mask and filled with any colour: grey while preparing, green once sent, gold for an admit.
 */
export function InkStamp({ stamp, size, color, rotate = 0, label, press, className }: {
  stamp: CityStamp; size: number; color: string; rotate?: number; label?: string; press?: boolean; className?: string;
}) {
  const url = `url(${cityStampSrc(stamp)})`;
  return (
    <span role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}
      className={cn('inline-block shrink-0', press && 'stamp-press', className)}
      style={{
        width: size, height: size, backgroundColor: color, ['--r' as string]: `${rotate}deg`, transform: `rotate(${rotate}deg)`,
        WebkitMaskImage: url, maskImage: url, WebkitMaskSize: 'contain', maskSize: 'contain', WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat',
        WebkitMaskPosition: 'center', maskPosition: 'center',
      }} />
  );
}
