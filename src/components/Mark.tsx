// The ProofLink mark: an engraved seal ring with a check, over two ledger rules. Drawn, not rendered from a font,
// so it holds at 16px and reverses to a single colour.

export default function Mark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width={size}
      height={size}
      role="img"
      aria-label="ProofLink"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="24" cy="24" r="22.25" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="24" cy="24" r="18.5" stroke="currentColor" strokeWidth="0.75" strokeDasharray="2.4 3.2" />
      <path
        d="M15.5 24.4 L21.4 30.2 L32.6 18.2"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <path d="M9 37.5 H39" stroke="currentColor" strokeWidth="1.25" />
      <path d="M13 41 H35" stroke="currentColor" strokeWidth="0.75" />
      <path d="M9 7 H39" stroke="currentColor" strokeWidth="0.75" />
    </svg>
  );
}
