export type Crumb = { readonly label: string; readonly to: string };

const names: Record<string, string> = {
  orders: "Orders",
  new: "New order",
  handoff: "Handoff",
  dispute: "Dispute",
  proof: "Proof",
};

const versions = new Set(["v2", "v3"]);

function labelFor(parts: readonly string[], index: number): string | null {
  const part = parts[index] ?? "";
  const previous = parts[index - 1];
  if (previous === "orders" && versions.has(part)) return null;
  if (previous !== undefined && versions.has(previous) && parts[index - 2] === "orders") return `Order #${part} · ${previous}`;
  if (previous === "dispute") return `M${Number(part) + 1}`;
  if (previous === "orders" && /^\d+$/.test(part)) return `Order #${part}`;
  return names[part] ?? part;
}

export function crumbsFor(pathname: string): Crumb[] {
  const parts = pathname.split("/").filter((part) => part !== "");
  return parts.flatMap((_, index) => {
    const label = labelFor(parts, index);
    return label === null ? [] : [{ label, to: `/${parts.slice(0, index + 1).join("/")}` }];
  });
}
