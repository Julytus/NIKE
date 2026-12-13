import { AccountApi } from './AccountApi.js';
import { ApiClient } from './ApiClient.js';
import { AuthApi } from './AuthApi.js';
import { CartApi } from './CartApi.js';
import { DashboardApi } from './DashboardApi.js';
import { FavoriteApi } from './FavoriteApi.js';
import { OrderAdminApi } from './OrderAdminApi.js';
import { OrderApi } from './OrderApi.js';
import { PaymentApi } from './PaymentApi.js';
import { PermissionApi } from './PermissionApi.js';
import { ProductAdminApi } from './ProductAdminApi.js';
import { ProductApi } from './ProductApi.js';
import { ResourceApi } from './ResourceApi.js';
import { RoleApi } from './RoleApi.js';
import { TestSupportApi } from './TestSupportApi.js';
import { UserAdminApi } from './UserAdminApi.js';

/**
 * Gom các API client dùng chung một `ApiClient` (cùng token).
 * @param {import('@playwright/test').APIRequestContext} request
 * @param {string | null} [token]
 */
export function createApi(request, token = null) {
  const client = new ApiClient(request, { token });
  return {
    client,
    auth: new AuthApi(client),
    account: new AccountApi(client),
    role: new RoleApi(client),
    resource: new ResourceApi(client),
    product: new ProductApi(client),
    productAdmin: new ProductAdminApi(client),
    cart: new CartApi(client),
    favorite: new FavoriteApi(client),
    order: new OrderApi(client),
    orderAdmin: new OrderAdminApi(client),
    payment: new PaymentApi(client),
    permission: new PermissionApi(client),
    dashboard: new DashboardApi(client),
    testSupport: new TestSupportApi(client),
    userAdmin: new UserAdminApi(client),
    /** Đổi token cho mọi API trong nhóm. @param {string | null} t */
    useToken(t) {
      client.setToken(t);
      return this;
    },
  };
}

/** @typedef {ReturnType<typeof createApi>} Api */

export {
  AccountApi,
  ApiClient,
  AuthApi,
  CartApi,
  DashboardApi,
  FavoriteApi,
  OrderAdminApi,
  OrderApi,
  PaymentApi,
  PermissionApi,
  ProductAdminApi,
  ProductApi,
  ResourceApi,
  RoleApi,
  TestSupportApi,
  UserAdminApi,
};
