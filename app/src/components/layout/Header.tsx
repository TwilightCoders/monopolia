import type { ReactNode } from "react";

interface Props {
  onToggleSidebar: () => void;
  children?: ReactNode;
}

export default function Header({ onToggleSidebar, children }: Props) {
  return (
    <header className="header">
      <div className="header__left">
        <button
          className="header__menu-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle sidebar"
        >
          <svg width="18" height="14" viewBox="0 0 18 14" fill="none">
            <path
              d="M1 1h16M1 7h16M1 13h16"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
        <h1 className="header__title">Monopolia</h1>
      </div>
      <div className="header__right">{children}</div>
    </header>
  );
}
