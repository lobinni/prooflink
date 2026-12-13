// Resolves the network, the launcher and the deployed contract address for every script.
// Nothing else in the repository reads these two JSON files directly.

import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { getAddress } from "viem";

/** The chain indexes contracts by checksum: a lower-case address would be sent and then reported as missing. */
export const checksum = (address) => {
  try {
    return getAddress(address);
  } catch {
    return address;
  }
};

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

export const readJson = (relative) => JSON.parse(readFileSync(join(root, relative), "utf8"));

export const networksFile = () => readJson("deployments/networks.json");
export const deploymentsFile = () => readJson("deployments/deployments.json");

export function resolveNetwork(key) {
  const file = networksFile();
  const wanted = key || process.env.NETWORK || file.default;
  const network = file.networks.find((n) => n.key === wanted);
  if (!network) {
    throw new Error(`unknown network "${wanted}"; known: ${file.networks.map((n) => n.key).join(", ")}`);
  }
  const record = deploymentsFile().deployments.find((d) => d.network === network.key);
  return {
    ...network,
    launcher: { ...network.launcher, ...(record?.launcher || {}) },
    deployed: record || null,
  };
}

/** The address every script uses: --contract wins, then the deployment record, then nothing. */
export function resolveContract(network, override) {
  const address = override || process.env.CONTRACT_ADDRESS || network.deployed?.contract || "";
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new Error(
      "no contract address: deploy with `node scripts/deploy.mjs`, or pass --contract 0x..., or set CONTRACT_ADDRESS",
    );
  }
  return checksum(address);
}

/** Records a freshly deployed contract in deployments/deployments.json. */
export function recordDeployment(entry) {
  const file = deploymentsFile();
  const existing = file.deployments.find((d) => d.network === entry.network);
  if (existing) Object.assign(existing, entry);
  else file.deployments.push(entry);
  file.active = entry.network;
  return file;
}

export const writeJson = (relative, value) =>
  writeFileSync(join(root, relative), `${JSON.stringify(value, null, 2)}\n`, "utf8");

export const arg = (name, fallback = "") => {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 && process.argv[at + 1] ? process.argv[at + 1] : fallback;
};

