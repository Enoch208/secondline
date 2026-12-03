import { formatAmount } from "@secondline/protocol";

import type { AssetInfo } from "@/lib/assets";
import type { TokenOption } from "@/lib/funding";
import type { FundingBlocks } from "@/lib/use-funding";

import type { AssetChoice } from "./draft";

type Tab = { readonly id: AssetChoice; readonly label: string; readonly disabled: boolean };

function tokenTabs(option: TokenOption, block: string | null): Tab[] {
  if (option.status === "ready") return [{ id: "token", label: option.info.symbol, disabled: block !== null }];
  if (option.status === "reading") return [{ id: "token", label: `Checking ${option.symbol}…`, disabled: true }];
  if (option.status === "disabled" && option.symbol !== null) return [{ id: "token", label: option.symbol, disabled: true }];
  return [];
}

function notes(option: TokenOption, selected: AssetInfo, native: AssetInfo, cap: bigint | null, other: string | null): string[] {
  const capNote = cap === null ? [] : [`Per-order cap: ${formatAmount(cap, selected.decimals, selected.symbol)}.`];
  const pause = other === null ? [] : [other];
  if (option.status === "disabled") return [...capNote, option.reason, ...pause];
  if (selected.native) return [...capNote, ...pause];
  return [...capNote, ...pause, `Before funding you approve the escrow for exactly the order total in ${selected.symbol}. Gas is paid in ${native.symbol}.`];
}

export function AssetPicker({ choice, option, selected, native, cap, blocks, error, onChoose }: {
  readonly choice: AssetChoice;
  readonly option: TokenOption;
  readonly selected: AssetInfo;
  readonly native: AssetInfo;
  readonly cap: bigint | null;
  readonly blocks: FundingBlocks;
  readonly error: string | undefined;
  readonly onChoose: (choice: AssetChoice) => void;
}) {
  if (option.status === "none") return null;
  const tabs: Tab[] = [{ id: "native", label: native.symbol, disabled: blocks.native !== null }, ...tokenTabs(option, blocks.token)];
  return (
    <div className="flex flex-col gap-1.5">
      <span className="t-label">Settlement asset</span>
      <div role="tablist" aria-label="Settlement asset" className="flex w-fit flex-wrap rounded-lg border border-border p-0.5">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={choice === tab.id}
            aria-pressed={choice === tab.id}
            disabled={tab.disabled}
            onClick={() => onChoose(tab.id)}
            className="h-8 cursor-pointer rounded-md px-3 text-[12px] font-medium text-orv-ink-2 aria-pressed:cursor-default aria-pressed:bg-orv-ink-4 aria-pressed:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
          >
            {tab.label}
          </button>
        ))}
      </div>
      {error === undefined ? null : <span role="alert" className="t-micro text-orv-danger">{error}</span>}
      {notes(option, selected, native, cap, selected.native ? blocks.token : blocks.native).map((note) => (
        <span key={note} className="t-micro text-orv-ink-2">{note}</span>
      ))}
    </div>
  );
}
