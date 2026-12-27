export const BASE_VERSION_LABEL = "v2.0";

/** Footer label for the server-reported version ("v2.0 - abc1234"). */
export function formatVersion(version: string | null | undefined): string {
  const trimmed = version?.trim() ?? "";
  return trimmed === "" ? BASE_VERSION_LABEL : `${BASE_VERSION_LABEL} - ${trimmed}`;
}
