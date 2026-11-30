const LAYERS = [
  { blur: "1.33px", mask: "linear-gradient(#0000 0%, #000 20% 40%, #0000 60%)" },
  { blur: "2.65px", mask: "linear-gradient(#0000 20%, #000 40% 60%, #0000 80%)" },
  { blur: "6.03px", mask: "linear-gradient(#0000 40%, #000 60% 80%, #0000 100%)" },
  { blur: "11.99px", mask: "linear-gradient(#0000 60%, #000 80% 100%)" },
  { blur: "16px", mask: "linear-gradient(#0000 80%, #000 100%)" },
];

export function BottomBlur() {
  return (
    <div data-bottom-blur aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-24">
      {LAYERS.map((l) => (
        <div
          key={l.blur}
          className="absolute inset-0"
          style={{ backdropFilter: `blur(${l.blur})`, WebkitBackdropFilter: `blur(${l.blur})`, maskImage: l.mask, WebkitMaskImage: l.mask }}
        />
      ))}
    </div>
  );
}
