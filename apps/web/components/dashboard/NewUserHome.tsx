import Link from "next/link";
import { Icon, type IconName } from "@/components/layout/icons";
import { Logomark } from "@/components/layout/Logo";

const AFTER_UPLOAD: { icon: IconName; title: string; description: string }[] = [
  {
    icon: "health",
    title: "Results by health area",
    description: "Each test is grouped by area, with anything outside its reference range pointed out.",
  },
  {
    icon: "timeline",
    title: "A timeline of your health",
    description: "See your reports by date and follow how your results change.",
  },
  {
    icon: "share",
    title: "Sharing you control",
    description: "Share your health information only when you decide to.",
  },
];

/** Home for someone who has not uploaded a report yet. */
export function NewUserHome({ healthyId }: { healthyId: string }) {
  return (
    <div>
      <h1 className="font-display text-[2rem] leading-tight font-medium tracking-tight text-[var(--color-text)]">
        Welcome to Healthy
      </h1>
      <p className="mt-1.5 text-sm text-[var(--color-text-muted)]">
        Your reports, results and history in one private place.
      </p>

      <div className="mt-7 grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-2xl border border-[var(--color-border)]/70 bg-[var(--color-surface)] p-6 sm:px-10 sm:py-9">
          <p className="text-[10.5px] font-bold tracking-[0.16em] text-[var(--color-accent)] uppercase">
            Get started
          </p>
          <h2 className="mt-2 font-display text-2xl font-medium text-[var(--color-text)]">
            Add your first report
          </h2>
          <p className="mt-2 max-w-[400px] text-[13.5px] text-[var(--color-text-muted)]">
            Upload a lab report and your results will be organised here, ready to follow over time.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-4">
            <Link
              href="/reports/upload"
              className="inline-flex items-center gap-2 rounded-[10px] bg-[var(--color-brand)] px-6 py-3 text-[13px] font-semibold text-[var(--color-brand-foreground)] transition-colors hover:bg-[var(--color-brand-hover)]"
            >
              <Icon name="reports" width={17} height={17} />
              Upload report
            </Link>
            <span className="text-xs text-[var(--color-text-faint)]">PDF, JPG, PNG, TXT or CSV</span>
          </div>
        </section>

        <section className="flex min-h-[232px] flex-col rounded-2xl bg-[var(--color-brand)] p-7">
          <div className="flex items-center justify-between">
            <p className="text-[10.5px] font-bold tracking-[0.16em] text-[var(--color-accent-bright)] uppercase">
              Healthy ID
            </p>
            <Logomark inverted className="h-7 w-7" />
          </div>
          <p className="mt-auto pt-6 font-display text-[1.7rem] font-medium tracking-[0.07em] text-[var(--color-brand-foreground)]">
            {healthyId}
          </p>
          <div aria-hidden="true" className="mt-4 h-px bg-[var(--color-brand-foreground)]/15" />
          <p className="pt-3.5 text-xs text-[var(--color-brand-foreground)]/65">
            Private by default. Nothing is shared unless you choose.
          </p>
        </section>
      </div>

      <h2 className="mt-11 border-b border-[var(--color-border)] pb-3.5 font-display text-lg font-medium text-[var(--color-text)]">
        After your first report
      </h2>
      <ul className="grid sm:grid-cols-3">
        {AFTER_UPLOAD.map((item) => (
          <li
            key={item.title}
            className="border-[var(--color-border)] pt-6 sm:border-l sm:px-7 sm:first:border-l-0 sm:first:pl-0 sm:last:pr-0"
          >
            <Icon name={item.icon} width={22} height={22} className="text-[var(--color-brand)]" />
            <p className="mt-3.5 text-sm font-semibold text-[var(--color-text)]">{item.title}</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-[var(--color-text-faint)]">{item.description}</p>
          </li>
        ))}
      </ul>

      <p className="mt-10 text-[11px] text-[var(--color-text-faint)]">
        Healthy reflects only what you have uploaded.
      </p>
    </div>
  );
}
