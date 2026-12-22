const DEVICE_NAMES: Record<string, string> = {
  desktop: "Desktop",
  mobile: "Mobile",
  tablet: "Tablet",
  unknown: "Unknown"
};

const BROWSER_NAMES: Record<string, string> = {
  chrome: "Chrome",
  safari: "Safari",
  firefox: "Firefox",
  edge: "Edge",
  opera: "Opera",
  samsung: "Samsung Internet",
  other: "Other",
  unknown: "Unknown"
};

export function trafficDeviceName(device: string | null | undefined): string {
  const key = (device || "").trim().toLowerCase();
  return DEVICE_NAMES[key] ?? "Unknown";
}

export function trafficBrowserName(browser: string | null | undefined): string {
  const key = (browser || "").trim().toLowerCase();
  return BROWSER_NAMES[key] ?? "Unknown";
}
