import Image from "next/image";
import neonPhoto from "@/assets/photos/gym-neon.jpg";
import scenePhoto from "@/assets/photos/gym-scene.jpg";

/** Dust in the light: left %, top %, size px, duration s, delay s. */
const DUST = [
  [38, 62, 3, 13, 0], [47, 40, 2, 16, -4], [52, 70, 4, 12, -8], [58, 30, 2, 18, -2], [63, 55, 3, 14, -10],
  [68, 76, 2, 15, -6], [72, 38, 3, 17, -12], [78, 60, 2, 13, -3], [84, 34, 3, 19, -9], [90, 68, 2, 14, -7],
];

/**
 * A dark gym that comes alive: the camera drifts, the neon switches on and breathes, haze and
 * dust float, a glint runs along the dumbbells. The neon (and its reflections) is its own
 * picture laid over the unlit gym, so the light itself is what moves. CSS only; still when the
 * visitor prefers reduced motion.
 */
export function CinematicGym({ sizes }: { sizes: string }) {
  return (
    <div aria-hidden dir="ltr" className="cine absolute inset-0 overflow-hidden bg-neutral-950">
      <div className="cine-camera">
        <Image src={scenePhoto} alt="" fill quality={90} sizes={sizes} className="object-cover" />
        <Image src={neonPhoto} alt="" fill quality={90} sizes={sizes} className="cine-neon object-cover" />
        <div className="cine-glint" />
        <div className="cine-haze" />
        <div className="cine-haze cine-haze-2" />
        {DUST.map(([left, top, size, dur, delay]) => (
          <span key={left} className="cine-dust" style={{ left: `${left}%`, top: `${top}%`, width: size, height: size, animationDuration: `${dur}s`, animationDelay: `${delay}s` }} />
        ))}
      </div>
      <div className="cine-fade" />
    </div>
  );
}
