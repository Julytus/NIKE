package vn.aeoc.business.demo;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.cart.ShippingPolicy;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Plan du-lieu-demo §9: TC-08, TC-09, TC-10 — kiểm tra {@link DemoDataGenerator} thuần với 6 sản phẩm giả,
 * {@code now} cố định và {@code vi-VN.json} thật từ classpath.
 * Plan on-dinh-test-chap-chon §9: TC-04 — {@code tc09} kiểm luôn có ≥ 4 đơn PLACED cho ô "To confirm".
 */
class DemoDataGeneratorTest {
    private static final LocalDateTime FIXED_NOW = LocalDateTime.of(2026, 12, 13, 15, 30, 0);
    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[a-z]+\\.[a-z]+\\d{2}\\d*@example\\.com$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^0\\d{9}$");
    private static final Pattern DIACRITIC_PATTERN = Pattern.compile("[À-ỹ]");

    private static DemoLocaleData locale;
    private static List<DemoProduct> sixPublishedProducts;

    @BeforeAll
    static void setUp() {
        locale = DemoLocaleData.load();
        sixPublishedProducts = List.of(
                product(1, "air-force-1-07", "Nike Air Force 1 '07", "Men's Shoes", 2_929_000L, null, "PUBLISHED"),
                product(2, "dunk-low-retro", "Nike Dunk Low Retro", "Men's Shoes", 2_929_000L, 2_490_000L, "PUBLISHED"),
                product(3, "pegasus-41", "Nike Pegasus 41", "Men's Road Running Shoes", 3_829_000L, null, "PUBLISHED"),
                product(4, "air-jordan-1-low", "Air Jordan 1 Low", "Women's Shoes", 3_239_000L, 2_890_000L, "PUBLISHED"),
                product(5, "vomero-18", "Nike Vomero 18", "Men's Road Running Shoes", 4_409_000L, null, "PUBLISHED"),
                product(6, "alphafly-3", "Nike Alphafly 3", "Men's Road Racing Shoes", 7_999_000L, null, "PUBLISHED")
        );
    }

    private static DemoProduct product(int id, String slug, String name, String subtitle,
                                       long price, Long salePrice, String status) {
        List<DemoProduct.DemoSize> sizes = List.of(
                new DemoProduct.DemoSize(id * 100 + 1, "EU 40"),
                new DemoProduct.DemoSize(id * 100 + 2, "EU 41"),
                new DemoProduct.DemoSize(id * 100 + 3, "EU 42"),
                new DemoProduct.DemoSize(id * 100 + 4, "EU 43")
        );
        return new DemoProduct(id, slug, name, subtitle, price, salePrice,
                "http://localhost:9020/nike-public/products/" + slug + "/1.webp", status, sizes);
    }

    @Test
    void tc08_generatorTatDinh() {
        DemoDataGenerator.DemoPlan first = DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED), FIXED_NOW, locale, sixPublishedProducts, Set.of());
        DemoDataGenerator.DemoPlan second = DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED), FIXED_NOW, locale, sixPublishedProducts, Set.of());
        DemoDataGenerator.DemoPlan differentSeed = DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED + 1), FIXED_NOW, locale, sixPublishedProducts, Set.of());

        assertThat(second.customers()).isEqualTo(first.customers());
        assertThat(second.orders()).isEqualTo(first.orders());
        assertThat(second.favorites()).isEqualTo(first.favorites());

        assertThat(differentSeed.customers()).isNotEqualTo(first.customers());
        assertThat(differentSeed.orders()).isNotEqualTo(first.orders());
    }

    @Test
    void tc09_quyTacDonHang() {
        List<DemoProduct> mixedProducts = new ArrayList<>(sixPublishedProducts);
        mixedProducts.add(product(99, "hidden-shoe", "Hidden Shoe", "Men's Shoes", 3_000_000L, null, "HIDDEN"));
        mixedProducts.add(product(100, "draft-shoe", "Draft Shoe", "Men's Shoes", 3_000_000L, null, "DRAFT"));

        DemoDataGenerator.DemoPlan plan = DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED), FIXED_NOW, locale, mixedProducts, Set.of());

        assertThat(plan.customers()).hasSize(36);
        assertThat(plan.orders()).hasSize(180);
        assertThat(plan.orders().stream().filter(o -> ShopOrder.STATUS_PLACED.equals(o.status())).count())
                .as("luôn có đơn chờ xác nhận cho ô To confirm")
                .isGreaterThanOrEqualTo(DemoDataGenerator.RECENT_PLACED_COUNT);

        Set<Integer> publishedIds = Set.of(1, 2, 3, 4, 5, 6);
        Map<Integer, Long> unitPriceByProduct = Map.of(
                1, 2_929_000L,
                2, 2_490_000L, // salePrice
                3, 3_829_000L,
                4, 2_890_000L, // salePrice
                5, 4_409_000L,
                6, 7_999_000L
        );

        Map<Integer, Integer> orderCountByCustomer = new HashMap<>();
        Set<Integer> lockedIndices = new HashSet<>();
        for (DemoDataGenerator.DemoCustomer c : plan.customers()) {
            if (c.active() == 0) {
                lockedIndices.add(c.index());
            }
        }
        assertThat(lockedIndices).hasSize(2);

        LocalDateTime lockedCutoff = FIXED_NOW.minusDays(7);
        LocalDateTime earliestAllowed = FIXED_NOW.minusDays(120);
        LocalDateTime previousCreated = null;

        for (DemoDataGenerator.DemoOrder o : plan.orders()) {
            orderCountByCustomer.merge(o.customerIndex(), 1, Integer::sum);

            assertThat(o.status()).isNotEqualTo(ShopOrder.STATUS_PENDING_PAYMENT);
            assertThat(o.createdTime()).isAfterOrEqualTo(earliestAllowed).isBeforeOrEqualTo(FIXED_NOW);
            assertThat(o.createdTime().getHour()).isBetween(8, 22);
            if (previousCreated != null) {
                assertThat(o.createdTime()).isAfterOrEqualTo(previousCreated);
            }
            previousCreated = o.createdTime();

            if (lockedIndices.contains(o.customerIndex())) {
                assertThat(o.createdTime()).isBefore(lockedCutoff);
            }

            // Dòng hàng & tiền
            assertThat(o.items()).hasSizeBetween(1, 3);
            Set<Integer> sizeIds = new HashSet<>();
            int sumQty = 0;
            long sumSubtotal = 0L;
            for (DemoDataGenerator.DemoOrderItem item : o.items()) {
                assertThat(publishedIds).contains(item.productId());
                assertThat(sizeIds.add(item.sizeId())).as("không trùng size trong đơn").isTrue();
                assertThat(item.quantity()).isIn(1, 2);
                assertThat(item.unitPrice()).isEqualTo(unitPriceByProduct.get(item.productId()));
                assertThat(item.lineTotal()).isEqualTo(item.unitPrice() * item.quantity());
                sumQty += item.quantity();
                sumSubtotal += item.lineTotal();
            }
            assertThat(o.itemCount()).isEqualTo(sumQty);
            assertThat(o.subtotal()).isEqualTo(sumSubtotal);
            assertThat(o.shippingFee()).isEqualTo(ShippingPolicy.feeFor(sumSubtotal));
            assertThat(o.total()).isEqualTo(sumSubtotal + o.shippingFee());

            // Thanh toán
            assertThat(o.paymentMethod()).isIn(ShopOrder.PAYMENT_COD, ShopOrder.PAYMENT_PAYOS);
            if (ShopOrder.PAYMENT_PAYOS.equals(o.paymentMethod())) {
                assertThat(o.paidTime()).isNotNull().isAfterOrEqualTo(o.createdTime()).isBeforeOrEqualTo(FIXED_NOW);
            } else {
                assertThat(o.paidTime()).isNull();
            }

            // Mốc thời gian tăng dần, ≤ now, trạng thái khớp mốc cuối
            assertThat(o.updatedTime()).isAfterOrEqualTo(o.createdTime()).isBeforeOrEqualTo(FIXED_NOW);
            switch (o.status()) {
                case ShopOrder.STATUS_DELIVERED -> {
                    assertThat(o.confirmedTime()).isNotNull().isAfterOrEqualTo(o.createdTime());
                    assertThat(o.shippedTime()).isNotNull().isAfterOrEqualTo(o.confirmedTime());
                    assertThat(o.deliveredTime()).isNotNull().isAfterOrEqualTo(o.shippedTime()).isBeforeOrEqualTo(FIXED_NOW);
                    assertThat(o.cancelledTime()).isNull();
                    assertThat(o.cancelledBy()).isNull();
                    assertThat(o.updatedTime()).isEqualTo(o.deliveredTime());
                }
                case ShopOrder.STATUS_SHIPPING -> {
                    assertThat(o.confirmedTime()).isNotNull().isAfterOrEqualTo(o.createdTime());
                    assertThat(o.shippedTime()).isNotNull().isAfterOrEqualTo(o.confirmedTime()).isBeforeOrEqualTo(FIXED_NOW);
                    assertThat(o.deliveredTime()).isNull();
                    assertThat(o.cancelledTime()).isNull();
                    assertThat(o.updatedTime()).isEqualTo(o.shippedTime());
                }
                case ShopOrder.STATUS_CONFIRMED -> {
                    assertThat(o.confirmedTime()).isNotNull().isAfterOrEqualTo(o.createdTime()).isBeforeOrEqualTo(FIXED_NOW);
                    assertThat(o.shippedTime()).isNull();
                    assertThat(o.deliveredTime()).isNull();
                    assertThat(o.cancelledTime()).isNull();
                    assertThat(o.updatedTime()).isEqualTo(o.confirmedTime());
                }
                case ShopOrder.STATUS_PLACED -> {
                    assertThat(o.confirmedTime()).isNull();
                    assertThat(o.shippedTime()).isNull();
                    assertThat(o.deliveredTime()).isNull();
                    assertThat(o.cancelledTime()).isNull();
                    assertThat(o.updatedTime()).isEqualTo(o.createdTime());
                }
                case ShopOrder.STATUS_CANCELLED -> {
                    assertThat(o.cancelledTime()).isNotNull().isAfterOrEqualTo(o.createdTime()).isBeforeOrEqualTo(FIXED_NOW);
                    assertThat(o.cancelledBy()).isIn(ShopOrder.CANCELLED_BY_CUSTOMER, ShopOrder.CANCELLED_BY_STORE);
                    assertThat(o.shippedTime()).isNull();
                    assertThat(o.deliveredTime()).isNull();
                    if (ShopOrder.CANCELLED_BY_CUSTOMER.equals(o.cancelledBy())) {
                        assertThat(o.confirmedTime()).isNull();
                    } else {
                        assertThat(o.confirmedTime()).isNotNull()
                                .isAfterOrEqualTo(o.createdTime())
                                .isBeforeOrEqualTo(o.cancelledTime());
                    }
                    assertThat(o.updatedTime()).isEqualTo(o.cancelledTime());
                }
                default -> throw new AssertionError("Trạng thái không hợp lệ: " + o.status());
            }
        }

        // Mọi khách active có ≥ 1 đơn.
        for (DemoDataGenerator.DemoCustomer c : plan.customers()) {
            if (c.active() == 1) {
                assertThat(orderCountByCustomer.getOrDefault(c.index(), 0))
                        .as("khách active %s có ít nhất 1 đơn", c.email())
                        .isGreaterThanOrEqualTo(1);
            }
        }

        // Không có sản phẩm PUBLISHED → 400 đúng message plan §5.3.
        List<DemoProduct> hiddenOnly = List.of(
                product(99, "hidden-shoe", "Hidden Shoe", "Men's Shoes", 3_000_000L, null, "HIDDEN"));
        assertThatThrownBy(() -> DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED), FIXED_NOW, locale, hiddenOnly, Set.of()))
                .isInstanceOf(AppException.class)
                .hasMessage(DemoDataGenerator.NO_PUBLISHED_PRODUCTS)
                .extracting("statusCode").isEqualTo(ErrorCode.BAD_REQUEST.getCode());
    }

    @Test
    void tc10_quyTacKhachVaYeuThich() {
        // Lấy SĐT đầu tiên sẽ được sinh ra khi không có existingPhones, rồi truyền làm SĐT đã có để ép tránh trùng.
        String collidingPhone = DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED), FIXED_NOW, locale, sixPublishedProducts, Set.of())
                .customers().get(0).phone();

        DemoDataGenerator.DemoPlan plan = DemoDataGenerator.generate(
                new Random(DemoDataGenerator.SEED), FIXED_NOW, locale, sixPublishedProducts, Set.of(collidingPhone));

        assertThat(plan.customers()).hasSize(36);
        Set<String> emails = new HashSet<>();
        Set<String> phones = new HashSet<>();
        int femaleCount = 0;
        int maleCount = 0;
        int diacriticCount = 0;

        Map<Integer, LocalDateTime> earliestOrderByCustomer = new HashMap<>();
        for (DemoDataGenerator.DemoOrder o : plan.orders()) {
            earliestOrderByCustomer.merge(o.customerIndex(), o.createdTime(),
                    (a, b) -> a.isBefore(b) ? a : b);
        }

        LocalDateTime earliestRegis = FIXED_NOW.minusDays(365);
        for (DemoDataGenerator.DemoCustomer c : plan.customers()) {
            assertThat(emails.add(c.email())).as("email không trùng: %s", c.email()).isTrue();
            assertThat(phones.add(c.phone())).as("SĐT không trùng: %s", c.phone()).isTrue();
            assertThat(c.phone()).isNotEqualTo(collidingPhone);
            assertThat(EMAIL_PATTERN.matcher(c.email()).matches()).as("định dạng email %s", c.email()).isTrue();
            assertThat(PHONE_PATTERN.matcher(c.phone()).matches()).as("định dạng SĐT %s", c.phone()).isTrue();
            assertThat(locale.phonePrefixes()).contains(c.phone().substring(0, 3));

            if (c.gender() == 0) femaleCount++;
            else if (c.gender() == 1) maleCount++;
            if (DIACRITIC_PATTERN.matcher(c.name()).find()) diacriticCount++;

            assertThat(c.regisDate()).isAfterOrEqualTo(earliestRegis).isBeforeOrEqualTo(FIXED_NOW);
            assertThat(c.createdAt()).isEqualTo(c.regisDate());
            LocalDateTime firstOrder = earliestOrderByCustomer.get(c.index());
            if (firstOrder != null) {
                assertThat(c.regisDate()).as("regis_date trước đơn đầu của %s", c.email()).isBefore(firstOrder);
            }
        }

        assertThat(femaleCount).isEqualTo(18);
        assertThat(maleCount).isEqualTo(18);
        assertThat(diacriticCount).isGreaterThanOrEqualTo(30);

        // Yêu thích: 0–8 mỗi khách, không trùng cặp (khách, sản phẩm), created_time trong 90 ngày trước now.
        Set<String> favPairs = new HashSet<>();
        Map<Integer, Integer> favCountByCustomer = new HashMap<>();
        LocalDateTime earliestFav = FIXED_NOW.minusDays(90);
        Set<Integer> publishedIds = Set.of(1, 2, 3, 4, 5, 6);

        for (DemoDataGenerator.DemoFavorite f : plan.favorites()) {
            assertThat(publishedIds).contains(f.productId());
            assertThat(favPairs.add(f.customerIndex() + ":" + f.productId()))
                    .as("không trùng cặp (khách, sản phẩm)").isTrue();
            assertThat(f.createdTime()).isAfterOrEqualTo(earliestFav).isBeforeOrEqualTo(FIXED_NOW);
            favCountByCustomer.merge(f.customerIndex(), 1, Integer::sum);
        }
        for (int i = 0; i < 36; i++) {
            assertThat(favCountByCustomer.getOrDefault(i, 0)).isBetween(0, 8);
        }
    }
}
