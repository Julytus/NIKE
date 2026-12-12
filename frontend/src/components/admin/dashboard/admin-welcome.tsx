import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AdminWelcomeUser {
  name?: string | null;
  email?: string | null;
  roleName?: string | null;
}

/** Trang chào cho nhân viên không có quyền VIEW `DASHBOARD` (plan dashboard-giay §6.1). */
export function AdminWelcome({ user }: { user?: AdminWelcomeUser | null }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight">
          {user?.name ? `Hi, ${user.name}` : "Hi there"}
        </h1>
        <p className="text-muted-foreground">Pick a feature from the sidebar to get started.</p>
      </div>
      <Card className="max-w-md">
        <CardHeader>
          <CardTitle>Account</CardTitle>
          <CardDescription>Current sign-in details</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-1 text-sm">
          <p>Email: {user?.email ?? "—"}</p>
          <p>Role: {user?.roleName ?? "—"}</p>
        </CardContent>
      </Card>
    </div>
  );
}
