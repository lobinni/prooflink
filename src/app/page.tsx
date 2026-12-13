import ConnectionProvider from "@/components/ConnectionProvider";
import Rail from "@/components/Rail";
import Ledger from "@/components/Ledger";
import ReadingForm from "@/components/ReadingForm";
import Rulings from "@/components/Rulings";
import Account from "@/components/Account";
import Mark from "@/components/Mark";

const DOCUMENTS = [
  {
    title: "Architecture",
    body: "The four layers of the contract, the agreement rule between validators, and how the interface reaches the network.",
  },
  {
    title: "Deployment",
    body: "Deploying, replacing the contract address, adding a network, and the environment variables each route reads.",
  },
  {
    title: "Automated testing",
    body: "The rule tests that run without a chain, the state-machine arithmetic, and the checks that keep addresses out of the code.",
  },
  {
    title: "Live testing",
    body: "A step-by-step run against real launches: reading, bonding, challenging, settling and reconciling the books.",
  },
  {
    title: "HTTP surface",
    body: "What the three routes accept, what they answer, and which errors are ordinary outcomes rather than failures.",
  },
  {
    title: "Live test plan",
    body: "A checklist to copy beside a deployment: every call, its expected answer, the observed one and the transaction.",
  },
];

const STEPS = [
  {
    n: "01",
    title: "The launch says who it is",
    body: "The contract reads the launch log at the block you give it and takes the wallet, the configuration and the claimed channels from there — never from the caller.",
  },
  {
    n: "02",
    title: "The site says which token is theirs",
    body: "Each validator renders one page of the claimed website. If the address is on it, the model judges only the passages around it and answers one word.",
  },
  {
    n: "03",
    title: "The team backs it, anyone can break it",
    body: "The launch wallet bonds credit behind the claim. A challenger stakes a fifth of it, and a second reading two hours later decides who keeps what.",
  },
];

export default function Page() {
  return (
    <ConnectionProvider>
      <Rail />
      {/* Margin, not padding: a padding box would still cover the rail's 300px and swallow every click on it. */}
      <main className="relative z-10 lg:ml-[300px]">
        <header className="relative overflow-hidden border-b border-ink">
          <img
            src="images/ledger-masthead.jpg"
            alt=""
            aria-hidden
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                "linear-gradient(96deg, rgba(243,239,230,0.97) 0%, rgba(243,239,230,0.93) 46%, rgba(243,239,230,0.62) 78%, rgba(243,239,230,0.42) 100%)",
            }}
          />
          <div className="relative px-6 pb-10 pt-14 lg:px-12 lg:pb-12 lg:pt-20">
            <div className="flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-[0.24em] text-graphite">
              <Mark size={20} />
              <span>Verified link registry</span>
              <span className="h-px w-16 bg-rule" />
              <span>GenLayer</span>
            </div>

            <h1 className="mt-8 max-w-[15ch] font-display text-[clamp(2.75rem,7vw,5.75rem)] font-semibold leading-[0.94] tracking-[-0.02em]">
              Is this token really from the team it claims?
            </h1>

            <p className="mt-7 max-w-[58ch] font-sans text-[clamp(1rem,1.25vw,1.125rem)] leading-relaxed text-graphite">
              A launch can name any website, X account or Telegram channel, and wallets show those links as facts.
              ProofLink reads the launch and the page on the other side of it, lets the team put GEN behind the claim,
              and lets anyone take it apart.
            </p>

            <div className="mt-12 grid max-w-4xl gap-0 border-t border-ink sm:grid-cols-3">
              {STEPS.map((step, i) => (
                <div
                  key={step.n}
                  className={`py-5 sm:pr-7 ${i > 0 ? "border-t border-rule sm:border-l sm:border-t-0 sm:pl-7" : ""}`}
                >
                  <div className="font-mono text-[10px] tracking-[0.2em] text-faint">{step.n}</div>
                  <h2 className="mt-2 font-display text-[19px] font-semibold leading-tight">{step.title}</h2>
                  <p className="mt-2 font-sans text-[13.5px] leading-relaxed text-graphite">{step.body}</p>
                </div>
              ))}
            </div>
          </div>
        </header>

        <Ledger />
        <ReadingForm />
        <Rulings />
        <Account />

        <section id="documents" className="scroll-mt-6 border-t border-rule px-6 pb-16 pt-10 lg:px-12">
          <div className="label-rule">05 — Documents</div>
          <div className="mt-5 grid gap-10 lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1fr)]">
            <div>
              <h2 className="max-w-md font-display text-[clamp(1.9rem,3.4vw,2.9rem)] font-semibold leading-[1.06] tracking-tight">
                How the run is documented.
              </h2>
              <p className="mt-4 max-w-md font-sans text-[15px] leading-relaxed text-graphite">
                Six documents sit beside the contract: what the code does, how it is deployed, how it is tested
                without a chain, and how it is tested with one.
              </p>
            </div>
            <ul className="border-t border-ink">
              {DOCUMENTS.map((doc) => (
                <li key={doc.title} className="grid gap-x-6 border-b border-rule-soft py-4 sm:grid-cols-[13rem_minmax(0,1fr)]">
                  <span className="font-display text-[17px] font-semibold">{doc.title}</span>
                  <span className="font-sans text-[14px] leading-relaxed text-graphite">{doc.body}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <footer className="border-t border-ink px-6 py-10 lg:px-12">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <div className="flex items-start gap-3">
              <Mark size={30} className="mt-1 text-ink" />
              <div>
                <div className="font-display text-lg font-semibold">ProofLink</div>
                <p className="mt-1 max-w-md font-sans text-[13.5px] leading-relaxed text-graphite">
                  A link says the launch wallet and the website belong together. It is not a safety rating: a team can
                  link its own token to its own site.
                </p>
              </div>
            </div>
            <div className="max-w-sm font-mono text-[11px] leading-relaxed text-faint">
              Test networks only: nothing recorded here has value. Readings are agreed by validators, not guaranteed
              by an oracle. MIT licence.
            </div>
          </div>
        </footer>
      </main>
    </ConnectionProvider>
  );
}
