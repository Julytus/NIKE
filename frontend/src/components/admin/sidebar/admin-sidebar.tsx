import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  House,
  KeyRound,
  LayoutGrid,
  Package,
  ShieldCheck,
  ShoppingBag,
  Users
} from "lucide-react";
import { Link } from "@tanstack/react-router";

import { NikeSwoosh } from "@/components/brand/nike-swoosh";
import { AdminMain, type AdminNavItem } from "@/components/admin/sidebar/admin-main";
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem
} from "@/components/ui/sidebar";
import { useCanView } from "@/hooks/use-can-view";
import { createOrderStatusCountQueryOptions } from "@/lib/tanstack/options/shop-order-admin";

/**
 * Mục menu theo quyền: `code` khớp cột `resource.code` trong DB, chỉ hiện khi role có quyền VIEW.
 * Chức năng mới (lát sau): thêm nhóm `{ code, title, url, icon }` như các nhóm dưới.
 * Backend vẫn chặn ở API nên đây chỉ là ẩn/hiện UI, không phải lớp bảo vệ.
 *
 * Nhóm "Catalog": quản lý sản phẩm (resource PRODUCT, plan quan-ly-giay §6.1). */
const CATALOG_ITEMS: (AdminNavItem & { code: string })[] = [
  { code: "PRODUCT", title: "Products", url: "/admin/products", icon: Package }
];

/**
 * Nhóm "Hệ thống": tài khoản (resource USER, plan quan-ly-nguoi-dung §6.1) và các trang phân quyền
 * (resource MODULE / RESOURCE / ROLE / PERMISSION, migration V4). */
const SYSTEM_ITEMS: (AdminNavItem & { code: string })[] = [
  { code: "USER", title: "Users", url: "/admin/users", icon: Users },
  { code: "ROLE", title: "Roles", url: "/admin/roles", icon: ShieldCheck },
  { code: "PERMISSION", title: "Permissions", url: "/admin/permissions", icon: KeyRound },
  { code: "RESOURCE", title: "Resources", url: "/admin/resources", icon: Boxes },
  { code: "MODULE", title: "Modules", url: "/admin/modules", icon: LayoutGrid }
];

export function AdminSidebar({ ...props }: React.ComponentProps<typeof Sidebar>) {
  const { canView } = useCanView();
  const canViewOrders = canView("SHOP_ORDER");

  // Không gọi API đếm đơn khi thiếu quyền VIEW SHOP_ORDER (plan quan-ly-don-hang §6.1).
  const { data: orderCounts } = useQuery({
    ...createOrderStatusCountQueryOptions(),
    enabled: canViewOrders
  });
  const pendingOrders = orderCounts?.PLACED ?? 0;

  const navMain: AdminNavItem[] = [
    { title: "Home", url: "/admin", icon: House }
  ];
  const navCatalog = CATALOG_ITEMS.filter((i) => canView(i.code));
  const navSales: AdminNavItem[] = canViewOrders
    ? [
        {
          title: "Orders",
          url: "/admin/orders",
          icon: ShoppingBag,
          badge: {
            count: pendingOrders,
            testId: "admin-orders-pending",
            ariaLabel: `${pendingOrders} orders to confirm`
          }
        }
      ]
    : [];
  const navSystem = SYSTEM_ITEMS.filter((i) => canView(i.code));

  return (
    <Sidebar variant="inset" {...props}>
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild>
              <Link to="/admin">
                <div className="text-sidebar-foreground flex aspect-square size-8 items-center justify-center">
                  <NikeSwoosh className="h-3.5" />
                </div>
                <div className="grid flex-1 text-left leading-tight">
                  <span className="text-base font-medium">Nike</span>
                  <span className="text-muted-foreground text-xs">Admin</span>
                </div>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <AdminMain label="Main" items={navMain} />
        {navCatalog.length > 0 && <AdminMain label="Catalog" items={navCatalog} />}
        {navSales.length > 0 && <AdminMain label="Sales" items={navSales} />}
        {navSystem.length > 0 && <AdminMain label="System" items={navSystem} />}
      </SidebarContent>
    </Sidebar>
  );
}
