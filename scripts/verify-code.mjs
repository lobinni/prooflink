// Compares the code stored on chain for the recorded contract with the source this repository would deploy now.
//
//   node scripts/verify-code.mjs [--network studio] [--contract 0x...]

import { readFileSync } from "fs";
import { arg, resolveContract } from "./config.mjs";
import { applyLauncher, fingerprint } from "./deploy.mjs";
import { client, network } from "./studio.mjs";

async function main() {
  const net = network(arg("network"));
  const address = resolveContract(net, arg("contract"));
  const launcher = { ...net.launcher, ...(net.deployed?.launcher || {}) };
  const source = applyLauncher(readFileSync(new URL("../contracts/proof_link.py", import.meta.url), "utf8"), launcher);
  const expected = fingerprint(source);

  const c = client(net);
  const onChain = String(await c.getContractCode({ address }));
  const actual = fingerprint(onChain.replace(/\s+$/, ""));

  console.log(`contract  ${address} on ${net.label}`);
  console.log(`recorded  ${net.deployed?.codeFingerprint || "not recorded"}`);
  console.log(`on chain  ${actual}`);
  console.log(`expected  ${expected}`);
  const match = actual === expected || actual === fingerprint(source);
  console.log(match ? "the deployed code matches this repository" : "the deployed code does not match this repository");
  if (!match) process.exit(1);
}

main().catch((err) => {
  console.error(String(err?.message || err));
  process.exit(1);
});
