import type { ReactNode } from "react";

interface Props {
  children: ReactNode;
}

export default function Sidebar({ children }: Props) {
  return (
    <nav className="sidebar">
      <div className="sidebar__content">{children}</div>
    </nav>
  );
}
