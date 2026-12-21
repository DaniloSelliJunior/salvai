import { SidebarTrigger } from "@/components/ui/sidebar";

// Top of every screen: big title on the left, actions (e.g. "Enviar arquivo")
// on the right, on the page background (no bar), as in the approved "Hoje"
// design. The menu button only shows on small screens.
export function PageHeader({
  title,
  description,
  before,
  actions,
}: {
  title: string;
  description?: React.ReactNode;
  before?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-4 px-6 pt-8 md:px-10">
      <SidebarTrigger className="md:hidden" />
      <div className="flex min-w-0 flex-1 items-center gap-4">
        {before}
        <div className="min-w-0">
          <h1 className="text-[28px] leading-tight font-extrabold tracking-tight md:text-[30px]">
            {title}
          </h1>
          {description && <p className="mt-1 text-[15px] text-muted-foreground">{description}</p>}
        </div>
      </div>
      {/* On a phone the buttons go below: next to them the title would be a
          column of single words. */}
      {actions && <div className="flex flex-wrap items-center gap-3 max-sm:w-full">{actions}</div>}
    </header>
  );
}

export function PageBody({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-6 pt-8 pb-14 md:px-10">
      {children}
    </div>
  );
}

// Section title used inside pages ("Disciplinas", "Materiais"), with an
// optional button on the right ("Adicionar horário").
export function SectionTitle({
  children,
  count,
  description,
  icon,
  action,
}: {
  children: React.ReactNode;
  count?: number;
  description?: React.ReactNode;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="grid gap-1">
        <h2 className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
          {icon && (
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-muted text-muted-foreground [&_svg]:size-5">
              {icon}
            </span>
          )}
          {children}
          {count !== undefined && (
            <span className="font-sans text-base font-semibold text-muted-foreground tabular-nums">
              {count}
            </span>
          )}
        </h2>
        {description && (
          <p className={icon ? "pl-[46px] text-[15px] text-muted-foreground" : "text-[15px] text-muted-foreground"}>
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}
