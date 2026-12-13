// The contract address must come from one file, and nothing in the code may carry one of its own.

import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { arg, resolveContract, resolveNetwork } from "../scripts/config.mjs";

const root = new URL("..", import.meta.url).pathname;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

function sources(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".next", ".git", "public"].includes(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) sources(path, out);
    else if (/\.(ts|tsx|mjs|js)$/.test(name)) out.push(path);
  }
  return out;
}

test("a network resolves by key, and an unknown key is refused", () => {
  const studio = resolveNetwork("studio");
  assert.equal(studio.key, "studio");
  assert.ok(studio.rpc.startsWith("http"), "a network carries its own endpoint");
  assert.throws(() => resolveNetwork("does-not-exist"), /unknown network/);
});

test("the contract address comes from the argument, the environment, or the record — in that order", () => {
  const network = resolveNetwork("studio");
  const fromFile = network.deployed?.contract ?? "";
  const envBefore = process.env.CONTRACT_ADDRESS;
  try {
    delete process.env.CONTRACT_ADDRESS;
    if (fromFile) {
      assert.equal(resolveContract(network, ""), fromFile, "the deployment record is used when nothing else is set");
    } else {
      assert.throws(() => resolveContract(network, ""), /no contract address/);
    }

    process.env.CONTRACT_ADDRESS = "0x1111111111111111111111111111111111111111";
    assert.equal(resolveContract(network, ""), process.env.CONTRACT_ADDRESS, "the environment beats the record");
    assert.equal(
      resolveContract(network, "0x2222222222222222222222222222222222222222"),
      "0x2222222222222222222222222222222222222222",
      "an explicit argument beats everything",
    );
  } finally {
    if (envBefore === undefined) delete process.env.CONTRACT_ADDRESS;
    else process.env.CONTRACT_ADDRESS = envBefore;
  }
});

test("without any address at all, the scripts refuse to invent one", () => {
  const network = { ...resolveNetwork("studio"), deployed: { contract: "" } };
  const envBefore = process.env.CONTRACT_ADDRESS;
  const argBefore = arg("contract");
  try {
    delete process.env.CONTRACT_ADDRESS;
    process.argv = process.argv.filter((a) => a !== "--contract");
    assert.throws(() => resolveContract(network, ""), /no contract address/);
  } finally {
    if (envBefore !== undefined) process.env.CONTRACT_ADDRESS = envBefore;
    void argBefore;
  }
});

test("no source file hardcodes a contract address", () => {
  const offenders = [];
  for (const file of [...sources(join(root, "src")), ...sources(join(root, "scripts")), join(root, "contracts", "proof_link.py")]) {
    const text = readFileSync(file, "utf8");
    const matches = text.match(/0x[0-9a-fA-F]{40}/g) ?? [];
    for (const found of matches) {
      // only all-zero placeholders are allowed: they mark a value that has to be filled in
      if (/^0x0{40}$/.test(found)) continue;
      offenders.push(`${file.replace(root, "")}: ${found}`);
    }
  }
  assert.deepEqual(offenders, [], `addresses belong in deployments/, not in code:\n${offenders.join("\n")}`);
});

test("the deployment record and the network registry carry the fields the application reads", () => {
  const deployments = JSON.parse(readFileSync(join(root, "deployments", "deployments.json"), "utf8"));
  const networks = JSON.parse(readFileSync(join(root, "deployments", "networks.json"), "utf8"));
  assert.ok(Array.isArray(deployments.deployments), "deployments is a list");
  assert.ok(networks.networks.length > 0, "at least one network is registered");
  for (const network of networks.networks) {
    for (const field of ["key", "label", "chainId", "rpc", "explorer", "nativeCurrency", "launcher"]) {
      assert.ok(field in network, `${network.key} declares ${field}`);
    }
  }
  for (const record of deployments.deployments) {
    assert.ok("network" in record && "contract" in record, "each record names its network and contract");
    if (record.contract) assert.ok(ADDRESS.test(record.contract), "a recorded contract is an address");
  }
});
