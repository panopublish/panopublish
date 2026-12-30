export function signupSource(entry: string, referrer: string, seconds: number) {
  const url = new URL(entry);
  const param = (name: string) => {
    const value = url.searchParams.get("utm_" + name);
    return value && /^[a-zA-Z0-9._ -]{1,64}$/.test(value) ? value : null;
  };
  const host = referrer ? new URL(referrer).hostname : null;
  const external =
    host &&
    host !== url.hostname &&
    !host.endsWith(".panopublish.com") &&
    host !== "panopublish.com"
      ? host
      : null;
  const landing =
    /^\/(?:[a-z0-9-]+\/?)?$/i.test(url.pathname) && url.pathname.length <= 120
      ? url.pathname
      : null;
  return {
    source: param("source") || external,
    medium: param("medium") || (external ? "referral" : null),
    campaign: param("campaign"),
    referrer: external,
    landing,
    seconds: Math.min(86400, Math.max(0, Math.floor(seconds))),
  };
}
