export const CLIPS_URL: string | null = "https://youtu.be/m8c1zGlw1D0";

export const NAV = {
  links: [
    { label: "Product", href: "#product" },
    { label: "Guarantees", href: "#safety" },
    { label: "Proof", href: "#proof" },
  ],
  secondary: { label: "How it works", href: "#how" },
  primary: { label: "Open the app", href: "/orders" },
  primaryShort: "Open app",
} as const;

export const HERO = {
  eyebrow: "Milestone escrow on QIE",
  title: ["Keep the order.", "Change the provider."],
  subtitle: [
    "Fund work as priced milestones. When a provider steps away, unfinished ",
    "milestones move to a replacement without restarting or paying twice.",
  ],
  primary: { label: "Create an order", href: "/orders/new" },
  secondaryVideo: "Watch the 2-min demo",
  secondaryTour: "See how it works",
} as const;

export const BUILT_ON = {
  label: "Built on",
  items: ["QIE Mainnet", "QIE Wallet", "Solidity", "Foundry", "OpenZeppelin", "viem", "wagmi", "Next.js"],
} as const;

export const PREVIEW = {
  title: "SECONDLINE · Order #12",
  date: "NOV 30, 2026",
  chip: "Illustrative",
  caption: "Illustrative order. Not a real customer, provider or payment.",
} as const;

export const CAPABILITIES = {
  eyebrow: "What SECONDLINE enforces",
  title: ["Progress is portable.", "Payment happens once."],
  subtitle: "Five rules the escrow contract enforces on QIE. The app only helps you sign them.",
  cards: {
    fund: {
      title: "Funds exact milestones",
      body: "The customer deposits exactly the sum of the milestones. Each has its own amount, deadline and private scope commitment.",
    },
    settle: {
      title: "Settles each milestone once",
      body: "Approve it, or let the 48-hour review lapse, and the provider is credited. A settled milestone never pays again.",
    },
    sign: {
      title: "Signed handoffs",
      body: "The replacement signs a quote over the handoff package. The outgoing provider co-signs unless the work is overdue.",
    },
    move: {
      title: "Moves work atomically",
      body: "One transaction reassigns every selected milestone and credits savings to the customer. Or nothing moves.",
    },
    stay: {
      title: "Delivered work stays put",
      body: "Submitted or disputed milestones can't be moved or refunded. Only the named resolver splits a dispute.",
    },
  },
} as const;

export const SIGNATURE = {
  quote:
    "Provider A finishes M1 and is credited 40. M2 is still open past its deadline and grace period. B verifies the handoff and quotes 50 for the 60 left. One transaction moves M2 to B and credits the customer 10.",
  who: "The signature moment",
  role: "Overdue recovery · same order ID throughout",
  chip: "Overdue recovery",
  stats: [
    { value: "40 + 50", label: "Paid to A and to B" },
    { value: "10", label: "Credited back to the customer" },
    { value: "0", label: "Left in escrow, nothing paid twice" },
  ],
  source: "Illustrative units from the product spec, not a real order",
} as const;

export const PRODUCT = {
  eyebrow: "The product",
  title: ["One order, from", "funding to handoff."],
  subtitle: "Six surfaces, one source of truth: the contract. Pick a tab.",
  cta: "Open in the app",
} as const;

export const PROOF_COPY = {
  eyebrow: "Proof",
  title: ["Checked,", "not claimed."],
  subtitle: "Every statement below is asserted by a test in the repository or by a live RPC call. The source is on each card.",
} as const;

export const SAFETY = {
  eyebrow: "Guarantees",
  title: ["Switch providers.", "Keep delivered work safe."],
  switch: { label: "Same digest, signed by", ui: "Replacement", agent: "Outgoing" },
  toggleLabel: "Show the outgoing provider's signature",
  calls: {
    ui: "replacement → Migration{revision, itemsHash, handoffHash}",
    agent: "outgoing → same digest, unless overdue",
  },
  cards: [
    {
      title: "Signed handoffs",
      body: "A quote binds the order revision, asset, terms, handoff digest and expiry.",
      items: ["EIP-712, domain SECONDLINE v2", "Outgoing co-signs before the grace cutoff", "Stale or expired quotes revert"],
    },
    {
      title: "Delivered work stays put",
      chip: "The rule",
      body: "Submitted or disputed milestones can never move to another provider.",
      items: ["48-hour review, then silence pays", "One named, independent resolver", "Resolvers touch disputed funds only"],
      cta: { label: "Create an order", href: "/orders/new" },
    },
    {
      title: "Paid at most once",
      body: "Every allocation is a pull credit. Terminal milestones never settle again.",
      items: ["Exact funding, exact conservation", "No owner, admin or upgrade path", "Recipients withdraw their own credits"],
    },
  ],
  trust: ["Not audited · capped pilot deposits", "A hash match proves bytes, not quality", "An absent resolver can stall a dispute"],
} as const;

export const TRY_IT = {
  eyebrow: "Start a pilot",
  title: ["Fund one milestone.", "Keep the order moving."],
  body: "Bring your own customer and provider. Small capped deposits in native QIE, no protocol fee, no sign-up.",
  primary: { label: "Create an order", href: "/orders/new" },
  secondary: "See how it works",
} as const;

export const FOOTER = {
  tagline: "Keep the order. Change the provider.",
  note: "Pilot on QIE Mainnet. Not audited. Illustrative figures on this page are labelled.",
  built: "Built for QIE Hackathon 3.0 · Commerce & Real World.",
  columns: [
    {
      title: "Product",
      links: [
        { label: "How it works", href: "#how" },
        { label: "The product", href: "#product" },
        { label: "Guarantees", href: "#safety" },
      ],
    },
    {
      title: "Evidence",
      links: [
        { label: "Proof", href: "#proof" },
        { label: "The signature moment", href: "#signature" },
        { label: "Start a pilot", href: "#try" },
      ],
    },
    {
      title: "App",
      links: [
        { label: "Orders", href: "/orders" },
        { label: "New order", href: "/orders/new" },
        { label: "Proof and limits", href: "/proof" },
      ],
    },
  ],
  status: "Pilot · not audited",
} as const;
