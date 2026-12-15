import type { ReactNode } from "react";

interface Props {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}

export function PlaceholderCard({ title, children, action }: Props) {
  return (
    <div className="panel placeholder-card">
      <h2 className="card-title">{title}</h2>
      <div className="card-body">{children}</div>
      {action ? <div className="card-action">{action}</div> : null}
    </div>
  );
}
