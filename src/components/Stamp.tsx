// The verdict seal: one word, pressed at an angle, in the ink of its verdict.

export type Verdict = "LINKED" | "NOT_LINKED" | "UNCLEAR" | "CHALLENGED" | "UNREAD";

const INK: Record<Verdict, string> = {
  LINKED: "#1e5b3a",
  NOT_LINKED: "#9c2a24",
  CHALLENGED: "#a8761c",
  UNCLEAR: "#4a443a",
  UNREAD: "#7d7466",
};

const WORD: Record<Verdict, string> = {
  LINKED: "Linked",
  NOT_LINKED: "Not linked",
  CHALLENGED: "Challenged",
  UNCLEAR: "Unclear",
  UNREAD: "Unread",
};

export function verdictOf(status: string | null | undefined): Verdict {
  switch (status) {
    case "LINKED":
      return "LINKED";
    case "NOT_LINKED":
      return "NOT_LINKED";
    case "CHALLENGED":
      return "CHALLENGED";
    case "UNCLEAR":
      return "UNCLEAR";
    default:
      return "UNREAD";
  }
}

export default function Stamp({ status, size = "sm" }: { status: string | null | undefined; size?: "sm" | "lg" }) {
  const verdict = verdictOf(status);
  const ink = INK[verdict];
  const large = size === "lg";
  return (
    <span
      key={verdict}
      className="stamp-in inline-flex select-none items-center justify-center whitespace-nowrap border-2 px-2.5 py-[3px] font-mono font-semibold uppercase"
      style={{
        color: ink,
        borderColor: ink,
        outline: `1px solid ${ink}`,
        outlineOffset: "2px",
        transform: "rotate(-5deg)",
        letterSpacing: large ? "0.2em" : "0.14em",
        fontSize: large ? "0.8125rem" : "0.625rem",
        opacity: 0.94,
      }}
    >
      {WORD[verdict]}
    </span>
  );
}
