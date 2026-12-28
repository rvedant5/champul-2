import type { ReactNode } from "react";

interface Props {
  header: ReactNode;
  board: ReactNode;
  panel: ReactNode;
  footer?: ReactNode;
}

export function AppShell({ header, board, panel, footer }: Props) {
  return (
    <div className="app game-screen">
      <header className="app-header">{header}</header>
      <main className="app-main">
        <section className="board-area">{board}</section>
        <aside className="side-panel">{panel}</aside>
      </main>
      {footer ? <footer className="app-footer">{footer}</footer> : null}
    </div>
  );
}
