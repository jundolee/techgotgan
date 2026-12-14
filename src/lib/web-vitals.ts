// Only send fixed page families. Neither the current URL nor navigation entries
// are passed through, even when the browser reports a soft navigation.
const publicRoutes = new Set(["articles", "topics", "technologies", "blogs", "digest", "guides", "cases", "careers", "for-product-teams"]);
const productionHosts = new Set(["www.techgotgan.co.kr", "techgotgan.co.kr"]);

type Metric = {
  name: string;
  value: number;
  rating: string;
  navigationURL?: string;
};

export function vitalEvent(metric: Metric, location: string) {
  if (!["LCP", "CLS", "INP"].includes(metric.name) ||
      !["good", "needs-improvement", "poor"].includes(metric.rating) ||
      !Number.isFinite(metric.value) || metric.value < 0) return;
  let page: URL;
  try {
    const current = new URL(location);
    if (current.protocol !== "https:" || !productionHosts.has(current.host)) return;
    page = new URL(metric.navigationURL || location, current);
    if (page.origin !== current.origin) return;
  } catch {
    return;
  }

  const [, section, child] = page.pathname.split("/");
  if (!section && page.pathname !== "/") return;
  if (section && !publicRoutes.has(section)) return;
  const group = !section ? (page.searchParams.has("q") ? "search" : "home")
    : child ? section + "_detail" : section;

  return {
    send_to: "G-N87SEEKW9Y",
    metric_name: metric.name,
    metric_value: metric.name === "CLS" ? Number(metric.value.toFixed(4)) : Math.round(metric.value),
    metric_rating: metric.rating,
    page_group: group,
    page_location: page.origin + "/" + section,
    page_title: group,
    page_referrer: "",
    non_interaction: true,
  };
}
