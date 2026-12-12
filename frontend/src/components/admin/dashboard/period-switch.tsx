import { Button } from "@/components/ui/button";
import type { DashboardDays } from "@/lib/types/dashboard";

const PERIOD_OPTIONS: readonly { days: DashboardDays; label: string }[] = [
  { days: 7, label: "Last 7 days" },
  { days: 30, label: "Last 30 days" }
];

/** Nhóm nút chọn kỳ 7 / 30 ngày (plan dashboard-giay §6.2). */
export function PeriodSwitch({
  value,
  onChange
}: {
  value: DashboardDays;
  onChange: (days: DashboardDays) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Period"
      className="bg-muted inline-flex items-center gap-1 rounded-full p-1"
    >
      {PERIOD_OPTIONS.map((option) => {
        const active = value === option.days;
        return (
          <Button
            key={option.days}
            type="button"
            size="sm"
            variant={active ? "default" : "ghost"}
            aria-pressed={active}
            onClick={() => onChange(option.days)}
          >
            {option.label}
          </Button>
        );
      })}
    </div>
  );
}
