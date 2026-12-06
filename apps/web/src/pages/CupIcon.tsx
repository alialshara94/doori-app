/** Small brand cup (SVG instead of an emoji, so it looks the same on every phone). */
export function CupIcon({ size = '1em' }: { size?: string }) {
  return (
    <svg className="cup" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <path d="M6 12h16v8a8 8 0 0 1-8 8h0a8 8 0 0 1-8-8z" fill="#48C1BE" stroke="#102A43" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M22 14h2.5a3.5 3.5 0 0 1 0 7H22" fill="none" stroke="#102A43" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M11 4.5c-1.4 1.4 1.4 2.6 0 4M16 4.5c-1.4 1.4 1.4 2.6 0 4" fill="none" stroke="#102A43" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
