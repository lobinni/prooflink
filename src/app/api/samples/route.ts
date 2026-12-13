// The boards a visitor can load into the empty fields of a form: sample inputs, never sample results.
//
// Placeholders are replaced with the active deployment, and when a launcher is configured the newest real launch
// is read from the chain and written into its board, so loading a sample always fills the form with live values.

import boardsFile from "../../../../samples/boards.json";
import { resolveConnection } from "@/lib/config";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const CORS = { "Access-Control-Allow-Origin": "*", Vary: "Origin", "Cache-Control": "public, s-maxage=30" };

type Board = {
  id: string;
  title: string;
  summary: string;
  fields: { token: string; block: number | string; page: string; amount: string };
  expected: string;
  discovered?: boolean;
};

function fill(template: string, values: Record<string, string>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.split(`{{${key}}}`).join(value), template);
}

/** The newest launch the configured launcher has emitted, when there is one. */
async function newestLaunch(connection: ReturnType<typeof resolveConnection>): Promise<Partial<Board["fields"]> | null> {
  const { factory, topic, rpc } = connection.launcher;
  if (!rpc || !/^0x[0-9a-fA-F]{40}$/.test(factory ?? "") || !/^0x[0-9a-f]{64}$/.test(topic ?? "")) return null;
  try {
    const head = await fetch(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_blockNumber", params: [] }),
    }).then((r) => r.json());
    const latest = parseInt(String(head.result ?? "0x0"), 16);
    if (!Number.isFinite(latest)) return null;
    const from = Math.max(0, latest - 20000);
    const logs = await fetch(rpc, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "eth_getLogs",
        params: [{ address: factory, fromBlock: `0x${from.toString(16)}`, toBlock: "latest", topics: [topic] }],
      }),
    }).then((r) => r.json());
    const list = Array.isArray(logs.result) ? logs.result : [];
    const last = list[list.length - 1];
    if (!last) return null;
    const token = `0x${String(last.topics?.[1] ?? "").slice(-40)}`;
    const block = parseInt(String(last.blockNumber ?? "0x0"), 16);
    if (!/^0x[0-9a-f]{40}$/.test(token) || !Number.isFinite(block)) return null;
    return { token, block };
  } catch {
    return null;
  }
}

export async function GET() {
  const connection = resolveConnection();
  if (!connection.address) {
    return Response.json(
      { error: "No contract address is configured yet, so there is nothing to load a sample into." },
      { status: 503, headers: { ...CORS, "Cache-Control": "no-store" } },
    );
  }

  const values = {
    contract: connection.address,
    explorer: connection.network.explorer,
    network: connection.network.label,
  };

  const boards = ((boardsFile as { boards?: Board[] }).boards ?? []).map((board) => ({ ...board }));

  const filled = boards.map((board) => ({
    ...board,
    fields: {
      token: fill(String(board.fields?.token ?? ""), values),
      block: board.fields?.block ?? 0,
      page: fill(String(board.fields?.page ?? ""), values),
      amount: String(board.fields?.amount ?? ""),
    },
  }));

  const live = await newestLaunch(connection);
  const withLive = filled.map((board) =>
    board.id === "live-launch" && live
      ? { ...board, discovered: true, fields: { ...board.fields, ...live } }
      : board,
  );

  return Response.json(
    {
      contract: connection.address,
      network: { key: connection.network.key, label: connection.network.label, explorer: connection.network.explorer },
      launcherConfigured: Boolean(connection.launcher.factory),
      boards: withLive,
      fetchedAt: new Date().toISOString(),
    },
    { headers: CORS },
  );
}
