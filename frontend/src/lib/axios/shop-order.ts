import axiosInstance from "@/lib/axios/instance";
import type { ApiResponse } from "@/lib/types/common";
import type { CreateShopOrderRequest, ShopOrderDTO, ShopOrderPage } from "@/lib/types/shop-order";

/** `POST /shop-order/create` — đặt đơn COD, trừ kho trong một transaction (plan dat-hang §5.1). */
export async function createShopOrder(body: CreateShopOrderRequest): Promise<ShopOrderDTO> {
  const res = await axiosInstance.post<ApiResponse<ShopOrderDTO>>("/shop-order/create", body);
  return res.data.result;
}

/** `GET /shop-order/get?code=` — đơn của chính người đăng nhập (plan dat-hang §5.2). */
export async function getShopOrder(code: string): Promise<ShopOrderDTO> {
  const res = await axiosInstance.get<ApiResponse<ShopOrderDTO>>("/shop-order/get", {
    params: { code }
  });
  return res.data.result;
}

/** `GET /shop-order/my-list?page=&limit=` — đơn của người đăng nhập, mới nhất trước (plan don-cua-toi §5.1). */
export async function getMyShopOrders(page: number, limit: number): Promise<ShopOrderPage> {
  const res = await axiosInstance.get<ApiResponse<ShopOrderPage>>("/shop-order/my-list", {
    params: { page, limit }
  });
  return res.data.result;
}

/** `POST /shop-order/cancel/{id}` — khách huỷ đơn "PLACED", kho được cộng trả (plan don-cua-toi §5.3). */
export async function cancelShopOrder(id: number): Promise<ShopOrderDTO> {
  const res = await axiosInstance.post<ApiResponse<ShopOrderDTO>>(`/shop-order/cancel/${id}`);
  return res.data.result;
}

/**
 * `POST /shop-order/payment-check/{id}` — đơn payOS còn chờ trả thì backend hỏi cổng và cập nhật (đã trả / huỷ /
 * hết hạn); đơn khác trả nguyên (plan thanh-toan-payos §5.2).
 */
export async function checkShopOrderPayment(id: number): Promise<ShopOrderDTO> {
  const res = await axiosInstance.post<ApiResponse<ShopOrderDTO>>(`/shop-order/payment-check/${id}`);
  return res.data.result;
}
