export type LegacyRedirect = { readonly source: string; readonly destination: string; readonly permanent: true };

export function legacyOrderRedirects(): LegacyRedirect[] {
  return [
    { source: "/orders/:id(\\d{1,30})", destination: "/orders/v2/:id", permanent: true },
    { source: "/orders/:id(\\d{1,30})/handoff", destination: "/orders/v2/:id/handoff", permanent: true },
    { source: "/orders/:id(\\d{1,30})/dispute/:m(\\d{1,2})", destination: "/orders/v2/:id/dispute/:m", permanent: true },
  ];
}
