// Only public football data. Never include account, authentication or prediction-league data.
export const SITE_FILES = [
  "season.json", "cups.json", "predictions.json", "simulation.json", "history.json",
  "squads.json", "market.json", "engine-backtest.json", "tracking.json", "europe.json",
  "prediction-history.json", "daily.json", "international.json", "ratings.json", "stats-current.json",
] as const;
export type SiteFile = typeof SITE_FILES[number];
export type SiteData = Partial<Record<SiteFile, unknown>>;
export type SiteSnapshot = { version: 1; updatedAt: string; data: SiteData };
export type SiteEnvelope = { version: 1; updatedAt: string; payload: string };
export const REQUIRED_FILES = new Set<SiteFile>(["season.json", "cups.json", "predictions.json", "simulation.json", "history.json"]);

const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
export function validSiteFile(name: SiteFile, value: unknown): boolean {
  if (name === "stats-current.json") return Array.isArray(value);
  if (!object(value)) return false;
  switch (name) {
    case "season.json": return Array.isArray(value.fixtures) && value.fixtures.length > 0 && typeof value.updatedAt === "string";
    case "cups.json": return Array.isArray(value.fixtures);
    case "predictions.json": return object(value.predictions) && Object.keys(value.predictions).length > 0;
    case "simulation.json": return object(value.leagues) && Object.keys(value.leagues).length > 0;
    case "history.json": return Array.isArray(value.matches);
    case "squads.json": return object(value.matches);
    case "tracking.json": case "ratings.json": return object(value.leagues);
    case "europe.json": return Array.isArray(value.clubs) && Array.isArray(value.leagues);
    case "daily.json": return object(value.days);
    case "international.json": return Array.isArray(value.games) && Array.isArray(value.ratings);
    case "engine-backtest.json": return object(value.overall) && object(value.byConfidence);
    default: return true;
  }
}
export function validateSiteSnapshot(value: unknown): value is SiteSnapshot {
  if (!object(value) || value.version !== 1 || typeof value.updatedAt !== "string"
    || !Number.isFinite(Date.parse(value.updatedAt)) || !object(value.data)) return false;
  const data = value.data as SiteData;
  return Object.keys(data).every(name => SITE_FILES.includes(name as SiteFile))
    && SITE_FILES.every(name => Object.hasOwn(data, name) ? validSiteFile(name, data[name]) : !REQUIRED_FILES.has(name));
}
