import {
  BookOpenIcon,
  CarIcon,
  FileBadge2Icon,
  HeartPulseIcon,
  IdCardIcon,
  ShieldCheckIcon,
  type LucideIcon,
} from "lucide-react";

export type CategoryVisual = {
  icon: LucideIcon;
  tileClass: string;
  badgeClass: string;
};

const CATEGORY_PRESETS: Array<{
  match: RegExp;
  visual: CategoryVisual;
}> = [
  {
    match: /passport/i,
    visual: {
      icon: BookOpenIcon,
      tileClass: "bg-[#dceafe] text-[#1d4ed8]",
      badgeClass: "bg-[#eff6ff] text-[#1d4ed8] border-[#bfdbfe]",
    },
  },
  {
    match: /licen[cs]e|driving/i,
    visual: {
      icon: IdCardIcon,
      tileClass: "bg-[#eef6c7] text-[#3f6212]",
      badgeClass: "bg-[#f7fee7] text-[#3f6212] border-[#d9f99d]",
    },
  },
  {
    match: /vehicle|car|auto/i,
    visual: {
      icon: CarIcon,
      tileClass: "bg-[#fde5d8] text-[#c2410c]",
      badgeClass: "bg-[#fff7ed] text-[#c2410c] border-[#fed7aa]",
    },
  },
  {
    match: /puc|pollution|emission/i,
    visual: {
      icon: ShieldCheckIcon,
      tileClass: "bg-[#dcfce7] text-[#15803d]",
      badgeClass: "bg-[#f0fdf4] text-[#15803d] border-[#bbf7d0]",
    },
  },
  {
    match: /health|medical/i,
    visual: {
      icon: HeartPulseIcon,
      tileClass: "bg-[#ece8ff] text-[#6d28d9]",
      badgeClass: "bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]",
    },
  },
];

const FALLBACK_TILES: CategoryVisual[] = [
  {
    icon: FileBadge2Icon,
    tileClass: "bg-[#fef3c7] text-[#b45309]",
    badgeClass: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
  },
  {
    icon: ShieldCheckIcon,
    tileClass: "bg-[#e0f2fe] text-[#0369a1]",
    badgeClass: "bg-[#f0f9ff] text-[#0369a1] border-[#bae6fd]",
  },
  {
    icon: FileBadge2Icon,
    tileClass: "bg-[#fae8ff] text-[#a21caf]",
    badgeClass: "bg-[#fdf4ff] text-[#a21caf] border-[#f5d0fe]",
  },
];

export function getCategoryVisual(
  categoryName: string | null | undefined
): CategoryVisual {
  const normalized = categoryName?.trim() ?? "";
  for (const preset of CATEGORY_PRESETS) {
    if (preset.match.test(normalized)) {
      return preset.visual;
    }
  }

  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) % FALLBACK_TILES.length;
  }
  return FALLBACK_TILES[Math.abs(hash) % FALLBACK_TILES.length];
}

export function getMemberAvatarTint(name: string): string {
  const palette = [
    "bg-[#eef6c7] text-[#365314]",
    "bg-[#dceafe] text-[#1e40af]",
    "bg-[#ece8ff] text-[#5b21b6]",
    "bg-[#fde5d8] text-[#9a3412]",
    "bg-[#dcfce7] text-[#166534]",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 33 + name.charCodeAt(i)) % palette.length;
  }
  return palette[Math.abs(hash) % palette.length];
}
