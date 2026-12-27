import { useEffect, useState } from "react";
import { formatVersion } from "../ui/versionLabel";

/** Ask /api/health for the deployed version; a failed check keeps the base label. */
export function useServerVersion(): string {
  const [label, setLabel] = useState(() => formatVersion(null));

  useEffect(() => {
    let alive = true;
    fetch("/api/health")
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`health ${response.status}`))))
      .then((body: { version?: unknown }) => {
        if (alive) setLabel(formatVersion(typeof body.version === "string" ? body.version : null));
      })
      .catch((error) => console.warn("Version check failed.", error));
    return () => {
      alive = false;
    };
  }, []);

  return label;
}
