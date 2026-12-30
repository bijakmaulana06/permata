/** Menerima tautan tonton, tautan pendek, tautan sematan, atau id polos. */
export function youtubeId(url: string): string | null {
  const isId = (value: string | null | undefined) => (value && /^[\w-]{11}$/.test(value) ? value : null);
  if (!URL.canParse(url)) return isId(url);
  const { hostname, pathname, searchParams } = new URL(url);
  const host = hostname.replace(/^(www|m)\./, "");
  if (host === "youtu.be") return isId(pathname.slice(1));
  if (host !== "youtube.com" && host !== "youtube-nocookie.com") return null;
  return isId(searchParams.get("v")) ?? isId(/^\/(?:embed|shorts|live|v)\/([^/]+)/.exec(pathname)?.[1]);
}
