import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Thẻ KPI của dashboard quản trị (plan dashboard-giay §6.2). */
export function StatCard({
  testId,
  title,
  scope,
  value,
  note
}: {
  testId: string;
  title: string;
  scope: string;
  value: string;
  note: ReactNode;
}) {
  return (
    <Card data-testid={testId} className="gap-3 py-5">
      <CardHeader className="items-center">
        <CardTitle className="text-muted-foreground text-sm font-medium">{title}</CardTitle>
        <CardAction>
          <Badge variant="secondary" className="font-normal">
            {scope}
          </Badge>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-1.5">
        <p
          data-testid="dashboard-stat-value"
          className="text-2xl font-bold tracking-tight tabular-nums"
        >
          {value}
        </p>
        <div className="text-muted-foreground text-sm">{note}</div>
      </CardContent>
    </Card>
  );
}
