import { AVAILABLE_IMAGES, IMAGE_VERSION, type AtmosphereId } from "@/content/images";
import { cn } from "@/lib/utils";

const BASE = "/images/landing";

export function Atmosphere({
  id,
  className,
  priority = false,
  available = AVAILABLE_IMAGES,
  position = "center",
}: {
  id: AtmosphereId;
  className?: string;
  priority?: boolean;
  available?: ReadonlySet<string>;
  position?: string;
}) {
  if (!available.has(id)) {
    return (
      <div
        aria-hidden
        data-atmosphere-fallback={id}
        className={cn("relative h-full w-full overflow-hidden bg-orv-inverse", className)}
        style={{
          backgroundImage:
            "radial-gradient(60% 70% at 80% 85%, rgb(245 181 68 / 0.28), transparent 70%), radial-gradient(70% 80% at 15% 20%, rgb(12 140 128 / 0.55), transparent 70%)",
        }}
      >
        <svg className="absolute inset-0 h-full w-full opacity-[0.06] mix-blend-overlay" aria-hidden>
          <filter id={`grain-${id}`}>
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#grain-${id})`} />
        </svg>
      </div>
    );
  }
  const v = `?v=${IMAGE_VERSION[id]}`;
  const set = (ext: string) => `${BASE}/${id}.${ext}${v} 1x, ${BASE}/${id}@2x.${ext}${v} 2x`;
  return (
    <picture className={cn("block h-full w-full", className)}>
      <source type="image/avif" srcSet={set("avif")} />
      <source type="image/webp" srcSet={set("webp")} />
      <img
        src={`${BASE}/${id}.jpg${v}`}
        srcSet={set("jpg")}
        alt=""
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        draggable={false}
        className="h-full w-full object-cover"
        style={{ objectPosition: position }}
      />
    </picture>
  );
}
