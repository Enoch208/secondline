import { zeroAddress, type Address } from "viem";
import { describe, expect, it } from "vitest";

import { implementationFromSlot, normalizeQieName, qieIdStores, resolveQieName, reverseQieName, type QieIdReader } from "../src/qie-id";

const owner: Address = "0x172083F7f31f82e4B57bA8aCf9822C72BB35b174";
const stranger: Address = "0x00000000000000000000000000000000000000bb";
const [walletStore, paidStore] = qieIdStores;

type World = {
  readonly implementations?: Partial<Record<Address, Address>>;
  readonly currency?: Partial<Record<Address, Record<string, Address>>>;
  readonly metadata?: Partial<Record<Address, Record<string, string>>>;
  readonly defaultName?: Partial<Record<Address, string>>;
  readonly walletDomain?: Partial<Record<Address, string>>;
};

function reader(world: World): QieIdReader {
  return {
    implementation: async (store) => world.implementations?.[store] ?? qieIdStores.find((s) => s.address === store)?.implementation ?? null,
    currency: async (store, name) => world.currency?.[store]?.[name] ?? null,
    metadata: async (store, name) => world.metadata?.[store]?.[name] ?? null,
    defaultName: async (address) => world.defaultName?.[address] ?? null,
    walletDomain: async (address) => world.walletDomain?.[address] ?? null,
  };
}

describe("QIE ID names are plain ASCII .qie names", () => {
  it("trims and lowercases a valid name", () => {
    expect(normalizeQieName("  Qie.QIE ")).toBe("qie.qie");
  });

  it("refuses bare labels, other suffixes, spaces and look-alike characters", () => {
    expect(normalizeQieName("alice")).toBeNull();
    expect(normalizeQieName("alice.eth")).toBeNull();
    expect(normalizeQieName("al ice.qie")).toBeNull();
    expect(normalizeQieName("аlice.qie")).toBeNull();
  });
});

describe("the store implementation is read from the EIP-1967 slot", () => {
  it("decodes the address held in the slot", () => {
    expect(implementationFromSlot("0x0000000000000000000000009d0078468daf5a62cea521f2c498e71379b997cd")).toBe("0x9d0078468DAf5A62cea521f2C498E71379B997cD");
  });

  it("treats an empty or zero slot as no implementation", () => {
    expect(implementationFromSlot(undefined)).toBeNull();
    expect(implementationFromSlot("0x0000000000000000000000000000000000000000000000000000000000000000")).toBeNull();
  });
});

describe("a name resolves only through the pinned record stores", () => {
  it("reads the QIE record in the wallet store first", async () => {
    expect(await resolveQieName(reader({ currency: { [walletStore.address]: { "qie.qie": owner } } }), "qie.qie")).toBe(owner);
  });

  it("falls back to the EVM record, then to the paid store", async () => {
    expect(await resolveQieName(reader({ metadata: { [walletStore.address]: { "a.qie": owner } } }), "a.qie")).toBe(owner);
    expect(await resolveQieName(reader({ currency: { [paidStore.address]: { "b.qie": owner } } }), "b.qie")).toBe(owner);
  });

  it("treats a zero address or a non-address record as missing", async () => {
    const world = reader({ currency: { [walletStore.address]: { "c.qie": zeroAddress } }, metadata: { [walletStore.address]: { "c.qie": "not an address" } } });
    expect(await resolveQieName(world, "c.qie")).toBeNull();
  });

  it("ignores a store whose implementation is not the pinned one", async () => {
    const world = reader({
      implementations: { [walletStore.address]: stranger },
      currency: { [walletStore.address]: { "qie.qie": stranger } },
    });
    expect(await resolveQieName(world, "qie.qie")).toBeNull();
  });

  it("refuses to look up a malformed name", async () => {
    expect(await resolveQieName(reader({ currency: { [walletStore.address]: { alice: owner } } }), "alice")).toBeNull();
  });
});

describe("an address shows a name only when the name points back to it", () => {
  it("confirms the default name by resolving it forward", async () => {
    const world = reader({ defaultName: { [owner]: "qie.qie" }, currency: { [walletStore.address]: { "qie.qie": owner } } });
    expect(await reverseQieName(world, owner)).toBe("qie.qie");
  });

  it("skips a candidate that resolves elsewhere and tries the wallet registry", async () => {
    const world = reader({
      defaultName: { [owner]: "spoof.qie" },
      walletDomain: { [owner]: "mine.qie" },
      currency: { [walletStore.address]: { "spoof.qie": stranger, "mine.qie": owner } },
    });
    expect(await reverseQieName(world, owner)).toBe("mine.qie");
  });

  it("shows nothing when no candidate confirms, or the candidate is not a plain .qie name", async () => {
    expect(await reverseQieName(reader({ defaultName: { [owner]: "orphan.qie" } }), owner)).toBeNull();
    const lookalike = "аpple.qie";
    expect(await reverseQieName(reader({ defaultName: { [owner]: lookalike }, currency: { [walletStore.address]: { [lookalike]: owner } } }), owner)).toBeNull();
  });
});
