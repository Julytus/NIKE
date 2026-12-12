"use client";

import { ChevronRight, type LucideIcon } from "lucide-react";
import { Link, useLocation } from "@tanstack/react-router";

import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem
} from "@/components/ui/sidebar";

export type AdminNavBadge = {
  count: number;
  testId?: string;
  ariaLabel?: string;
};

export type AdminNavItem = {
  title: string;
  /** Bỏ trống với mục cha chỉ dùng để gập/mở nhóm con. */
  url?: string;
  icon: LucideIcon;
  badge?: AdminNavBadge;
  items?: { title: string; url: string }[];
};

/** Một nhóm menu dùng chung cho mọi section sidebar (cùng kiểu chữ, active, spacing). */
export function AdminMain({ label, items }: { label: string; items: AdminNavItem[] }) {
  const { pathname } = useLocation();

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          if (!item.items?.length) {
            const isActive =
              pathname === item.url ||
              (Boolean(item.url) && item.url !== "/admin" && pathname.startsWith(`${item.url}/`));

            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  asChild
                  tooltip={item.title}
                  isActive={isActive}
                  className="font-medium"
                >
                  <Link to={item.url ?? "/"}>
                    <item.icon />
                    <span>{item.title}</span>
                  </Link>
                </SidebarMenuButton>
                {item.badge && item.badge.count > 0 && (
                  <SidebarMenuBadge
                    role="status"
                    data-testid={item.badge.testId}
                    aria-label={item.badge.ariaLabel}
                    className="bg-primary text-primary-foreground peer-hover/menu-button:text-primary-foreground peer-data-[active=true]/menu-button:text-primary-foreground rounded-full px-1.5"
                  >
                    {item.badge.count}
                  </SidebarMenuBadge>
                )}
              </SidebarMenuItem>
            );
          }

          const hasActiveChild = item.items.some((sub) => pathname === sub.url);

          return (
            <Collapsible
              key={item.title}
              asChild
              defaultOpen={hasActiveChild}
              className="group/collapsible"
            >
              <SidebarMenuItem>
                <CollapsibleTrigger asChild>
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={hasActiveChild}
                    className="font-medium"
                  >
                    <item.icon />
                    <span>{item.title}</span>
                    <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                  </SidebarMenuButton>
                </CollapsibleTrigger>
                <CollapsibleContent>
                  <SidebarMenuSub>
                    {item.items.map((sub) => (
                      <SidebarMenuSubItem key={sub.url}>
                        <SidebarMenuSubButton asChild isActive={pathname === sub.url}>
                          <Link to={sub.url}>
                            <span>{sub.title}</span>
                          </Link>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                  </SidebarMenuSub>
                </CollapsibleContent>
              </SidebarMenuItem>
            </Collapsible>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
