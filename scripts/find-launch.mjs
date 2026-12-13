// Scans a block range for real launches on the configured launcher and prints the values a live check needs:
// token address, launch block, launch wallet and the metadata the launch points at.
//
//   node scripts/find-launch.mjs [--network studio] [--from 0] [--to latest] [--limit 5]

import { arg, resolveNetwork } from "./config.mjs";
import { rpc } from "./studio.mjs";

const asNumber = (value) => (Number.isFinite(Number(value)) ? Number(value) : 0);

async function main() {
  const net = resolveNetwork(arg("network"));
  const launcher = { ...net.launcher, ...(net.deployed?.launcher || {}) };
  if (!/^0x[0-9a-fA-F]{40}$/.test(launcher.factory || "")) {
    throw new Error("no launcher factory is configured for this network: set it in deployments/networks.json");
  }
  if (!/^0x[0-9a-f]{64}$/.test(launcher.topic || "")) {
    throw new Error("no launch event topic is configured for this network: set it in deployments/networks.json");
  }

  const latestHex = await rpc(net, "eth_blockNumber", []);
  const latest = parseInt(latestHex, 16);
  const from = Math.max(0, asNumber(arg("from", String(Math.max(0, latest - 5000)))));
  const to = arg("to", "latest") === "latest" ? latest : asNumber(arg("to"));
  const limit = Math.max(1, asNumber(arg("limit", "5")));

  console.log(`scanning ${net.label} blocks ${from}..${to} for launches from ${launcher.factory}`);

  const logs = await rpc(net, "eth_getLogs", [{
    address: launcher.factory,
    fromBlock: `0x${from.toString(16)}`,
    toBlock: `0x${to.toString(16)}`,
    topics: [launcher.topic],
  }]);

  if (!Array.isArray(logs) || logs.length === 0) {
    console.log("no launches in that range: widen --from, or check the factory and topic");
    return;
  }

  console.log(`${logs.length} launch log(s); the newest ${Math.min(limit, logs.length)}:`);
  for (const log of logs.slice(-limit).reverse()) {
    const token = `0x${String(log.topics?.[1] || "").slice(-40)}`;
    const creator = `0x${String(log.topics?.[2] || "").slice(-40)}`;
    const configId = BigInt(log.topics?.[3] || "0x0").toString();
    const offset = parseInt(String(log.data || "0x").slice(2, 66), 16);
    const length = parseInt(String(log.data || "0x").slice(2 + offset * 2, 2 + offset * 2 + 64), 16);
    const bytes = String(log.data || "0x").slice(2 + offset * 2 + 64, 2 + offset * 2 + 64 + length * 2);
    let metadataURI = "";
    try {
      metadataURI = Buffer.from(bytes, "hex").toString("utf8");
    } catch {}
    console.log(`  token   ${token}`);
    console.log(`  block   ${parseInt(log.blockNumber, 16)}`);
    console.log(`  creator ${creator}`);
    console.log(`  config  ${configId}`);
    console.log(`  metadata ${metadataURI.slice(0, 160)}${metadataURI.length > 160 ? "..." : ""}`);
    console.log("");
  }
  console.log("use the token, block and the website inside the metadata for a live check:");
  console.log("  node scripts/live-run.mjs check --token <token> --block <block> --page https://the-site.example/page");
}

main().catch((err) => {
  console.error(String(err?.message || err));
  process.exit(1);
});
