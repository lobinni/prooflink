// Deploys contracts/proof_link.py to the selected network and records the address in deployments/deployments.json.
//
//   node scripts/deploy.mjs [--network studio] [--launcher-block]
//
// The launcher settings of the chosen network are written into the marked configuration block of the contract
// before it is deployed, so one source serves every network.

import { readFileSync } from "fs";
import { createHash } from "crypto";
import { pathToFileURL } from "url";
import { arg, recordDeployment, writeJson } from "./config.mjs";
import { account, balance, client, fund, network, sentHash } from "./studio.mjs";

const CONFIG_START = "# @config:start";
const CONFIG_END = "# @config:end";

export function applyLauncher(source, launcher) {
  const from = source.indexOf(CONFIG_START);
  const to = source.indexOf(CONFIG_END);
  if (from < 0 || to < 0) throw new Error("the configuration markers are missing from contracts/proof_link.py");
  const block = [
    CONFIG_START,
    `LAUNCH_RPC = ${JSON.stringify(launcher.rpc || "")}`,
    `LAUNCH_CHAIN_ID = ${Number(launcher.chainId) || 0}`,
    `LAUNCH_FACTORY = ${JSON.stringify((launcher.factory || "").toLowerCase())}`,
    `# LaunchCreated(address indexed token, address indexed creator, uint256 indexed configId, string metadataURI)`,
    `LAUNCH_TOPIC = ${JSON.stringify(launcher.topic || "")}`,
    CONFIG_END,
  ].join("\n");
  return `${source.slice(0, from)}${block}${source.slice(to + CONFIG_END.length)}`;
}

export function fingerprint(source) {
  return `sha256:${createHash("sha256").update(source).digest("hex")}`;
}

async function main() {
  const net = network(arg("network"));
  const launcher = { ...net.launcher, ...(net.deployed?.launcher || {}) };
  const source = applyLauncher(readFileSync(new URL("../contracts/proof_link.py", import.meta.url), "utf8"), launcher);
  const code = fingerprint(source);
  const acct = account();

  console.log(`network   ${net.label} (chain ${net.chain.id})`);
  console.log(`launcher  ${launcher.factory || "not set: reads will answer that no launch exists"}`);
  console.log(`signer    ${acct.address}`);
  if ((await balance(net, acct.address)) === 0n) {
    await fund(net, acct.address, 10);
    console.log(`funded    ${acct.address} with 10 GEN`);
  }

  const c = client(net, acct);
  const est = await c.estimateTransactionFees({ leaderTimeunitsAllocation: 300n, validatorTimeunitsAllocation: 300n });
  const hash = await c
    .deployContract({ code: source, args: [], leaderOnly: false, fees: { distribution: est.distribution, feeValue: est.feeValue } })
    .catch((err) => {
      const sent = sentHash(err);
      if (!sent) throw err;
      return sent;
    });
  console.log(`deploy transaction ${hash}`);

  const receipt = await c.waitForTransactionReceipt({ hash, status: "ACCEPTED", retries: 1440, interval: 5000 });
  const leader = receipt?.consensus_data?.leader_receipt;
  const first = Array.isArray(leader) ? leader[0] : leader;
  if (first?.execution_result !== "SUCCESS") {
    console.error(`deployment executed with ${first?.execution_result ?? "no result"}`);
    process.exit(1);
  }

  const address = receipt.data?.contract_address ?? receipt.to_address ?? receipt.recipient;
  writeJson(
    "deployments/deployments.json",
    recordDeployment({
      network: net.key,
      contract: address,
      deployedAt: new Date().toISOString(),
      codeFingerprint: code,
      launcher: { rpc: launcher.rpc || "", chainId: Number(launcher.chainId) || 0, factory: launcher.factory || "", topic: launcher.topic || "" },
      deployedBy: acct.address,
      note: "Deployed by scripts/deploy.mjs.",
    }),
  );

  console.log(`contract  ${address}`);
  console.log(`explorer  ${net.explorer}/address/${address}`);
  console.log("recorded in deployments/deployments.json; the web application picks it up on reload");
}

// Only run when invoked directly: scripts/verify-code.mjs imports applyLauncher and fingerprint from here.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((err) => {
    console.error(String(err?.message || err));
    process.exit(1);
  });
}
