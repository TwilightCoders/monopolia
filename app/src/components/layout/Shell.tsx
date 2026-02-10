import type { ReactNode } from "react";

interface Props {
  header: ReactNode;
  sidebar: ReactNode;
  sidebarOpen: boolean;
  children: ReactNode;
  footer: ReactNode;
}

export default function Shell({
  header,
  sidebar,
  sidebarOpen,
  children,
  footer,
}: Props) {
  return (
    <div className="shell">
      {header}
      <div className="shell__body">
        <aside className={`shell__sidebar ${sidebarOpen ? "open" : ""}`}>
          {sidebar}
        </aside>
        <main className="shell__main">{children}</main>
      </div>
      {footer}
    </div>
  );
}
