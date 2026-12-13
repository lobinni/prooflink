// Tops an address up so a transaction always has GEN for its fees, and reports the balance it has.
//
// Every write on these networks carries a fee distribution; an address without GEN fails before consensus, which
// looks like a broken contract rather than an empty wallet. This route removes that failure for testnets that run
// a faucet.

import { networkFor } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const NO_STORE = { "Access-Control-Allow-Origin": "*", Vary: "Origin", "Cache-Control": "no-store" };
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

const TOP_UP = 1e18; // 1 GEN
const FLOOR = 0.05e18; // below this a transaction may not have enough for its fees
const AGAIN_MS = 10 * 60 * 1000;

const lastTopUp = new Map<string, number>();

async function call(rpc: string, method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(rpc, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
  });
  const body = await res.json();
  if (body.error) throw new Error(String(body.error.message ?? method));
  return body.result;
}

export async function POST(request: Request) {
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "The request body must be JSON." }, { status: 400, headers: NO_STORE });
  }

  const address = String(body.address ?? "");
  if (!ADDRESS.test(address)) {
    return Response.json({ error: "That is not an address: it needs 0x and 40 hexadecimal digits." }, { status: 400, headers: NO_STORE });
  }
  const networkKey = typeof body.network === "string" ? body.network : null;
  const network = networkFor(networkKey);
  if (!network?.rpc) {
    return Response.json({ error: "This network has no endpoint configured." }, { status: 503, headers: NO_STORE });
  }

  try {
    const before = BigInt(String(await call(network.rpc, "eth_getBalance", [address, "latest"]) ?? "0x0"));
    let funded = false;
    const since = Date.now() - (lastTopUp.get(address.toLowerCase()) ?? 0);
    if (before < BigInt(FLOOR) && network.faucet && since > AGAIN_MS) {
      await call(network.rpc, network.faucet, [address, TOP_UP]);
      lastTopUp.set(address.toLowerCase(), Date.now());
      funded = true;
    }
    await new Promise((r) => setTimeout(r, 2500));
    const after = BigInt(String(await call(network.rpc, "eth_getBalance", [address, "latest"]) ?? "0x0"));
    return Response.json(
      {
        address,
        balance: after.toString(),
        funded,
        enough: after >= BigInt(FLOOR),
        network: network.key,
        note:
          after >= BigInt(FLOOR)
            ? "This address can pay for a transaction."
            : network.faucet
              ? "The faucet did not answer yet; try again in a moment."
              : `This network has no faucet: send test GEN to ${address} yourself.`,
      },
      { headers: NO_STORE },
    );
  } catch (err) {
    return Response.json({ error: String((err as Error)?.message || err) }, { status: 503, headers: NO_STORE });
  }
}
