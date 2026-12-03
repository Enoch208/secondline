"use client";

import { createContext, useContext, type ReactNode } from "react";

import { deployments, deploymentTarget, type EscrowTarget, type EscrowVersion } from "./deployment";
import { escrowCalls, type EscrowCalls } from "./escrow-calls";

type EscrowScope = { readonly target: EscrowTarget | null };

const EscrowContext = createContext<EscrowScope | undefined>(undefined);

const scopes: Readonly<Record<EscrowVersion, EscrowScope>> = {
  v2: { target: deploymentTarget(deployments, "v2") },
  v3: { target: deploymentTarget(deployments, "v3") },
};

export function EscrowProvider({ version, children }: { readonly version: EscrowVersion; readonly children: ReactNode }) {
  return <EscrowContext.Provider value={scopes[version]}>{children}</EscrowContext.Provider>;
}

export function useEscrowTarget(): EscrowTarget | null {
  const scope = useContext(EscrowContext);
  if (scope === undefined) throw new Error("useEscrowTarget must be used inside an EscrowProvider.");
  return scope.target;
}

export function useEscrowCalls(): EscrowCalls | null {
  const target = useEscrowTarget();
  return target === null ? null : escrowCalls(target);
}
