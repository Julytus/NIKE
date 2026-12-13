package vn.aeoc.business.demo;

import org.mindrot.jbcrypt.BCrypt;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.aeoc.authenticate.service.auth.RoleService;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.favorite.service.FavoriteService;
import vn.aeoc.business.product.service.ProductDetailService;
import vn.aeoc.business.shoporder.service.ShopOrderService;
import vn.aeoc.entity.data.mysql.auth.Role;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.mysql.product.Product;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrderItem;

import java.sql.Timestamp;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * Nạp dữ liệu demo (khách hàng, đơn hàng, yêu thích) vào DB qua các service sở hữu bảng tương ứng
 * (plan du-lieu-demo §3, §5.2, §5.3, §7). Chạy trong một {@code @Transactional}, mỗi lần dùng hạt giống
 * {@link DemoDataGenerator#SEED} mới để hai lần nạp liên tiếp ra cùng số liệu.
 */
@Service
public class DemoDataService {
    private static final String DEMO_PASSWORD = "Admin@123";
    private static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter SEEDED_AT = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss");
    private static final List<String> SUMMARY_STATUSES = List.of(
            ShopOrder.STATUS_PLACED,
            ShopOrder.STATUS_CONFIRMED,
            ShopOrder.STATUS_SHIPPING,
            ShopOrder.STATUS_DELIVERED,
            ShopOrder.STATUS_CANCELLED
    );

    private final ProductDetailService productDetailService;
    private final UserService userService;
    private final RoleService roleService;
    private final ShopOrderService shopOrderService;
    private final FavoriteService favoriteService;
    private final DemoLocaleData localeData;
    private final Clock clock;

    @Autowired
    public DemoDataService(ProductDetailService productDetailService,
                           UserService userService,
                           RoleService roleService,
                           ShopOrderService shopOrderService,
                           FavoriteService favoriteService) {
        this(productDetailService, userService, roleService, shopOrderService, favoriteService,
                DemoLocaleData.load(), Clock.system(DEFAULT_ZONE));
    }

    DemoDataService(ProductDetailService productDetailService,
                    UserService userService,
                    RoleService roleService,
                    ShopOrderService shopOrderService,
                    FavoriteService favoriteService,
                    DemoLocaleData localeData,
                    Clock clock) {
        this.productDetailService = productDetailService;
        this.userService = userService;
        this.roleService = roleService;
        this.shopOrderService = shopOrderService;
        this.favoriteService = favoriteService;
        this.localeData = localeData;
        this.clock = clock;
    }

    /** Bảng {@code shop_order} đã có đơn nào chưa (dùng cho {@link DemoDataRunner}). */
    public boolean hasOrders() {
        return shopOrderService.hasAnyOrder();
    }

    /**
     * Sinh và ghi 36 khách demo, 180 đơn, yêu thích trong một transaction, sau đó đếm lại trực tiếp từ DB.
     */
    @Transactional
    public DemoSummary seed() {
        List<DemoProduct> demoProducts = productDetailService.listPublishedWithSizes().stream()
                .map(DemoDataService::toDemoProduct)
                .toList();
        if (demoProducts.isEmpty()) {
            throw new AppException(ErrorCode.BAD_REQUEST, DemoDataGenerator.NO_PUBLISHED_PRODUCTS);
        }

        Role customerRole = roleService.getDefaultCustomerRole();
        if (customerRole == null || customerRole.getId() == null) {
            throw new AppException(ErrorCode.BAD_REQUEST, "Default customer role not found");
        }

        Set<String> existingPhones = userService.listPhonesExcludingEmail(DemoDataGenerator.EMAIL_DOMAIN);
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        DemoDataGenerator.DemoPlan plan = DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED), now, localeData, demoProducts, existingPhones);

        // Băm mật khẩu Admin@123 đúng một lần cho toàn bộ 36 khách.
        String passwordHash = BCrypt.hashpw(DEMO_PASSWORD, BCrypt.gensalt());
        int[] customerIds = new int[plan.customers().size()];
        for (DemoDataGenerator.DemoCustomer c : plan.customers()) {
            User saved = userService.upsertDemoCustomer(toUserEntity(c, passwordHash, customerRole.getId()));
            customerIds[c.index()] = saved.getId();
        }

        for (DemoDataGenerator.DemoOrder o : plan.orders()) {
            shopOrderService.importOrder(toOrderEntity(o, customerIds[o.customerIndex()]), toItemEntities(o.items()));
        }

        for (DemoDataGenerator.DemoFavorite f : plan.favorites()) {
            favoriteService.importFavorite(customerIds[f.customerIndex()], f.productId(), f.createdTime());
        }

        return buildSummaryFromDb(now);
    }

    private DemoSummary buildSummaryFromDb(LocalDateTime now) {
        String domain = DemoDataGenerator.EMAIL_DOMAIN;
        long customers = userService.countByEmailContains(domain, null);
        long lockedCustomers = userService.countByEmailContains(domain, 0);

        Map<String, Long> rawByStatus = shopOrderService.countByStatusForCustomerEmail(domain);
        Map<String, Long> byStatus = new LinkedHashMap<>();
        long orders = 0L;
        for (String status : SUMMARY_STATUSES) {
            long count = rawByStatus.getOrDefault(status, 0L);
            byStatus.put(status, count);
            orders += count;
        }

        long favorites = favoriteService.countByCustomerEmail(domain);
        long deliveredRevenue = shopOrderService.deliveredRevenueForCustomerEmail(domain);
        return new DemoSummary(
                customers,
                lockedCustomers,
                orders,
                byStatus,
                favorites,
                deliveredRevenue,
                now.format(SEEDED_AT));
    }

    private static DemoProduct toDemoProduct(Product p) {
        List<DemoProduct.DemoSize> sizes = p.getSizes() == null ? List.of() : p.getSizes().stream()
                .map(s -> new DemoProduct.DemoSize(s.getId(), s.getSizeLabel()))
                .toList();
        return new DemoProduct(
                p.getId(),
                p.getSlug(),
                p.getName(),
                p.getSubtitle(),
                p.getPrice(),
                p.getSalePrice(),
                p.getImageUrl(),
                p.getStatus(),
                sizes);
    }

    private static User toUserEntity(DemoDataGenerator.DemoCustomer c, String passwordHash, Integer roleId) {
        User user = new User();
        user.setName(c.name());
        user.setGender(c.gender());
        user.setEmail(c.email());
        user.setPhone(c.phone());
        user.setPassword(passwordHash);
        user.setHasPassword(1);
        user.setRoleId(roleId);
        user.setFirstTime(0);
        user.setActive(c.active());
        user.setCityName(c.cityName());
        user.setSubdistrictName(c.subdistrictName());
        Timestamp regisTs = Timestamp.valueOf(c.regisDate());
        user.setRegisDate(regisTs);
        user.setCreatedAt(Timestamp.valueOf(c.createdAt()));
        return user;
    }

    private static ShopOrder toOrderEntity(DemoDataGenerator.DemoOrder o, int userId) {
        ShopOrder order = new ShopOrder();
        order.setUserId(userId);
        order.setReceiverName(o.receiverName());
        order.setPhone(o.phone());
        order.setAddress(o.address());
        order.setNote(o.note());
        order.setItemCount(o.itemCount());
        order.setSubtotal(o.subtotal());
        order.setShippingFee(o.shippingFee());
        order.setTotal(o.total());
        order.setPaymentMethod(o.paymentMethod());
        order.setStatus(o.status());
        order.setCreatedTime(o.createdTime());
        order.setUpdatedTime(o.updatedTime());
        order.setConfirmedTime(o.confirmedTime());
        order.setShippedTime(o.shippedTime());
        order.setDeliveredTime(o.deliveredTime());
        order.setCancelledTime(o.cancelledTime());
        order.setCancelledBy(o.cancelledBy());
        order.setPaidTime(o.paidTime());
        return order;
    }

    private static List<ShopOrderItem> toItemEntities(List<DemoDataGenerator.DemoOrderItem> items) {
        return items.stream().map(i -> {
            ShopOrderItem item = new ShopOrderItem();
            item.setSizeId(i.sizeId());
            item.setProductId(i.productId());
            item.setProductSlug(i.productSlug());
            item.setProductName(i.productName());
            item.setProductSubtitle(i.productSubtitle());
            item.setSizeLabel(i.sizeLabel());
            item.setImageUrl(i.imageUrl());
            item.setUnitPrice(i.unitPrice());
            item.setQuantity(i.quantity());
            item.setLineTotal(i.lineTotal());
            return item;
        }).toList();
    }
}
