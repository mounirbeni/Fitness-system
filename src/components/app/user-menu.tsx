"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LogOutIcon, PlusIcon, UserIcon, CheckIcon, ChevronsUpDownIcon, ShieldIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutAction } from "@/server/actions/auth";
import { switchGymAction } from "@/server/actions/gym";

export function UserMenu({ name, email, role, isPlatformAdmin }: { name: string; email: string; role: string; isPlatformAdmin: boolean }) {
  const t = useTranslations();
  const initials = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-start outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring">
        <span className="grid size-8 place-items-center rounded-full bg-primary/10 text-xs font-semibold text-primary">{initials}</span>
        <span className="hidden text-sm leading-tight sm:block">
          <span className="block font-medium">{name}</span>
          <span className="block text-xs text-muted-foreground">{t(`roles.${role}`)}</span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block truncate font-medium text-foreground">{name}</span>
            <span className="block truncate text-xs font-normal">{email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/account" />}>
          <UserIcon />
          {t("nav.account")}
        </DropdownMenuItem>
        {isPlatformAdmin ? (
          <DropdownMenuItem render={<Link href="/admin" />}>
            <ShieldIcon />
            {t("nav.platformAdmin")}
          </DropdownMenuItem>
        ) : null}
        <DropdownMenuItem variant="destructive" onClick={() => signOutAction()}>
          <LogOutIcon />
          {t("auth.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function GymSwitcher({ current, gyms }: { current: { id: string; name: string; city: string | null }; gyms: { id: string; name: string; role: string }[] }) {
  const t = useTranslations();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="flex w-full items-center gap-2.5 rounded-lg border border-sidebar-border bg-sidebar-accent/40 px-2.5 py-2 text-start outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-sm font-bold text-sidebar-primary-foreground">
          {current.name.slice(0, 1).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">{current.name}</span>
          <span className="block truncate text-xs text-sidebar-foreground/60">{current.city ?? t("nav.myGym")}</span>
        </span>
        <ChevronsUpDownIcon className="size-4 text-sidebar-foreground/50" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("nav.myGyms")}</DropdownMenuLabel>
          {gyms.map((g) => (
            <DropdownMenuItem key={g.id} onClick={() => g.id !== current.id && switchGymAction(g.id)}>
              <span className="flex-1 truncate">{g.name}</span>
              {g.id === current.id ? <CheckIcon className="text-primary" /> : <span className="text-xs text-muted-foreground">{t(`roles.${g.role}`)}</span>}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link href="/onboarding?new=1" />}>
          <PlusIcon />
          {t("nav.addGym")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
