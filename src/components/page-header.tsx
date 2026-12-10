import { SidebarTrigger } from "@/components/ui/sidebar";

// Top of every screen: title on the left, actions (e.g. "Enviar arquivo") on
// the right. The menu button only shows on small screens.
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
    <header className="flex flex-wrap items-center gap-3 border-b bg-background px-6 py-5 md:px-8">
      <SidebarTrigger className="md:hidden" />
      <div className="flex min-w-0 flex-1 items-center gap-3">
        {before}
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </header>
  );
}

export function PageBody({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-col gap-6 px-6 py-6 md:px-8">{children}</div>;
}
