import Image from "next/image";
import { cn } from "@/lib/utils";

// Toni, the mascot illustration (docs/especificacao.md, section 16). One pose per screen,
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

// Width x height of each file, in px (given by the author; the longer side is
// always 800).
const DIMENSIONS: Record<ToniPose, { width: number; height: number }> = {
  acenando: { width: 628, height: 800 },
  apontando: { width: 593, height: 800 },
  comemorando: { width: 676, height: 800 },
  correndo: { width: 576, height: 800 },
  estudando: { width: 756, height: 800 },
  formatura: { width: 553, height: 800 },
  ideia: { width: 585, height: 800 },
  jaleco: { width: 533, height: 800 },
  positivo: { width: 560, height: 800 },
  suando: { width: 579, height: 800 },
  tonto: { width: 800, height: 560 },
};

// The box the picture is drawn in, in px, with the file's own proportion:
// `size` is the longer side. Fixed, so nothing moves when the image loads.
export function toniBox(pose: ToniPose, size: number) {
  const { width, height } = DIMENSIONS[pose];
  const scale = size / Math.max(width, height);
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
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
  const wide = toniBox(pose, size);
  const narrow = toniBox(pose, phoneSize ?? size);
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
