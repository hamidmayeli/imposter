const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinejoin: 'round' } as const;

export function MaskIcon() {
  return (
    <svg width="64" height="48" viewBox="0 0 64 48" aria-hidden="true" {...stroke}>
      <path d="M4 14Q32 4 60 14Q58 38 44 38Q36 38 32 28Q28 38 20 38Q6 38 4 14Z" fill="#fff" />
      <circle cx="19" cy="22" r="4" fill="currentColor" />
      <circle cx="45" cy="22" r="4" fill="currentColor" />
    </svg>
  );
}

export function BubbleIcon() {
  return (
    <svg width="64" height="48" viewBox="0 0 64 48" aria-hidden="true" {...stroke}>
      <path d="M6 6H58V34H30L18 44V34H6Z" fill="#fff" />
      <path d="M18 20h4M30 20h4M42 20h4" />
    </svg>
  );
}
