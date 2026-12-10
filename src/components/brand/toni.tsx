import Image from "next/image";
import { cn } from "@/lib/utils";

// The mascot illustration (PNG with a transparent background, square).
// Its brown tones stay inside the illustration, never in the interface.
export function Toni({ size = 160, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/mascote/toni-positivo.png"
      alt=""
      width={size}
      height={size}
      className={cn("shrink-0", className)}
    />
  );
}
