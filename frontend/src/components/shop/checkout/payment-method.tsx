import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { PaymentMethod as PaymentMethodValue } from "@/lib/types/shop-order";
import { cn } from "@/lib/utils";

const HEADING_ID = "checkout-payment-title";

/** Các lựa chọn theo thứ tự hiển thị (plan dat-hang §6.4, thanh-toan-payos §6.1); id = testid. */
const OPTIONS: readonly { value: PaymentMethodValue; id: string; label: string; description: string }[] = [
  {
    value: "COD",
    id: "checkout-payment-cod",
    label: "Cash on Delivery",
    description: "Pay in cash when your order arrives."
  },
  {
    value: "PAYOS",
    id: "checkout-payment-payos",
    label: "Bank Transfer (payOS)",
    description: "Scan a VietQR code with your banking app. Pay within 15 minutes."
  }
];

/**
 * Khối "Payment" (plan dat-hang §6.4, thanh-toan-payos §6.1): `RadioGroup` hai lựa chọn, mặc định "Cash on Delivery".
 * Lựa chọn đang chọn viền đen, lựa chọn kia viền `--sh-border`; phím mũi tên đổi lựa chọn (Radix).
 */
export function PaymentMethod({
  value,
  onChange,
  disabled
}: {
  value: PaymentMethodValue;
  onChange: (value: PaymentMethodValue) => void;
  /** Đang gửi đơn → khoá đổi phương thức */
  disabled?: boolean;
}) {
  return (
    <section data-testid="checkout-payment" aria-labelledby={HEADING_ID} className="flex flex-col gap-4">
      <h2 id={HEADING_ID} className="text-xl font-medium">
        Payment
      </h2>
      <RadioGroup
        aria-label="Payment Method"
        value={value}
        onValueChange={(next) => onChange(next as PaymentMethodValue)}
        disabled={disabled}
        className="gap-3"
      >
        {OPTIONS.map((option) => (
          <label
            key={option.value}
            htmlFor={option.id}
            data-testid={option.id}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-[12px] border p-4",
              value === option.value ? "border-(--sh-fg)" : "border-(--sh-border)",
              disabled && "cursor-not-allowed"
            )}
          >
            <RadioGroupItem
              id={option.id}
              value={option.value}
              aria-labelledby={`${option.id}-label`}
              aria-describedby={`${option.id}-desc`}
              className="mt-0.5 size-5 border-(--sh-fg) text-(--sh-fg) [&_svg]:size-2.5 [&_svg]:fill-(--sh-fg)"
            />
            <span className="flex flex-col gap-0.5">
              <span id={`${option.id}-label`} className="text-base font-medium">
                {option.label}
              </span>
              <span id={`${option.id}-desc`} className="text-sm text-(--sh-muted)">
                {option.description}
              </span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </section>
  );
}
