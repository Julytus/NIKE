package vn.aeoc.business.demo;

import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.business.cart.ShippingPolicy;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;

import java.text.Normalizer;
import java.time.DayOfWeek;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Random;
import java.util.Set;

/**
 * Bộ sinh dữ liệu demo thuần (không Spring, không DB) theo toàn bộ quy tắc plan du-lieu-demo §5.2.
 * Dùng chung một {@link Random} theo thứ tự cố định: khách hàng (36) → đơn hàng (180, tăng dần theo
 * {@code createdTime}) → yêu thích, để cùng hạt giống và cùng {@code now} luôn cho ra cùng dữ liệu.
 */
public final class DemoDataGenerator {
    public static final long SEED = 20261213L;
    public static final String EMAIL_DOMAIN = "@example.com";
    public static final int CUSTOMER_COUNT = 36;
    public static final int LOCKED_CUSTOMER_COUNT = 2;
    public static final int ORDER_COUNT = 180;
    public static final int ORDER_SPAN_DAYS = 120;
    public static final int REGIS_SPAN_DAYS = 365;
    public static final int FAVORITE_SPAN_DAYS = 90;
    public static final int LOCKED_QUIET_DAYS = 7;
    /** Số đơn đặt 2–9 phút trước lúc nạp: luôn còn PLACED để ô "To confirm" của dashboard không bằng 0. */
    public static final int RECENT_PLACED_COUNT = 4;
    public static final String NO_PUBLISHED_PRODUCTS = "No published products to build demo orders";

    private static final String PUBLISHED = "PUBLISHED";
    private static final double[] HOT_WEIGHTS = {26, 19, 15, 11, 8, 6, 5, 4.5, 4, 3.5, 3, 2.5, 2};

    private DemoDataGenerator() {
    }

    public record DemoPlan(
            List<DemoCustomer> customers,
            List<DemoOrder> orders,
            List<DemoFavorite> favorites
    ) {
    }

    public record DemoCustomer(
            int index,
            String name,
            int gender,
            String email,
            String phone,
            int active,
            String cityName,
            String subdistrictName,
            LocalDateTime regisDate,
            LocalDateTime createdAt
    ) {
    }

    public record DemoOrder(
            int customerIndex,
            String receiverName,
            String phone,
            String address,
            String note,
            int itemCount,
            long subtotal,
            long shippingFee,
            long total,
            String paymentMethod,
            String status,
            LocalDateTime createdTime,
            LocalDateTime updatedTime,
            LocalDateTime confirmedTime,
            LocalDateTime shippedTime,
            LocalDateTime deliveredTime,
            LocalDateTime cancelledTime,
            String cancelledBy,
            LocalDateTime paidTime,
            List<DemoOrderItem> items
    ) {
    }

    public record DemoOrderItem(
            int sizeId,
            int productId,
            String productSlug,
            String productName,
            String productSubtitle,
            String sizeLabel,
            String imageUrl,
            long unitPrice,
            int quantity,
            long lineTotal
    ) {
    }

    public record DemoFavorite(
            int customerIndex,
            int productId,
            LocalDateTime createdTime
    ) {
    }

    private static final class CustomerDraft {
        final int index;
        final String name;
        final int gender;
        final String email;
        final String phone;
        final int active;
        final DemoLocaleData.Address address;
        LocalDateTime regisDate;

        CustomerDraft(int index, String name, int gender, String email, String phone, int active,
                      DemoLocaleData.Address address, LocalDateTime regisDate) {
            this.index = index;
            this.name = name;
            this.gender = gender;
            this.email = email;
            this.phone = phone;
            this.active = active;
            this.address = address;
            this.regisDate = regisDate;
        }
    }

    /** Sinh trọn bộ kế hoạch khách hàng, đơn hàng và yêu thích theo §5.2. */
    public static DemoPlan generate(Random random,
                                    LocalDateTime rawNow,
                                    DemoLocaleData locale,
                                    List<DemoProduct> rawProducts,
                                    Set<String> existingPhones) {
        LocalDateTime now = rawNow.truncatedTo(ChronoUnit.SECONDS);
        List<DemoProduct> products = rawProducts == null ? List.of() : rawProducts.stream()
                .filter(p -> p != null && PUBLISHED.equals(p.status()) && p.sizes() != null && !p.sizes().isEmpty())
                .toList();
        if (products.isEmpty()) {
            throw new AppException(ErrorCode.BAD_REQUEST, NO_PUBLISHED_PRODUCTS);
        }

        // Bước 1: sinh 36 khách hàng (18 nữ = 0, 18 nam = 1; đúng 2 khách active = 0).
        List<CustomerDraft> drafts = generateCustomers(random, now, locale, existingPhones);

        // Bước 2: sinh 180 đơn hàng theo createdTime tăng dần.
        List<LocalDateTime> createdTimes = generateOrderTimes(random, now);
        int[] customerPerOrder = assignCustomersToOrders(random, now, createdTimes);
        double[] productWeights = buildProductWeights(random, products.size());

        List<Set<Integer>> purchasedByCustomer = new ArrayList<>(CUSTOMER_COUNT);
        LocalDateTime[] earliestOrderByCustomer = new LocalDateTime[CUSTOMER_COUNT];
        for (int i = 0; i < CUSTOMER_COUNT; i++) {
            purchasedByCustomer.add(new LinkedHashSet<>());
        }

        List<DemoOrder> orders = new ArrayList<>(ORDER_COUNT);
        for (int k = 0; k < ORDER_COUNT; k++) {
            LocalDateTime createdTime = createdTimes.get(k);
            int customerIdx = customerPerOrder[k];
            CustomerDraft customer = drafts.get(customerIdx);
            if (earliestOrderByCustomer[customerIdx] == null) {
                earliestOrderByCustomer[customerIdx] = createdTime;
            }
            DemoOrder order = generateOrder(random, now, locale, products, productWeights, customer, createdTime,
                    purchasedByCustomer.get(customerIdx));
            orders.add(order);
        }

        // Đảm bảo regisDate / createdAt luôn trước đơn đầu tiên của khách đó và vẫn trong 365 ngày trước now.
        LocalDateTime minRegis = now.minusDays(REGIS_SPAN_DAYS);
        List<DemoCustomer> customers = new ArrayList<>(CUSTOMER_COUNT);
        for (int i = 0; i < CUSTOMER_COUNT; i++) {
            CustomerDraft d = drafts.get(i);
            LocalDateTime earliest = earliestOrderByCustomer[i];
            if (earliest != null && !d.regisDate.isBefore(earliest)) {
                long availableSeconds = ChronoUnit.SECONDS.between(minRegis, earliest) - 3600L;
                long beforeFirst = availableSeconds > 0
                        ? 3600L + randomLong(random, 0L, availableSeconds)
                        : 60L;
                LocalDateTime adjusted = earliest.minusSeconds(beforeFirst);
                d.regisDate = adjusted.isBefore(minRegis) ? minRegis : adjusted;
            }
            customers.add(new DemoCustomer(
                    d.index,
                    d.name,
                    d.gender,
                    d.email,
                    d.phone,
                    d.active,
                    d.address.city(),
                    d.address.ward(),
                    d.regisDate,
                    d.regisDate));
        }

        // Bước 3: sinh yêu thích (0–8 sản phẩm PUBLISHED / khách, ưu tiên sản phẩm đã mua).
        List<DemoFavorite> favorites = generateFavorites(random, now, customers, products, purchasedByCustomer);

        return new DemoPlan(List.copyOf(customers), List.copyOf(orders), List.copyOf(favorites));
    }

    private static List<CustomerDraft> generateCustomers(Random random,
                                                         LocalDateTime now,
                                                         DemoLocaleData locale,
                                                         Set<String> existingPhones) {
        List<Integer> genders = new ArrayList<>(CUSTOMER_COUNT);
        for (int i = 0; i < CUSTOMER_COUNT / 2; i++) {
            genders.add(0);
            genders.add(1);
        }
        Collections.shuffle(genders, random);

        Set<String> usedEmails = new HashSet<>();
        Set<String> usedPhones = new HashSet<>();
        if (existingPhones != null) {
            usedPhones.addAll(existingPhones);
        }

        int activeCount = CUSTOMER_COUNT - LOCKED_CUSTOMER_COUNT;
        List<CustomerDraft> drafts = new ArrayList<>(CUSTOMER_COUNT);
        for (int i = 0; i < CUSTOMER_COUNT; i++) {
            int gender = genders.get(i);
            String family = pick(random, locale.familyNames());
            String given = pick(random, gender == 0 ? locale.femaleNames() : locale.maleNames());
            String fullName = family + " " + given;

            int birthYear = 1985 + random.nextInt(21);
            String email = uniqueEmail(given, family, birthYear % 100, usedEmails);
            String phone = uniquePhone(random, locale.phonePrefixes(), usedPhones);
            DemoLocaleData.Address address = pick(random, locale.addresses());
            int active = i < activeCount ? 1 : 0;

            LocalDateTime regisDate = now.minusSeconds(randomLong(random, 86400L, REGIS_SPAN_DAYS * 86400L));
            drafts.add(new CustomerDraft(i, fullName, gender, email, phone, active, address, regisDate));
        }
        return drafts;
    }

    private static List<LocalDateTime> generateOrderTimes(Random random, LocalDateTime now) {
        double[] dayWeights = new double[ORDER_SPAN_DAYS];
        for (int d = 0; d < ORDER_SPAN_DAYS; d++) {
            double recency = 1.0 + 2.5 * (1.0 - (double) d / (ORDER_SPAN_DAYS - 1));
            DayOfWeek dow = now.minusDays(d).getDayOfWeek();
            double weekendBoost = (dow == DayOfWeek.SATURDAY || dow == DayOfWeek.SUNDAY) ? 1.45 : 1.0;
            dayWeights[d] = recency * weekendBoost;
        }

        List<LocalDateTime> times = new ArrayList<>(ORDER_COUNT);
        for (int k = 0; k < ORDER_COUNT; k++) {
            if (k < RECENT_PLACED_COUNT) {
                // Sớm hơn mốc sớm nhất của mọi bước sau (khách huỷ +10 phút, xác nhận +60 phút) → chắc chắn PLACED.
                times.add(now.minusSeconds(120L + random.nextInt(7 * 60 + 1)));
                continue;
            }
            int dayIndex = pickWeightedIndex(random, dayWeights);
            long ageSeconds;
            if (dayIndex == 0) {
                // 15 phút – 12 giờ trước now để có cả đơn mới (PLACED / CONFIRMED) và đảm bảo paidTime <= now.
                ageSeconds = 15L * 60L + random.nextInt(12 * 3600 - 15 * 60);
            } else {
                ageSeconds = (dayIndex - 1L) * 86400L + 12L * 3600L + random.nextInt(86400);
            }
            LocalDateTime candidate = now.minusSeconds(ageSeconds);
            // Đưa giờ đặt về khoảng 8:00–22:59:59 bằng cách lùi về quá khứ nên không bao giờ vượt quá now.
            if (candidate.getHour() >= 23) {
                candidate = candidate.minusHours(1);
            } else if (candidate.getHour() < 8) {
                candidate = candidate.minusHours(9);
            }
            times.add(candidate);
        }
        Collections.sort(times);
        return times;
    }

    /**
     * Gán khách cho từng đơn (đã xếp theo {@code createdTime} tăng dần):
     * mọi khách active có ≥ 1 đơn, ~20% khách đặt nhiều (≥ 8 đơn), 2 khách khoá không có đơn trong 7 ngày cuối.
     */
    private static int[] assignCustomersToOrders(Random random, LocalDateTime now, List<LocalDateTime> createdTimes) {
        int activeCount = CUSTOMER_COUNT - LOCKED_CUSTOMER_COUNT;
        int vipCount = 7; // ~20% của 36 khách

        double[] allWeights = new double[CUSTOMER_COUNT];
        double[] activeWeights = new double[activeCount];
        for (int i = 0; i < CUSTOMER_COUNT; i++) {
            double w;
            if (i < vipCount) {
                w = 11.0;
            } else if (i < activeCount) {
                w = 2.5;
            } else {
                w = 2.0;
            }
            allWeights[i] = w;
            if (i < activeCount) {
                activeWeights[i] = w;
            }
        }

        int[] assigned = new int[ORDER_COUNT];
        for (int k = 0; k < ORDER_COUNT; k++) {
            assigned[k] = -1;
        }

        // Đảm bảo 34 khách active mỗi người có ít nhất 1 đơn.
        List<Integer> slots = new ArrayList<>(ORDER_COUNT);
        for (int k = 0; k < ORDER_COUNT; k++) {
            slots.add(k);
        }
        Collections.shuffle(slots, random);
        for (int i = 0; i < activeCount; i++) {
            assigned[slots.get(i)] = i;
        }

        // Các đơn còn lại: trong 7 ngày cuối chỉ chọn khách active; trước 7 ngày chọn theo trọng số chung.
        LocalDateTime lockedCutoff = now.minusDays(LOCKED_QUIET_DAYS);
        for (int k = 0; k < ORDER_COUNT; k++) {
            if (assigned[k] >= 0) {
                continue;
            }
            if (createdTimes.get(k).isBefore(lockedCutoff)) {
                assigned[k] = pickWeightedIndex(random, allWeights);
            } else {
                assigned[k] = pickWeightedIndex(random, activeWeights);
            }
        }
        return assigned;
    }

    /** Trọng số "độ hot" cố định theo thứ tự xáo trộn tất định để bảng Top products có phân tầng rõ. */
    private static double[] buildProductWeights(Random random, int count) {
        List<Integer> order = new ArrayList<>(count);
        for (int i = 0; i < count; i++) {
            order.add(i);
        }
        Collections.shuffle(order, random);
        double[] weights = new double[count];
        for (int rank = 0; rank < count; rank++) {
            double w = rank < HOT_WEIGHTS.length ? HOT_WEIGHTS[rank] : 1.0;
            weights[order.get(rank)] = w;
        }
        return weights;
    }

    private static DemoOrder generateOrder(Random random,
                                           LocalDateTime now,
                                           DemoLocaleData locale,
                                           List<DemoProduct> products,
                                           double[] productWeights,
                                           CustomerDraft customer,
                                           LocalDateTime createdTime,
                                           Set<Integer> customerPurchasedProducts) {
        // Dòng hàng: 1 dòng 65%, 2 dòng 28%, 3 dòng 7%; không trùng size trong một đơn.
        int lineRoll = random.nextInt(100);
        int targetLines = lineRoll < 65 ? 1 : (lineRoll < 93 ? 2 : 3);

        List<DemoOrderItem> items = new ArrayList<>(targetLines);
        Set<Integer> usedSizeIds = new HashSet<>();
        int itemCount = 0;
        long subtotal = 0L;

        for (int l = 0; l < targetLines; l++) {
            DemoProduct chosenProduct = null;
            DemoProduct.DemoSize chosenSize = null;
            for (int attempt = 0; attempt < 30; attempt++) {
                DemoProduct candidate = products.get(pickWeightedIndex(random, productWeights));
                DemoProduct.DemoSize size = pick(random, candidate.sizes());
                if (!usedSizeIds.contains(size.id())) {
                    chosenProduct = candidate;
                    chosenSize = size;
                    break;
                }
            }
            if (chosenSize == null) {
                // Dự phòng khi số size ít: quét tìm size chưa dùng đầu tiên.
                outer:
                for (DemoProduct candidate : products) {
                    for (DemoProduct.DemoSize size : candidate.sizes()) {
                        if (!usedSizeIds.contains(size.id())) {
                            chosenProduct = candidate;
                            chosenSize = size;
                            break outer;
                        }
                    }
                }
            }
            if (chosenSize == null) {
                break;
            }
            usedSizeIds.add(chosenSize.id());
            int quantity = random.nextInt(100) < 90 ? 1 : 2;
            long unitPrice = chosenProduct.unitPrice();
            long lineTotal = unitPrice * quantity;
            items.add(new DemoOrderItem(
                    chosenSize.id(),
                    chosenProduct.id(),
                    chosenProduct.slug(),
                    chosenProduct.name(),
                    chosenProduct.subtitle(),
                    chosenSize.label(),
                    chosenProduct.imageUrl(),
                    unitPrice,
                    quantity,
                    lineTotal));
            customerPurchasedProducts.add(chosenProduct.id());
            itemCount += quantity;
            subtotal += lineTotal;
        }

        long shippingFee = ShippingPolicy.feeFor(subtotal);
        long total = subtotal + shippingFee;

        // Người nhận: 80% chính khách, 20% người nhận khác (mua tặng).
        boolean self = random.nextInt(100) < 80;
        String receiverName;
        String phone;
        DemoLocaleData.Address addr;
        if (self) {
            receiverName = customer.name;
            phone = customer.phone;
            addr = customer.address;
        } else {
            String family = pick(random, locale.familyNames());
            String given = pick(random, random.nextBoolean() ? locale.femaleNames() : locale.maleNames());
            receiverName = family + " " + given;
            phone = pick(random, locale.phonePrefixes()) + String.format("%07d", random.nextInt(10_000_000));
            addr = pick(random, locale.addresses());
        }
        int houseNumber = 1 + random.nextInt(399);
        String address = houseNumber + " " + addr.street() + ", " + addr.ward() + ", " + addr.district()
                + ", " + addr.city();
        String note = random.nextInt(100) < 25 ? pick(random, locale.notes()) : null;

        // Thanh toán: COD 70%, PAYOS 30%. Đơn PAYOS có paid_time = created_time + 1–10 phút.
        boolean payos = random.nextInt(100) >= 70;
        String paymentMethod = payos ? ShopOrder.PAYMENT_PAYOS : ShopOrder.PAYMENT_COD;
        LocalDateTime paidTime = null;
        if (payos) {
            LocalDateTime paid = createdTime.plusSeconds(60L + random.nextInt(9 * 60 + 1));
            paidTime = paid.isAfter(now) ? now : paid;
        }

        // Kết cục (85% giao thành công, 15% huỷ: 60% khách, 40% cửa hàng) → mốc thời gian ≤ now.
        boolean successOutcome = random.nextInt(100) < 85;
        LocalDateTime confirmedTime = null;
        LocalDateTime shippedTime = null;
        LocalDateTime deliveredTime = null;
        LocalDateTime cancelledTime = null;
        String cancelledBy = null;
        String status;
        LocalDateTime updatedTime;

        if (successOutcome) {
            LocalDateTime tConfirmed = createdTime.plusMinutes(60 + random.nextInt(7 * 60 + 1));
            LocalDateTime tShipped = tConfirmed.plusMinutes(6 * 60 + random.nextInt(24 * 60 + 1));
            LocalDateTime tDelivered = tShipped.plusMinutes(24 * 60 + random.nextInt(72 * 60 + 1));
            if (!tDelivered.isAfter(now)) {
                confirmedTime = tConfirmed;
                shippedTime = tShipped;
                deliveredTime = tDelivered;
                status = ShopOrder.STATUS_DELIVERED;
                updatedTime = deliveredTime;
            } else if (!tShipped.isAfter(now)) {
                confirmedTime = tConfirmed;
                shippedTime = tShipped;
                status = ShopOrder.STATUS_SHIPPING;
                updatedTime = shippedTime;
            } else if (!tConfirmed.isAfter(now)) {
                confirmedTime = tConfirmed;
                status = ShopOrder.STATUS_CONFIRMED;
                updatedTime = confirmedTime;
            } else {
                status = ShopOrder.STATUS_PLACED;
                updatedTime = createdTime;
            }
        } else if (random.nextInt(100) < 60) {
            // Huỷ bởi khách: +10 phút – 6 giờ, confirmed_time NULL.
            LocalDateTime tCancelled = createdTime.plusMinutes(10 + random.nextInt(351));
            if (!tCancelled.isAfter(now)) {
                cancelledTime = tCancelled;
                cancelledBy = ShopOrder.CANCELLED_BY_CUSTOMER;
                status = ShopOrder.STATUS_CANCELLED;
                updatedTime = cancelledTime;
            } else {
                status = ShopOrder.STATUS_PLACED;
                updatedTime = createdTime;
            }
        } else {
            // Huỷ bởi cửa hàng: xác nhận +1–8 giờ, huỷ +1–24 giờ sau xác nhận.
            LocalDateTime tConfirmed = createdTime.plusMinutes(60 + random.nextInt(7 * 60 + 1));
            LocalDateTime tCancelled = tConfirmed.plusMinutes(60 + random.nextInt(23 * 60 + 1));
            if (!tCancelled.isAfter(now)) {
                confirmedTime = tConfirmed;
                cancelledTime = tCancelled;
                cancelledBy = ShopOrder.CANCELLED_BY_STORE;
                status = ShopOrder.STATUS_CANCELLED;
                updatedTime = cancelledTime;
            } else if (!tConfirmed.isAfter(now)) {
                confirmedTime = tConfirmed;
                status = ShopOrder.STATUS_CONFIRMED;
                updatedTime = confirmedTime;
            } else {
                status = ShopOrder.STATUS_PLACED;
                updatedTime = createdTime;
            }
        }

        return new DemoOrder(
                customer.index,
                receiverName,
                phone,
                address,
                note,
                itemCount,
                subtotal,
                shippingFee,
                total,
                paymentMethod,
                status,
                createdTime,
                updatedTime,
                confirmedTime,
                shippedTime,
                deliveredTime,
                cancelledTime,
                cancelledBy,
                paidTime,
                List.copyOf(items));
    }

    private static List<DemoFavorite> generateFavorites(Random random,
                                                        LocalDateTime now,
                                                        List<DemoCustomer> customers,
                                                        List<DemoProduct> products,
                                                        List<Set<Integer>> purchasedByCustomer) {
        List<DemoFavorite> favorites = new ArrayList<>();
        LocalDateTime favoriteWindowStart = now.minusDays(FAVORITE_SPAN_DAYS);

        for (DemoCustomer customer : customers) {
            int count = Math.min(pickFavoriteCount(random), products.size());
            if (count == 0) {
                continue;
            }
            List<Integer> boughtPool = new ArrayList<>(purchasedByCustomer.get(customer.index()));
            Set<Integer> chosen = new HashSet<>();
            LocalDateTime earliest = customer.regisDate().isAfter(favoriteWindowStart)
                    ? customer.regisDate() : favoriteWindowStart;
            long spanSeconds = Math.max(60L, ChronoUnit.SECONDS.between(earliest, now));

            for (int f = 0; f < count; f++) {
                Integer productId = null;
                if (!boughtPool.isEmpty() && random.nextInt(100) < 70) {
                    int idx = random.nextInt(boughtPool.size());
                    productId = boughtPool.remove(idx);
                }
                if (productId == null || chosen.contains(productId)) {
                    productId = pickUnusedProduct(random, products, chosen);
                }
                if (productId == null) {
                    break;
                }
                chosen.add(productId);
                LocalDateTime favTime = earliest.plusSeconds(randomLong(random, 0L, spanSeconds));
                favorites.add(new DemoFavorite(customer.index(), productId, favTime));
            }
        }
        return favorites;
    }

    /** 0–8 lượt yêu thích / khách, trung bình ~3,2 → ~115 lượt cho 36 khách (trong khoảng 80–160). */
    private static int pickFavoriteCount(Random random) {
        int roll = random.nextInt(100);
        if (roll < 10) return 0;
        if (roll < 22) return 1;
        if (roll < 40) return 2;
        if (roll < 60) return 3;
        if (roll < 76) return 4;
        if (roll < 88) return 5;
        if (roll < 94) return 6;
        if (roll < 98) return 7;
        return 8;
    }

    private static Integer pickUnusedProduct(Random random, List<DemoProduct> products, Set<Integer> chosen) {
        List<Integer> remaining = new ArrayList<>();
        for (DemoProduct p : products) {
            if (!chosen.contains(p.id())) {
                remaining.add(p.id());
            }
        }
        return remaining.isEmpty() ? null : remaining.get(random.nextInt(remaining.size()));
    }

    private static String uniqueEmail(String given, String family, int yy, Set<String> usedEmails) {
        String base = toAsciiSlug(given) + "." + toAsciiSlug(family) + String.format("%02d", yy);
        String email = base + EMAIL_DOMAIN;
        if (usedEmails.add(email)) {
            return email;
        }
        for (int seq = 2; ; seq++) {
            String candidate = base + seq + EMAIL_DOMAIN;
            if (usedEmails.add(candidate)) {
                return candidate;
            }
        }
    }

    private static String uniquePhone(Random random, List<String> prefixes, Set<String> usedPhones) {
        while (true) {
            String phone = pick(random, prefixes) + String.format("%07d", random.nextInt(10_000_000));
            if (usedPhones.add(phone)) {
                return phone;
            }
        }
    }

    /** Bỏ dấu tiếng Việt (NFD + đ→d), chữ thường, chỉ giữ a–z. */
    static String toAsciiSlug(String vietnamese) {
        String replaced = vietnamese.replace('đ', 'd').replace('Đ', 'D');
        String normalized = Normalizer.normalize(replaced, Normalizer.Form.NFD);
        return normalized.replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z]", "");
    }

    private static <T> T pick(Random random, List<T> list) {
        return list.get(random.nextInt(list.size()));
    }

    private static int pickWeightedIndex(Random random, double[] weights) {
        double total = 0.0;
        for (double w : weights) {
            total += w;
        }
        double target = random.nextDouble() * total;
        double cumulative = 0.0;
        for (int i = 0; i < weights.length - 1; i++) {
            cumulative += weights[i];
            if (target < cumulative) {
                return i;
            }
        }
        return weights.length - 1;
    }

    private static long randomLong(Random random, long minInclusive, long maxInclusive) {
        if (maxInclusive <= minInclusive) {
            return minInclusive;
        }
        long bound = maxInclusive - minInclusive + 1L;
        return minInclusive + Math.floorMod(random.nextLong(), bound);
    }
}
