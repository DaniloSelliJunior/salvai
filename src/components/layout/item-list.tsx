// A list of simple rows in a stepped card, like the material list: icon in a
// square, title, a line of details and, at the end, actions (edit, remove).

export function ItemList({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <ul aria-label={label} className="overflow-hidden rounded-[20px] border-2 border-b-[5px] border-border">
      {children}
    </ul>
  );
}

export function ItemRow({
  icon,
  title,
  details,
  action,
}: {
  icon: React.ReactNode;
  title: React.ReactNode;
  details?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-4 border-b-2 border-border py-3 pr-3 pl-5 last:border-b-0">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-[12px] bg-muted text-muted-foreground [&_svg]:size-5">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold">{title}</span>
        {details && <span className="block text-sm text-muted-foreground tabular-nums">{details}</span>}
      </span>
      {action}
    </li>
  );
}

// The buttons at the end of a row (edit, remove), side by side.
export function RowActions({ children }: { children: React.ReactNode }) {
  return <span className="flex shrink-0 items-center">{children}</span>;
}
