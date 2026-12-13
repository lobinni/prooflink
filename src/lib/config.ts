// The one place a contract address comes from.
//
// Resolution order, highest first:
//   1. an address the operator typed into the connection panel (sent with the request)
//   2. NEXT_PUBLIC_CONTRACT_ADDRESS, for a fixed deployment
//   3. the active entry of deployments/deployments.json
//
// Nothing else in the application may hardcode an address; tests/config.test.mjs enforces that.

import { readFileSync } from "node:fs";
import path from "node:path";
import { getAddress } from "viem";

export const ADDRESS_PATTERN = /^0x[0-9a-fA-F]{40}$/;

export type AddressSource = "override" | "environment" | "deployment" | "none";

export type LauncherConfig = {
  rpc: string;
  chainId: number;
  factory: string;
  topic: string;
  event?: string;
};

export type NetworkConfig = {
  key: string;
  label: string;
  chainId: number;
  rpc: string;
  explorer: string;
  nativeCurrency: string;
  faucet?: string;
  launcher?: LauncherConfig;
};

export type DeploymentRecord = {
  network: string;
  contract: string;
  deployedAt?: string;
  codeFingerprint?: string;
  launcher?: LauncherConfig;
  deployedBy?: string;
  note?: string;
};

export type Connection = {
  address: string;
  source: AddressSource;
  network: NetworkConfig;
  launcher: LauncherConfig;
  deployedAt: string;
};

export type Candidate = {
  override?: string | null;
  environment?: string | null;
  recorded?: string | null;
};

/**
 * Pure precedence rule, exported so it can be tested without a filesystem.
 *
 * An address is normalised to its checksum form: the chain indexes contracts by checksum, so a lower-case address
 * would be accepted here and then reported as missing over there.
 */
export function pickAddress(candidate: Candidate): { address: string; source: AddressSource } {
  const accept = (value: string | null | undefined): string => {
    if (!value || !ADDRESS_PATTERN.test(value)) return "";
    try {
      return getAddress(value);
    } catch {
      return "";
    }
  };
  const fromOverride = accept(candidate.override);
  if (fromOverride) return { address: fromOverride, source: "override" };
  const fromEnvironment = accept(candidate.environment);
  if (fromEnvironment) return { address: fromEnvironment, source: "environment" };
  const fromRecord = accept(candidate.recorded);
  if (fromRecord) return { address: fromRecord, source: "deployment" };
  return { address: "", source: "none" };
}

// Scoped to one directory so the bundler does not have to trace the whole project to find these two files.
const DEPLOYMENTS = path.join(process.cwd(), "deployments");

function readJson<T>(name: string, fallback: T): T {
  try {
    return JSON.parse(readFileSync(path.join(DEPLOYMENTS, name), "utf8")) as T;
  } catch {
    return fallback;
  }
}

export function loadNetworks(): { default: string; networks: NetworkConfig[] } {
  return readJson("networks.json", { default: "studio", networks: [] });
}

export function loadDeployments(): { active: string; deployments: DeploymentRecord[] } {
  return readJson("deployments.json", { active: "", deployments: [] });
}

export function networkFor(key?: string | null): NetworkConfig {
  const file = loadNetworks();
  const wanted = key || file.default;
  return file.networks.find((n) => n.key === wanted) ?? file.networks[0] ?? {
    key: "unconfigured",
    label: "No network configured",
    chainId: 0,
    rpc: "",
    explorer: "",
    nativeCurrency: "GEN",
  };
}

export function resolveConnection(override?: string | null, networkKey?: string | null): Connection {
  const network = networkFor(networkKey);
  const record = loadDeployments().deployments.find((d) => d.network === network.key);
  const { address, source } = pickAddress({
    override,
    environment: process.env.NEXT_PUBLIC_CONTRACT_ADDRESS,
    recorded: record?.contract,
  });
  return {
    address,
    source,
    network,
    launcher: { ...(network.launcher ?? { rpc: "", chainId: 0, factory: "", topic: "" }), ...(record?.launcher ?? {}) },
    deployedAt: record?.deployedAt ?? "",
  };
}

/** Reads a contract view and returns the string the contract produced. */
export const sourceOf: Record<AddressSource, string> = {
  override: "an address entered in the connection panel",
  environment: "the environment variable",
  deployment: "the deployment record",
  none: "no source: nothing is configured yet",
};
