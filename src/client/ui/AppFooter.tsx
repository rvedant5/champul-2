import { useServerVersion } from "../net/useServerVersion";

export function AppFooter() {
  const version = useServerVersion();
  return (
    <>
      <span>Champul 2.0</span>
      <span className="app-version" data-testid="app-version">{version}</span>
    </>
  );
}
