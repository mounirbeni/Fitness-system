import {
  BabyIcon,
  BikeIcon,
  DumbbellIcon,
  FlameIcon,
  Flower2Icon,
  HandFistIcon,
  HeartPulseIcon,
  LayersIcon,
  MusicIcon,
  PersonStandingIcon,
  ShieldIcon,
  SwordsIcon,
  WavesIcon,
  type LucideIcon,
} from "lucide-react";
import type { ActivityId } from "@/lib/activities";

const ICONS: Record<ActivityId, LucideIcon> = {
  bodybuilding: DumbbellIcon,
  fitness: HeartPulseIcon,
  crossfit: FlameIcon,
  boxing: HandFistIcon,
  kickboxing_mma: SwordsIcon,
  martial_arts: ShieldIcon,
  yoga: Flower2Icon,
  pilates: PersonStandingIcon,
  dance: MusicIcon,
  cycling: BikeIcon,
  swimming: WavesIcon,
  kids: BabyIcon,
};

/** Icon for an activity; `null` (general access) gets a neutral icon. */
export function ActivityIcon({ id, className }: { id: ActivityId | null; className?: string }) {
  const Icon = id ? ICONS[id] : LayersIcon;
  return <Icon aria-hidden className={className} />;
}
