import type { ReactNode } from "react";

/**
 * Landing page: "Why a harness". The ethos in four short points: the model is the same for
 * everyone, the harness is what makes it yours.
 * Rendered inside the landing page's <Section>, which supplies the kicker, title and lede.
 */
export function WhyHarness() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Point icon={<SparkIcon />} title="Same Claude, different results." body="Everyone gets the same model. What you add around it decides how well it works for you.">
        <div className="space-y-2">
          <Row left="Claude alone" right="starts from zero" />
          <Row left="Claude + your harness" right="works your way" brand />
        </div>
      </Point>

      <Point icon={<ClockIcon />} title="Don't rebuild it every time." body="Your setup is hours of tuning. Save it once and reuse it in every project.">
        <div className="flex flex-wrap gap-2">
          {["project-1", "project-2", "project-3"].map((p) => (
            <span key={p} className="ds-chip ds-chip-ok">
              <span className="ds-dot" /> {p}
            </span>
          ))}
        </div>
      </Point>

      <Point icon={<ShieldIcon />} title="Safety isn't optional." body="Safety rules block risky actions, like reading your password file. They always come along, so a new harness is never less safe.">
        <div className="flex flex-wrap gap-2">
          <span className="ds-chip ds-chip-danger">never read .env</span>
          <span className="ds-chip">always kept</span>
        </div>
      </Point>

      <Point icon={<ShareIcon />} title="Share what works." body="Borrow the parts that work for others, and pass on the parts that work for you.">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ds-chip">their skills</span>
          <span className="text-ink-3" aria-hidden>
            +
          </span>
          <span className="ds-chip ds-chip-accent">your rules</span>
        </div>
      </Point>
    </ul>
  );
}

function Point({ icon, title, body, children }: { icon: ReactNode; title: string; body: string; children: ReactNode }) {
  return (
    <li className="ds-glow ds-lift relative flex flex-col overflow-hidden p-6 sm:p-7">
      <span className="relative grid h-11 w-11 place-items-center rounded-ds-md border border-hairline bg-sunken text-ink">{icon}</span>
      <h3 className="ds-h3 relative mt-5">{title}</h3>
      <p className="ds-small relative mt-2 flex-1">{body}</p>
      <div className="relative mt-5">{children}</div>
    </li>
  );
}

function Row({ left, right, brand }: { left: string; right: string; brand?: boolean }) {
  return (
    <div className={`rounded-ds-md border px-3 py-2 text-[13px] leading-[1.4] ${brand ? "border-accent/40 bg-accent-soft" : "border-hairline bg-sunken"}`}>
      <p className="font-semibold text-ink">{left}</p>
      <p className={brand ? "font-medium text-ink" : "text-ink-2"}>{right}</p>
    </div>
  );
}

const ic = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
const SparkIcon = () => (
  <svg {...ic}>
    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6.3 6.3l2.8 2.8M14.9 14.9l2.8 2.8M6.3 17.7l2.8-2.8M14.9 9.1l2.8-2.8" />
  </svg>
);
const ClockIcon = () => (
  <svg {...ic}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </svg>
);
const ShieldIcon = () => (
  <svg {...ic}>
    <path d="M12 3 5 6v6c0 4 3 7.5 7 9 4-1.5 7-5 7-9V6l-7-3Z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
);
const ShareIcon = () => (
  <svg {...ic}>
    <circle cx="6" cy="12" r="2.5" />
    <circle cx="18" cy="6" r="2.5" />
    <circle cx="18" cy="18" r="2.5" />
    <path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6" />
  </svg>
);
