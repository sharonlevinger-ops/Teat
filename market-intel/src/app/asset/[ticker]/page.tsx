import type { AssetType } from "@/types/assetIntel";
import { AssetDetail } from "@/components/AssetDetail";
import { getAssetMeta, getSectorMeta, sanitizeTicker } from "@/lib/assets";

function resolveType(ticker: string, raw: string | string[] | undefined): AssetType {
  if (raw === "crypto" || raw === "equity" || raw === "sector") return raw;
  if (getSectorMeta(ticker)) return "sector";
  return getAssetMeta(ticker)?.asset_type ?? "crypto";
}

export default async function AssetPage(props: PageProps<"/asset/[ticker]">) {
  const { ticker: rawTicker } = await props.params;
  const sp = await props.searchParams;
  const ticker = sanitizeTicker(decodeURIComponent(rawTicker));
  const type = resolveType(ticker, sp.type);
  const cg = typeof sp.cg === "string" && /^[a-z0-9-]{1,80}$/.test(sp.cg) ? sp.cg : undefined;
  return <AssetDetail key={`${type}:${ticker}`} ticker={ticker} type={type} cg={cg} />;
}
