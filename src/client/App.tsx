import { useEffect, useState } from "react";

type HealthState =
  | { status: "loading" }
  | { status: "ok"; text: string }
  | { status: "error"; message: string };

export function App() {
  const [health, setHealth] = useState<HealthState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;

    fetch("/api/health")
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ${response.statusText}`);
        }
        return response.text();
      })
      .then((text) => {
        if (!cancelled) {
          setHealth({ status: "ok", text });
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          const message = error instanceof Error ? error.message : String(error);
          setHealth({ status: "error", message });
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <main className="page">
      <h1>Champul 2.0 - alive</h1>
      {health.status === "loading" && <p>Checking /api/health...</p>}
      {health.status === "ok" && (
        <p>
          /api/health says: <code>{health.text}</code>
        </p>
      )}
      {health.status === "error" && (
        <p className="error">Health check failed: {health.message}</p>
      )}
    </main>
  );
}
