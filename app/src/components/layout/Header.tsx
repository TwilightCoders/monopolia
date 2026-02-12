import type { ReactNode } from "react";

interface Props {
  children?: ReactNode;
}

export default function Header({ children }: Props) {
  return (
    <header className="header">
      <div className="header__left">
        <h1 className="header__title">Monopolia</h1>
      </div>
      <div className="header__right">{children}</div>
    </header>
  );
}
