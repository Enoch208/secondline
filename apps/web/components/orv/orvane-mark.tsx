export function SecondlineMark({ size = 24, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden className={className}>
      <path d="M4 8 H20" stroke="var(--orv-accent-brand)" strokeWidth={3} strokeLinecap="round" />
      <path d="M4 16 H13.5" stroke="var(--orv-accent-brand)" strokeWidth={3} strokeLinecap="round" />
      <circle cx="19" cy="16" r="2" fill="var(--orv-accent-sheen)" />
    </svg>
  );
}

export function SecondlineWordmark({ className }: { className?: string }) {
  return (
    <span className={className}>
      <span className="inline-flex items-center gap-2">
        <SecondlineMark size={24} />
        <span className="t-wordmark">secondline</span>
      </span>
    </span>
  );
}

export const OrvaneMark = SecondlineMark;
export const OrvaneWordmark = SecondlineWordmark;
