import Image from "next/image";
import { cn } from "@/lib/utils";

// Toni, the mascot illustration (AGENTS.md, section 16). One pose per screen,
// never two Tonis on the same screen. The files are WebP with a transparent
// background, 800 px on the longer side: portrait, except "tonto" (landscape).
// Its brown tones stay inside the illustration, never in the interface.
//
// Decorative: alt="" (the screen already says everything in text). No
// animation.

export type ToniPose =
  | "acenando"
  | "apontando"
  | "comemorando" // ready, not used yet: see section 16 ("pendente")
  | "correndo" // reserved for stage 3
  | "estudando"
  | "formatura" // reserved for stage 3
  | "ideia"
  | "jaleco"
  | "positivo"
  | "suando"
  | "tonto";

const LANDSCAPE: ReadonlySet<ToniPose> = new Set(["tonto"]);

// The box the picture is fitted into (object-contain), in px. `size` is the
// longer side. The box is fixed, so nothing moves when the image loads: a
// portrait pose gets a square box, the landscape one a 4:3 box, and the
// transparent background fills what the figure does not use.
function box(pose: ToniPose, size: number) {
  return LANDSCAPE.has(pose) ? { width: size, height: Math.round((size * 3) / 4) } : { width: size, height: size };
}

export function Toni({
  pose = "positivo",
  size = 128,
  phoneSize,
  className,
}: {
  pose?: ToniPose;
  size?: number; // longer side, from the "sm" breakpoint up (or always, without phoneSize)
  phoneSize?: number; // longer side on narrow screens
  className?: string;
}) {
  const wide = box(pose, size);
  const narrow = box(pose, phoneSize ?? size);
  return (
    <Image
      src={`/brand/mascote/toni-${pose}.webp`}
      alt=""
      width={wide.width}
      height={wide.height}
      style={
        {
          "--toni-w": `${narrow.width}px`,
          "--toni-h": `${narrow.height}px`,
          "--toni-sm-w": `${wide.width}px`,
          "--toni-sm-h": `${wide.height}px`,
        } as React.CSSProperties
      }
      className={cn(
        "h-(--toni-h) w-(--toni-w) shrink-0 object-contain sm:h-(--toni-sm-h) sm:w-(--toni-sm-w)",
        className,
      )}
    />
  );
}
