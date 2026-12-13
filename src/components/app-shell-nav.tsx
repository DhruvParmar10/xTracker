"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileTextIcon,
  LayoutDashboardIcon,
  TagsIcon,
  UsersIcon,
} from "lucide-react";
import { cn } from "cn";

type NavItem = {
  href: "/dashboard" | "/items" | "/members" | "/categories";
  label: string;
  adminOnly?: boolean;
  icon: "dashboard" | "items" | "members" | "categories";
};

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { href: "/items", label: "Items", icon: "items" },
  { href: "/members", label: "Members", adminOnly: true, icon: "members" },
  {
    href: "/categories",
    label: "Categories",
    adminOnly: true,
    icon: "categories",
  },
];

function NavIcon({ kind }: { kind: NavItem["icon"] }) {
  switch (kind) {
    case "dashboard":
      return <LayoutDashboardIcon className="size-4 shrink-0" />;
    case "items":
      return <FileTextIcon className="size-4 shrink-0" />;
    case "members":
      return <UsersIcon className="size-4 shrink-0" />;
    case "categories":
      return <TagsIcon className="size-4 shrink-0" />;
  }
}

export function AppShellNav({
  isAdmin,
  variant,
}: {
  isAdmin: boolean;
  variant: "sidebar" | "mobile";
}) {
  const pathname = usePathname();
  const visibleItems = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);

  if (variant === "mobile") {
    return (
      <nav className="flex items-center gap-1 overflow-x-auto pb-1">
        {visibleItems.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-blue-600 text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              )}
            >
              <NavIcon kind={item.icon} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav className="flex flex-col gap-1">
      {visibleItems.map((item) => {
        const active =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-all",
              active
                ? "bg-blue-50 font-semibold text-blue-700 ring-1 ring-blue-200/80"
                : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-950"
            )}
          >
            <span
              className={cn(
                "flex size-7 items-center justify-center rounded-lg transition-colors",
                active
                  ? "bg-blue-600 text-white shadow-xs"
                  : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-800"
              )}
            >
              <NavIcon kind={item.icon} />
            </span>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
