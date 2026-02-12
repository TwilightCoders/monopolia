import type { ReactNode } from "react";

interface Props {
  header: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}

export default function Shell({
  header,
  children,
  footer,
}: Props) {
  return (
    <div className="shell">
      {header}
      <div className="shell__body">
        <main className="shell__main">{children}</main>
      </div>
      {footer}
    </div>
  );
}
