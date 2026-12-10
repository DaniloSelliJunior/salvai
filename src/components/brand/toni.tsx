import Image from "next/image";
import { cn } from "@/lib/utils";

// The mascot illustration. The PNG has a white background (no transparency):
// mix-blend-multiply makes the white disappear over the paper color.
// Its brown tones stay inside the illustration, never in the interface.
export function Toni({ size = 160, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/brand/mascote/toni-positivo.png"
      alt=""
      width={size}
      height={size}
      className={cn("mix-blend-multiply", className)}
    />
  );
}
