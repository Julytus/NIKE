import { BarChart3 } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { compactVnd, deliveredOrdersLabel, formatCount, shortDay } from "@/lib/dashboard";
import { formatOrderDate } from "@/lib/shop/order-status";
import type { DashboardDay } from "@/lib/types/dashboard";
import { formatVnd } from "@/lib/utils/money";

const REVENUE_CHART_CONFIG = {
  revenue: {
    label: "Revenue",
    color: "var(--chart-1)"
  }
} satisfies ChartConfig;

interface TooltipEntry {
  payload?: DashboardDay;
}

function RevenueChartTooltip({
  active,
  payload
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipEntry>;
}) {
  if (!active || !payload?.length) return null;
  const day = payload[0]?.payload;
  if (!day) return null;

  return (
    <div
      data-testid="dashboard-chart-tooltip"
      className="border-border/50 bg-background grid min-w-[10rem] gap-1 rounded-lg border px-3 py-2 text-xs shadow-xl"
    >
      <div className="text-foreground font-medium">{formatOrderDate(day.date)}</div>
      <div className="text-foreground font-semibold tabular-nums">{formatVnd(day.revenue)}</div>
      <div className="text-muted-foreground">{deliveredOrdersLabel(day.deliveredOrders)}</div>
    </div>
  );
}

/**
 * Thẻ biểu đồ cột "Revenue by day" (plan dashboard-giay §6.2):
 * - Kỳ chưa có doanh thu: hiện trạng thái rỗng, không render biểu đồ.
 * - Có doanh thu: biểu đồ cột 1 chuỗi `--chart-1` (`aria-hidden`) + bảng `sr-only` đủ `days` dòng.
 */
export function RevenueChart({
  from,
  to,
  revenue,
  daily
}: {
  from: string;
  to: string;
  revenue: number;
  daily: DashboardDay[];
}) {
  const rangeLabel = `${formatOrderDate(from)} – ${formatOrderDate(to)}`;

  return (
    <Card data-testid="dashboard-chart">
      <CardHeader>
        <CardTitle>Revenue by day</CardTitle>
        <CardDescription>{rangeLabel}</CardDescription>
      </CardHeader>
      <CardContent>
        {revenue === 0 ? (
          <Empty
            data-testid="dashboard-chart-empty"
            className="min-h-[280px] border border-dashed"
          >
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <BarChart3 aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle className="text-base">No revenue in this period yet.</EmptyTitle>
              <EmptyDescription>Revenue is counted once an order is delivered.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <>
            <div aria-hidden="true">
              <ChartContainer
                config={REVENUE_CHART_CONFIG}
                className="aspect-auto h-[280px] w-full"
              >
                <BarChart
                  accessibilityLayer={false}
                  data={daily}
                  margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                >
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    minTickGap={24}
                    tickFormatter={shortDay}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    width={48}
                    tickFormatter={compactVnd}
                  />
                  <ChartTooltip
                    cursor={{ fill: "var(--muted)", opacity: 0.5 }}
                    content={<RevenueChartTooltip />}
                  />
                  <Bar
                    dataKey="revenue"
                    fill="var(--color-revenue)"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                    maxBarSize={48}
                  />
                </BarChart>
              </ChartContainer>
            </div>

            <table className="sr-only">
              <caption>Revenue by day</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Revenue</th>
                  <th scope="col">Orders delivered</th>
                </tr>
              </thead>
              <tbody>
                {daily.map((day) => (
                  <tr key={day.date} data-testid="dashboard-day">
                    <td>{formatOrderDate(day.date)}</td>
                    <td>{formatVnd(day.revenue)}</td>
                    <td>{formatCount(day.deliveredOrders)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </CardContent>
    </Card>
  );
}
