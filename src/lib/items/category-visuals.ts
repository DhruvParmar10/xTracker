import {
  AwardIcon,
  BabyIcon,
  BikeIcon,
  BookOpenIcon,
  BriefcaseIcon,
  Building2Icon,
  CalendarCheckIcon,
  CarIcon,
  CreditCardIcon,
  FileBadge2Icon,
  FileTextIcon,
  GraduationCapIcon,
  HeartPulseIcon,
  HomeIcon,
  IdCardIcon,
  KeyRoundIcon,
  LandmarkIcon,
  LockIcon,
  PawPrintIcon,
  PillIcon,
  PlaneIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  SmartphoneIcon,
  StethoscopeIcon,
  TagIcon,
  WalletIcon,
  WifiIcon,
  WrenchIcon,
  ZapIcon,
  type LucideIcon,
} from "lucide-react";

export const CATEGORY_ICON_KEYS = [
  "book-open",
  "id-card",
  "car",
  "bike",
  "shield-check",
  "heart-pulse",
  "stethoscope",
  "pill",
  "credit-card",
  "landmark",
  "wallet",
  "receipt",
  "home",
  "building-2",
  "file-badge",
  "file-text",
  "briefcase",
  "graduation-cap",
  "plane",
  "zap",
  "wifi",
  "smartphone",
  "wrench",
  "key-round",
  "calendar-check",
  "award",
  "paw-print",
  "baby",
  "lock",
  "tag",
] as const;

export type CategoryIconKey = (typeof CATEGORY_ICON_KEYS)[number];

export type CategoryIconOption = {
  key: CategoryIconKey;
  label: string;
  icon: LucideIcon;
  keywords: string;
};

export const CATEGORY_ICON_OPTIONS: readonly CategoryIconOption[] = [
  {
    key: "book-open",
    label: "Passport / Book",
    icon: BookOpenIcon,
    keywords: "passport book travel id document",
  },
  {
    key: "id-card",
    label: "ID / Licence",
    icon: IdCardIcon,
    keywords: "id licence license driving card identity",
  },
  {
    key: "car",
    label: "Car / Vehicle",
    icon: CarIcon,
    keywords: "car vehicle auto rc insurance puc",
  },
  {
    key: "bike",
    label: "Bike / Scooter",
    icon: BikeIcon,
    keywords: "bike scooter motorcycle two wheeler vehicle",
  },
  {
    key: "shield-check",
    label: "Shield / Insurance",
    icon: ShieldCheckIcon,
    keywords: "shield insurance puc emission protection warranty",
  },
  {
    key: "heart-pulse",
    label: "Health",
    icon: HeartPulseIcon,
    keywords: "health medical insurance policy wellness",
  },
  {
    key: "stethoscope",
    label: "Medical Checkup",
    icon: StethoscopeIcon,
    keywords: "doctor checkup clinic dental medical",
  },
  {
    key: "pill",
    label: "Prescription",
    icon: PillIcon,
    keywords: "pill medicine prescription pharmacy",
  },
  {
    key: "credit-card",
    label: "Payment Card",
    icon: CreditCardIcon,
    keywords: "credit debit card bank payment atm visa mastercard",
  },
  {
    key: "landmark",
    label: "Bank / Tax",
    icon: LandmarkIcon,
    keywords: "bank tax finance govt government legal",
  },
  {
    key: "wallet",
    label: "Wallet / Billing",
    icon: WalletIcon,
    keywords: "wallet billing money membership fee",
  },
  {
    key: "receipt",
    label: "Receipt / Bill",
    icon: ReceiptIcon,
    keywords: "receipt invoice bill payment tax",
  },
  {
    key: "home",
    label: "Home / Lease",
    icon: HomeIcon,
    keywords: "home house rent lease property mortgage",
  },
  {
    key: "building-2",
    label: "Building / Office",
    icon: Building2Icon,
    keywords: "building office apartment flat commercial",
  },
  {
    key: "file-badge",
    label: "Certificate",
    icon: FileBadge2Icon,
    keywords: "certificate badge permit registration licence",
  },
  {
    key: "file-text",
    label: "Document",
    icon: FileTextIcon,
    keywords: "document file paper contract agreement",
  },
  {
    key: "briefcase",
    label: "Work / Business",
    icon: BriefcaseIcon,
    keywords: "work business job contract employment",
  },
  {
    key: "graduation-cap",
    label: "Education",
    icon: GraduationCapIcon,
    keywords: "education school college study degree fee",
  },
  {
    key: "plane",
    label: "Visa / Travel",
    icon: PlaneIcon,
    keywords: "plane flight visa travel trip immigration",
  },
  {
    key: "zap",
    label: "Utilities / Power",
    icon: ZapIcon,
    keywords: "zap power electricity energy gas utility",
  },
  {
    key: "wifi",
    label: "Internet / Telecom",
    icon: WifiIcon,
    keywords: "wifi internet broadband telecom plan",
  },
  {
    key: "smartphone",
    label: "Phone / Device",
    icon: SmartphoneIcon,
    keywords: "phone mobile device warranty recharge plan",
  },
  {
    key: "wrench",
    label: "Service / Maintenance",
    icon: WrenchIcon,
    keywords: "wrench service maintenance repair warranty amc",
  },
  {
    key: "key-round",
    label: "Keys / Access",
    icon: KeyRoundIcon,
    keywords: "key locker safe access permit pass",
  },
  {
    key: "calendar-check",
    label: "Subscription",
    icon: CalendarCheckIcon,
    keywords: "calendar subscription renewal appointment plan",
  },
  {
    key: "award",
    label: "Warranty / Award",
    icon: AwardIcon,
    keywords: "award warranty membership certification",
  },
  {
    key: "paw-print",
    label: "Pet / Vet",
    icon: PawPrintIcon,
    keywords: "pet dog cat vet vaccine vaccination",
  },
  {
    key: "baby",
    label: "Family / Kids",
    icon: BabyIcon,
    keywords: "baby child kid family birth school",
  },
  {
    key: "lock",
    label: "Security / Vault",
    icon: LockIcon,
    keywords: "lock security password safe vault",
  },
  {
    key: "tag",
    label: "Other / General",
    icon: TagIcon,
    keywords: "tag other general misc label",
  },
] as const;

const CATEGORY_ICON_MAP = new Map<string, LucideIcon>(
  CATEGORY_ICON_OPTIONS.map((option) => [option.key, option.icon])
);

export function isCategoryIconKey(
  value: string | null | undefined
): value is CategoryIconKey {
  return typeof value === "string" && CATEGORY_ICON_MAP.has(value);
}

export function getCategoryIconByKey(
  key: string | null | undefined
): LucideIcon | null {
  if (!key) {
    return null;
  }
  return CATEGORY_ICON_MAP.get(key) ?? null;
}

export type CategoryVisual = {
  icon: LucideIcon;
  tileClass: string;
  badgeClass: string;
  blockClass: string;
  dotClass: string;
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
      blockClass: "bg-[#3b82f6]",
      dotClass: "bg-[#3b82f6]",
    },
  },
  {
    match: /licen[cs]e|driving/i,
    visual: {
      icon: IdCardIcon,
      tileClass: "bg-[#eef6c7] text-[#3f6212]",
      badgeClass: "bg-[#f7fee7] text-[#3f6212] border-[#d9f99d]",
      blockClass: "bg-[#9fd92b]",
      dotClass: "bg-[#9fd92b]",
    },
  },
  {
    match: /\b(?:vehicle|car|auto)\b/i,
    visual: {
      icon: CarIcon,
      tileClass: "bg-[#fde5d8] text-[#c2410c]",
      badgeClass: "bg-[#fff7ed] text-[#c2410c] border-[#fed7aa]",
      blockClass: "bg-[#fb923c]",
      dotClass: "bg-[#fb923c]",
    },
  },
  {
    match: /\bpuc\b|pollution|emission/i,
    visual: {
      icon: ShieldCheckIcon,
      tileClass: "bg-[#dcfce7] text-[#15803d]",
      badgeClass: "bg-[#f0fdf4] text-[#15803d] border-[#bbf7d0]",
      blockClass: "bg-[#22c55e]",
      dotClass: "bg-[#22c55e]",
    },
  },
  {
    match: /health|medical/i,
    visual: {
      icon: HeartPulseIcon,
      tileClass: "bg-[#ece8ff] text-[#6d28d9]",
      badgeClass: "bg-[#f5f3ff] text-[#6d28d9] border-[#ddd6fe]",
      blockClass: "bg-[#8b5cf6]",
      dotClass: "bg-[#8b5cf6]",
    },
  },
];

const FALLBACK_TILES: CategoryVisual[] = [
  {
    icon: FileBadge2Icon,
    tileClass: "bg-[#fef3c7] text-[#b45309]",
    badgeClass: "bg-[#fffbeb] text-[#b45309] border-[#fde68a]",
    blockClass: "bg-[#f59e0b]",
    dotClass: "bg-[#f59e0b]",
  },
  {
    icon: ShieldCheckIcon,
    tileClass: "bg-[#e0f2fe] text-[#0369a1]",
    badgeClass: "bg-[#f0f9ff] text-[#0369a1] border-[#bae6fd]",
    blockClass: "bg-[#0ea5e9]",
    dotClass: "bg-[#0ea5e9]",
  },
  {
    icon: FileBadge2Icon,
    tileClass: "bg-[#fae8ff] text-[#a21caf]",
    badgeClass: "bg-[#fdf4ff] text-[#a21caf] border-[#f5d0fe]",
    blockClass: "bg-[#d946ef]",
    dotClass: "bg-[#d946ef]",
  },
  {
    icon: FileBadge2Icon,
    tileClass: "bg-[#ffe4e6] text-[#be123c]",
    badgeClass: "bg-[#fff1f2] text-[#be123c] border-[#fecdd3]",
    blockClass: "bg-[#f43f5e]",
    dotClass: "bg-[#f43f5e]",
  },
  {
    icon: ShieldCheckIcon,
    tileClass: "bg-[#ccfbf1] text-[#0f766e]",
    badgeClass: "bg-[#f0fdfa] text-[#0f766e] border-[#99f6e4]",
    blockClass: "bg-[#14b8a6]",
    dotClass: "bg-[#14b8a6]",
  },
  {
    icon: FileBadge2Icon,
    tileClass: "bg-[#e0e7ff] text-[#4338ca]",
    badgeClass: "bg-[#eef2ff] text-[#4338ca] border-[#c7d2fe]",
    blockClass: "bg-[#6366f1]",
    dotClass: "bg-[#6366f1]",
  },
  {
    icon: FileBadge2Icon,
    tileClass: "bg-[#fce7f3] text-[#be185d]",
    badgeClass: "bg-[#fdf2f8] text-[#be185d] border-[#fbcfe8]",
    blockClass: "bg-[#ec4899]",
    dotClass: "bg-[#ec4899]",
  },
  {
    icon: ShieldCheckIcon,
    tileClass: "bg-[#cffafe] text-[#0e7490]",
    badgeClass: "bg-[#ecfeff] text-[#0e7490] border-[#a5f3fc]",
    blockClass: "bg-[#06b6d4]",
    dotClass: "bg-[#06b6d4]",
  },
];

function hashCategoryName(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getCategoryVisual(
  categoryName: string | null | undefined,
  iconKey?: string | null
): CategoryVisual {
  const normalized = categoryName?.trim() ?? "";
  let baseVisual: CategoryVisual | undefined;

  for (const preset of CATEGORY_PRESETS) {
    if (preset.match.test(normalized)) {
      baseVisual = preset.visual;
      break;
    }
  }

  if (!baseVisual) {
    const hash = hashCategoryName(normalized.toLowerCase());
    baseVisual = FALLBACK_TILES[hash % FALLBACK_TILES.length];
  }

  const customIcon = getCategoryIconByKey(iconKey);
  return customIcon ? { ...baseVisual, icon: customIcon } : baseVisual;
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
