import { migrationTypedData, migrationV3TypedData } from "@secondline/protocol";
import { recoverTypedDataAddress, type Address, type Hex } from "viem";

import type { AnyQuote } from "./any-quote";

type Signer = { readonly address: Address } | { readonly unreadable: true };

function recoverSigner(q: AnyQuote, signature: Hex): Promise<Address> {
  return q.schema === 1
    ? recoverTypedDataAddress({ ...migrationTypedData(q.quote.chainId, q.quote.contract, q.quote.migration), signature })
    : recoverTypedDataAddress({ ...migrationV3TypedData(q.quote.chainId, q.quote.contract, q.quote.migration), signature });
}

function readSigner(q: AnyQuote, signature: Hex): Promise<Signer> {
  return recoverSigner(q, signature).then(
    (address): Signer => ({ address }),
    (): Signer => ({ unreadable: true }),
  );
}

async function signerProblem(q: AnyQuote, signature: Hex, expected: Address, unreadable: string, mismatch: string): Promise<string | null> {
  const signer = await readSigner(q, signature);
  if ("unreadable" in signer) return unreadable;
  return signer.address.toLowerCase() === expected.toLowerCase() ? null : mismatch;
}

const present = (problems: readonly (string | null)[]) => problems.filter((problem): problem is string => problem !== null);

export async function consentSignatureProblems(q: AnyQuote): Promise<readonly string[]> {
  const m = q.quote.migration;
  return present([await signerProblem(q, q.quote.replacementSig, m.replacement, "The replacement signature could not be read.", "The replacement signature does not match the named replacement.")]);
}

export async function executeSignatureProblems(q: AnyQuote): Promise<readonly string[]> {
  const m = q.quote.migration;
  const outgoingSig = q.quote.outgoingSig;
  return present([
    await signerProblem(q, q.quote.replacementSig, m.replacement, "The replacement signature could not be read.", "The replacement signature is not from the named replacement."),
    outgoingSig === null ? null : await signerProblem(q, outgoingSig, m.outgoing, "The outgoing signature could not be read.", "The outgoing signature is not from the current assignee."),
  ]);
}
