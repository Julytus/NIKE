import { infiniteQueryOptions, mutationOptions, queryOptions } from "@tanstack/react-query";

import { apiErrorOf } from "@/lib/axios/error";
import {
  cancelShopOrder,
  checkShopOrderPayment,
  createShopOrder,
  getMyShopOrders,
  getShopOrder
} from "@/lib/axios/shop-order";
import { queryClient } from "@/lib/tanstack/query-client";
import type { ShopOrderDTO } from "@/lib/types/shop-order";

/** Gốc mọi cache đơn hàng; nằm trong danh sách xoá khi đổi / thoát tài khoản (`options/account.ts`). */
export const SHOP_ORDER_QUERY_KEY = ["shop-order"] as const;
/** `my-list` (plan don-cua-toi §6.2). Tách nhánh "detail" / "my-list" để mã đơn bất kỳ không đè lên danh sách. */
export const MY_SHOP_ORDERS_QUERY_KEY = [...SHOP_ORDER_QUERY_KEY, "my-list"] as const;
const detailKey = (code: string) => [...SHOP_ORDER_QUERY_KEY, "detail", code] as const;

/** Số đơn mỗi lần tải ở `/orders` ("Load More", plan don-cua-toi §6.2). */
export const MY_ORDERS_PAGE_SIZE = 10;

/**
 * Một đơn theo mã (trang xác nhận plan dat-hang §6.8, chi tiết `/orders/$code` plan don-cua-toi §6.3).
 * 404 (không có / của người khác) không thử lại; lỗi khác thử lại 1 lần. `/checkout` nạp sẵn đơn vừa tạo vào key này.
 */
export const createShopOrderQueryOptions = (code: string) =>
  queryOptions({
    queryKey: detailKey(code),
    queryFn: () => getShopOrder(code),
    staleTime: 60_000,
    retry: (failureCount, error) => apiErrorOf(error).status !== 404 && failureCount < 1
  });

/** Chu kỳ hỏi lại trạng thái thanh toán khi đơn payOS còn chờ trả (plan thanh-toan-payos §6.2). */
export const PAYMENT_CHECK_INTERVAL_MS = 5_000;

/**
 * Hỏi trạng thái thanh toán của đơn payOS đang chờ (plan thanh-toan-payos §6.2): chạy ngay khi mở trang kết quả và mỗi
 * 5 giây. Kết quả ghi đè cache `get` của đơn, nên khi đơn rời `PENDING_PAYMENT` trang tự đổi trạng thái và component
 * tắt query này (`enabled`). Đơn đổi trạng thái thì làm mới `/orders`. Lỗi (cổng / mạng) bỏ qua, lượt sau hỏi lại.
 */
export const createPaymentCheckQueryOptions = (order: Pick<ShopOrderDTO, "id" | "code">) =>
  queryOptions({
    queryKey: [...SHOP_ORDER_QUERY_KEY, "payment-check", order.id, order.code],
    queryFn: async () => {
      const checked = await checkShopOrderPayment(order.id);
      queryClient.setQueryData(detailKey(checked.code), checked);
      if (checked.status !== "PENDING_PAYMENT") {
        void queryClient.invalidateQueries({ queryKey: MY_SHOP_ORDERS_QUERY_KEY });
      }
      return checked;
    },
    refetchInterval: PAYMENT_CHECK_INTERVAL_MS,
    // Tab ẩn vẫn hỏi: khách thường trả bằng app ngân hàng trên điện thoại, quay lại tab thấy kết quả ngay
    refetchIntervalInBackground: true,
    staleTime: 0,
    gcTime: 0,
    retry: false
  });

/** Danh sách đơn của tôi, tải thêm bằng nút "Load More" (plan don-cua-toi §6.2). */
export const myShopOrdersInfiniteOptions = infiniteQueryOptions({
  queryKey: MY_SHOP_ORDERS_QUERY_KEY,
  queryFn: ({ pageParam }) => getMyShopOrders(pageParam, MY_ORDERS_PAGE_SIZE),
  initialPageParam: 1,
  getNextPageParam: (last, pages) => {
    const loaded = pages.reduce((n, p) => n + p.items.length, 0);
    return loaded < last.total && last.items.length > 0 ? last.page + 1 : undefined;
  },
  retry: 1
});

/** Đặt đơn: lỗi hiện ngay trên nút "Place Order" (`checkout-error`), nên tắt toast (§6.7 bước 4). */
export const createShopOrderMutationOptions = mutationOptions({
  mutationFn: createShopOrder,
  // Mặc định "online": mất mạng thì mutation bị tạm dừng (nút kẹt "Placing Order…") rồi tự gửi khi có mạng
  // lại, khách không bấm. "always": gửi ngay → lỗi mạng → hiện lỗi kết nối (kiem-thu-hoi-quy TC-04).
  networkMode: "always",
  meta: {
    silentError: true,
    // Đơn mới phải hiện ở `/orders` (plan don-cua-toi §6.2)
    invalidatesQuery: [MY_SHOP_ORDERS_QUERY_KEY]
  }
});

/**
 * Khách huỷ đơn (plan don-cua-toi §6.3). Thành công: ghi đơn mới vào cache chi tiết, toast "Order cancelled".
 * Lỗi (vd đơn vừa được xác nhận): `MutationCache` toast nguyên văn message backend, rồi tải lại đơn.
 * Cả hai trường hợp đều làm mới `my-list`.
 */
export const cancelShopOrderMutationOptions = mutationOptions({
  mutationFn: (order: Pick<ShopOrderDTO, "id" | "code">) => cancelShopOrder(order.id),
  networkMode: "always",
  onSuccess: (order) => queryClient.setQueryData(detailKey(order.code), order),
  onError: (_err, order) => queryClient.invalidateQueries({ queryKey: detailKey(order.code) }),
  meta: {
    successMessage: "Order cancelled",
    invalidatesQuery: [MY_SHOP_ORDERS_QUERY_KEY]
  }
});
