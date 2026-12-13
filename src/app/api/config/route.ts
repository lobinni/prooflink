// Resolved connection settings for the interface: which contract, from which source, on which network.

import { loadNetworks, resolveConnection, sourceOf } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  Vary: "Origin",
  "Cache-Control": "no-store",
};

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const connection = resolveConnection(query.get("contract"), query.get("network"));
  const networks = loadNetworks().networks.map((n) => ({ key: n.key, label: n.label }));

  return Response.json(
    {
      configured: Boolean(connection.address),
      source: connection.source,
      sourceText: sourceOf[connection.source],
      address: connection.address,
      deployedAt: connection.deployedAt,
      network: {
        key: connection.network.key,
        label: connection.network.label,
        chainId: connection.network.chainId,
        rpc: connection.network.rpc,
        explorer: connection.network.explorer,
        nativeCurrency: connection.network.nativeCurrency,
      },
      launcher: {
        configured: Boolean(connection.launcher.factory),
        chainId: connection.launcher.chainId ?? 0,
        factory: connection.launcher.factory ?? "",
      },
      networks,
      fetchedAt: new Date().toISOString(),
    },
    { headers: CORS },
  );
}
