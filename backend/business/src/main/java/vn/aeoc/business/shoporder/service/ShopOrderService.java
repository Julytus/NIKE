package vn.aeoc.business.shoporder.service;

import com.fasterxml.jackson.databind.JsonNode;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import vn.aeoc.authenticate.config.property.SystemProperties;
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.service.BaseService;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.business.cart.service.CartService;
import vn.aeoc.business.payment.PaymentExpiryResult;
import vn.aeoc.business.payment.PaymentGateway;
import vn.aeoc.business.payment.PaymentGateways;
import vn.aeoc.business.payment.PaymentWebhookResult;
import vn.aeoc.business.payment.payos.PayosClient;
import vn.aeoc.business.payment.payos.PayosCreateLinkRequest;
import vn.aeoc.business.payment.payos.PayosCreateLinkResult;
import vn.aeoc.business.payment.payos.PayosSignature;
import vn.aeoc.business.product.service.ProductStockService;
import vn.aeoc.business.shoporder.repository.ShopOrderItemRepository;
import vn.aeoc.business.shoporder.repository.ShopOrderRepository;
import vn.aeoc.entity.data.mysql.cart.CartCheck;
import vn.aeoc.entity.data.mysql.cart.CartItem;
import vn.aeoc.entity.data.mysql.cart.CartLine;
import vn.aeoc.entity.data.mysql.dashboard.DashboardSummary;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrderItem;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Đặt hàng COD (plan dat-hang §5): kiểm theo đúng thứ tự §5.3, giá / tổng tính lại từ DB qua {@link CartService},
 * trừ kho có điều kiện qua {@link ProductStockService} trong cùng transaction với việc ghi đơn, sinh mã
 * {@code DH} + yyMMdd + {@code id % 10000}, chụp lại thông tin sản phẩm vào dòng đơn. Plan don-cua-toi §5: danh sách
 * đơn của tôi (gắn dòng theo lô), khách huỷ đơn PLACED (hoàn kho trong cùng transaction), đặt trạng thái cho test.
 * Plan thanh-toan-payos: đơn PAYOS (giữ kho, link 15 phút qua {@link PaymentGateways}), payment-check, webhook, job hết hạn.
 * Mọi đổi trạng thái của đơn chờ trả dùng UPDATE có điều kiện {@code status = 'PENDING_PAYMENT'}.
 */
@Slf4j
@Service
public class ShopOrderService extends BaseService<ShopOrderRepository, ShopOrder, Integer> {
    public static final String EMPTY_BAG = "Your bag is empty.";
    public static final String MISSING_NAME = "Please enter the recipient's name.";
    public static final String MISSING_PHONE = "Please enter a phone number.";
    public static final String MISSING_ADDRESS = "Please enter a delivery address.";
    public static final String INVALID_PAYMENT = "This payment method is not available.";
    public static final String UNAVAILABLE = "An item in your bag is no longer available. Please update your bag.";
    public static final String NOT_FOUND = "Order not found.";
    public static final String ALREADY_CANCELLED = "This order has already been cancelled.";
    public static final String CANNOT_CANCEL = "This order can no longer be cancelled.";
    public static final String INVALID_STATUS = "Invalid status.";
    public static final String ALREADY_IN = "This order is already %s.";
    public static final String CANNOT_CHANGE = "Can't change this order from %s to %s.";
    public static final String GATEWAY_DOWN =
            "Couldn't connect to the payment service. Please try again or choose Cash on Delivery.";
    public static final String INVALID_SIGNATURE = "Invalid signature.";
    /** Thời hạn thanh toán của đơn PAYOS (plan thanh-toan-payos §4). */
    static final long PAYMENT_WINDOW_MINUTES = 15;

    private static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter CODE_DATE = DateTimeFormatter.ofPattern("yyMMdd");

    private final ShopOrderItemRepository itemRepository;
    private final CartService cartService;
    private final ProductStockService stockService;
    private final PaymentGateways paymentGateways;
    private final TransactionTemplate transactionTemplate;
    private final String frontendUrl;
    private final Clock clock;

    @Autowired
    public ShopOrderService(ShopOrderRepository repository, QueryExecutor queryExecutor,
                            ShopOrderItemRepository itemRepository, CartService cartService,
                            ProductStockService stockService, PaymentGateways paymentGateways,
                            TransactionTemplate transactionTemplate, SystemProperties systemProperties) {
        this(repository, queryExecutor, itemRepository, cartService, stockService, paymentGateways,
                transactionTemplate, systemProperties.getFrontendUrl(), Clock.system(DEFAULT_ZONE));
    }

    /** Cho unit test truyền {@link Clock} cố định. */
    public ShopOrderService(ShopOrderRepository repository, QueryExecutor queryExecutor,
                            ShopOrderItemRepository itemRepository, CartService cartService,
                            ProductStockService stockService, PaymentGateways paymentGateways,
                            TransactionTemplate transactionTemplate, String frontendUrl, Clock clock) {
        super(repository, queryExecutor);
        this.itemRepository = itemRepository;
        this.cartService = cartService;
        this.stockService = stockService;
        this.paymentGateways = paymentGateways;
        this.transactionTemplate = transactionTemplate;
        this.frontendUrl = frontendUrl == null ? "" : frontendUrl.replaceAll("/+$", "");
        this.clock = clock;
    }

    /**
     * Tạo đơn của {@code userId} (plan §5.1, §5.3). Bước 2–6 không ghi DB; lỗi ở bước 7–8 làm transaction
     * rollback (dòng đã trừ kho được trả lại). READ_COMMITTED để lần kiểm lại sau khi trừ kho thất bại
     * (bước 7) đọc được tồn kho mới nhất mà đơn thắng vừa commit, không phải snapshot đầu transaction.
     * PAYOS (plan thanh-toan-payos §5.1): đơn {@code PENDING_PAYMENT}, gọi cổng tạo link trong cùng transaction — cổng lỗi
     * → 502 và rollback cả kho lẫn đơn.
     */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ShopOrder create(Integer userId, ShopOrder request) {
        List<ShopOrderItem> requested = request.getItems();
        if (requested == null || requested.isEmpty()) {
            throw badRequest(EMPTY_BAG);
        }
        String receiverName = trim(request.getReceiverName());
        if (receiverName == null) {
            throw badRequest(MISSING_NAME);
        }
        String phone = trim(request.getPhone());
        if (phone == null) {
            throw badRequest(MISSING_PHONE);
        }
        String address = trim(request.getAddress());
        if (address == null) {
            throw badRequest(MISSING_ADDRESS);
        }
        String paymentMethod = request.getPaymentMethod();
        if (!ShopOrder.PAYMENT_COD.equals(paymentMethod) && !ShopOrder.PAYMENT_PAYOS.equals(paymentMethod)) {
            throw badRequest(INVALID_PAYMENT);
        }
        boolean payos = ShopOrder.PAYMENT_PAYOS.equals(paymentMethod);

        // Bước 5: luật giỏ (số dòng, size, số lượng, trùng) rồi mới truy vấn DB; giá luôn lấy từ DB.
        List<CartItem> cartItems = requested.stream()
                .map(item -> item == null ? null : new CartItem(item.getSizeId(), item.getQuantity()))
                .toList();
        CartCheck check = cartService.check(cartItems);

        // Bước 6: dòng đầu tiên (theo thứ tự request) không mua được.
        for (CartLine line : check.getItems()) {
            if (!CartLine.AVAILABLE.equals(line.getStatus())) {
                throw badRequest(lineError(line));
            }
        }

        // Bước 7: trừ kho theo sizeId tăng dần (hai đơn khoá cùng thứ tự → không deadlock).
        List<CartLine> bySize = check.getItems().stream()
                .sorted(Comparator.comparing(CartLine::getSizeId))
                .toList();
        for (CartLine line : bySize) {
            if (!stockService.decrease(line.getSizeId(), line.getQuantity())) {
                throw badRequest(recheckError(line));
            }
        }

        // Bước 8: ghi đơn (field do server quản ghi đè hết) → mã → dòng chụp lại.
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        ShopOrder order = new ShopOrder();
        order.setUserId(userId);
        order.setReceiverName(receiverName);
        order.setPhone(phone);
        order.setAddress(address);
        order.setNote(trim(request.getNote()));
        order.setItemCount(check.getItemCount());
        order.setSubtotal(check.getSubtotal());
        order.setShippingFee(check.getShippingFee());
        order.setTotal(check.getTotal());
        order.setPaymentMethod(paymentMethod);
        order.setStatus(payos ? ShopOrder.STATUS_PENDING_PAYMENT : ShopOrder.STATUS_PLACED);
        order.setCreatedTime(now);
        order.setUpdatedTime(now);
        Integer orderId = insert(order).getId();
        String code = codeOf(now, orderId);
        repository.updateCode(orderId, code);

        List<ShopOrderItem> items = check.getItems().stream()
                .map(line -> snapshot(orderId, line))
                .toList();
        itemRepository.insertAll(items);
        if (payos) {
            createPaymentLink(orderId, code, now, check.getTotal(), items);
        }
        return get(userId, code);
    }

    /** Bước 9 của đơn PAYOS: sinh {@code payos_order_code}, hạn 15 phút, gọi cổng tạo link, lưu {@code payment_url}. */
    private void createPaymentLink(Integer orderId, String code, LocalDateTime now, Long total,
                                   List<ShopOrderItem> items) {
        long payosOrderCode = payosOrderCodeOf(now, orderId);
        LocalDateTime expiresAt = now.plusMinutes(PAYMENT_WINDOW_MINUTES);
        String resultUrl = frontendUrl + "/checkout/result/" + code;
        List<PayosCreateLinkRequest.Item> linkItems = items.stream()
                .map(i -> new PayosCreateLinkRequest.Item(i.getProductName() + " " + i.getSizeLabel(),
                        i.getQuantity(), i.getUnitPrice()))
                .toList();
        PayosCreateLinkRequest request = new PayosCreateLinkRequest(payosOrderCode, total, code, resultUrl,
                resultUrl, expiresAt.atZone(DEFAULT_ZONE).toEpochSecond(), linkItems);
        PayosCreateLinkResult link;
        try {
            link = paymentGateways.current().createLink(request);
        } catch (RuntimeException e) {
            log.warn("Tạo link thanh toán lỗi cho đơn {}: {}", code, e.getMessage());
            throw new AppException(ErrorCode.PAYMENT_GATEWAY_ERROR, GATEWAY_DOWN);
        }
        repository.updatePayment(orderId, payosOrderCode, link.checkoutUrl(), expiresAt);
    }

    /**
     * Hỏi cổng trạng thái thanh toán của đơn của mình (plan thanh-toan-payos §5.2). Đơn không có / của người khác → 404;
     * không còn {@code PENDING_PAYMENT} → trả nguyên đơn, không gọi cổng.
     */
    public ShopOrder paymentCheck(Integer userId, Integer id) {
        ShopOrder order = id == null ? null : repository.getById(id);
        if (order == null || !order.getUserId().equals(userId)) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        if (ShopOrder.STATUS_PENDING_PAYMENT.equals(order.getStatus()) && order.getPayosOrderCode() != null) {
            settle(order, now());
            order = repository.getById(id);
        }
        order.setItems(itemRepository.listByOrder(id));
        return order;
    }

    /**
     * Webhook payOS (plan thanh-toan-payos §5.3), theo đúng thứ tự: chữ ký → code "00" → có đơn → số tiền → đã huỷ →
     * UPDATE có điều kiện. Khoá kiểm là khoá của cổng đang dùng.
     */
    public PaymentWebhookResult handleWebhook(JsonNode body) {
        JsonNode data = body == null ? null : body.get("data");
        JsonNode signature = body == null ? null : body.get("signature");
        if (data == null || !data.isObject() || signature == null || !signature.isTextual()
                || !PayosSignature.verify(data, signature.asText(), paymentGateways.current().checksumKey())) {
            throw new AppException(ErrorCode.INVALID_SIGNATURE, INVALID_SIGNATURE);
        }
        long payosOrderCode = data.path("orderCode").asLong();
        if (!"00".equals(body.path("code").asText()) || !"00".equals(data.path("code").asText())) {
            return new PaymentWebhookResult(payosOrderCode, PaymentWebhookResult.IGNORED);
        }
        ShopOrder order = repository.getByPayosOrderCode(payosOrderCode);
        if (order == null) {
            return new PaymentWebhookResult(payosOrderCode, PaymentWebhookResult.NOT_FOUND);
        }
        long amount = data.path("amount").asLong(-1);
        if (amount != order.getTotal()) {
            log.error("Webhook payOS sai số tiền: đơn {} total={} amount={}", order.getCode(), order.getTotal(), amount);
            return new PaymentWebhookResult(payosOrderCode, PaymentWebhookResult.AMOUNT_MISMATCH);
        }
        if (ShopOrder.STATUS_CANCELLED.equals(order.getStatus())) {
            return latePayment(order, payosOrderCode);
        }
        String reference = data.path("reference").asText(null);
        if (repository.markPaid(order.getId(), now(), reference) == 1) {
            return new PaymentWebhookResult(payosOrderCode, PaymentWebhookResult.PAID);
        }
        ShopOrder current = repository.getById(order.getId());
        if (current != null && ShopOrder.STATUS_CANCELLED.equals(current.getStatus())) {
            return latePayment(order, payosOrderCode);
        }
        return new PaymentWebhookResult(payosOrderCode, PaymentWebhookResult.DUPLICATE);
    }

    /** Khách trả sau khi đơn đã huỷ (E4): chỉ ghi log để cửa hàng hoàn tiền tay (plan §11 câu 5). */
    private static PaymentWebhookResult latePayment(ShopOrder order, long payosOrderCode) {
        log.error("Webhook payOS: đơn {} đã huỷ nhưng nhận tiền — cần hoàn tiền tay", order.getCode());
        return new PaymentWebhookResult(payosOrderCode, PaymentWebhookResult.LATE_PAYMENT);
    }

    /**
     * Một lượt job hết hạn thanh toán (plan thanh-toan-payos §3 A4): mọi đơn chờ trả đã quá hạn → hỏi cổng; mỗi đơn
     * xử lý độc lập (lỗi một đơn không chặn đơn khác, lượt sau thử lại).
     */
    public PaymentExpiryResult expireOverdue() {
        LocalDateTime now = now();
        List<ShopOrder> overdue = repository.listOverdue(now);
        int paid = 0;
        int cancelled = 0;
        for (ShopOrder order : overdue) {
            try {
                switch (settle(order, now)) {
                    case PAID -> paid++;
                    case CANCELLED -> cancelled++;
                    default -> { }
                }
            } catch (RuntimeException e) {
                log.warn("Job hết hạn thanh toán lỗi ở đơn {}: {}", order.getCode(), e.getMessage());
            }
        }
        return new PaymentExpiryResult(overdue.size(), paid, cancelled);
    }

    enum Settled { NONE, PAID, CANCELLED }

    /**
     * Đối chiếu đơn chờ trả với cổng (§5.2): PAID đúng tiền → ghi nhận; CANCELLED → huỷ (CUSTOMER); EXPIRED hoặc đã quá
     * hạn → huỷ link + huỷ (SYSTEM); còn lại / cổng lỗi → giữ nguyên.
     */
    private Settled settle(ShopOrder order, LocalDateTime now) {
        long payosOrderCode = order.getPayosOrderCode();
        PaymentGateway gateway = paymentGateways.current();
        PayosClient.PaymentLinkStatus link;
        try {
            link = gateway.getStatus(payosOrderCode);
        } catch (RuntimeException e) {
            log.warn("Hỏi trạng thái thanh toán lỗi cho đơn {}: {}", order.getCode(), e.getMessage());
            return Settled.NONE;
        }
        String status = link == null ? null : link.status();
        if (PaymentGateway.PAID.equals(status)) {
            if (link.amount() == null || link.amount().longValue() != order.getTotal()) {
                log.error("Cổng báo đã trả sai số tiền: đơn {} total={} amount={}",
                        order.getCode(), order.getTotal(), link.amount());
                return Settled.NONE;
            }
            return repository.markPaid(order.getId(), now, link.reference()) == 1 ? Settled.PAID : Settled.NONE;
        }
        if (PaymentGateway.CANCELLED.equals(status)) {
            return cancelUnpaid(order.getId(), now, ShopOrder.CANCELLED_BY_CUSTOMER);
        }
        boolean overdue = order.getPaymentExpiresAt() != null && now.isAfter(order.getPaymentExpiresAt());
        if (PaymentGateway.EXPIRED.equals(status) || overdue) {
            gateway.cancelLink(payosOrderCode);
            return cancelUnpaid(order.getId(), now, ShopOrder.CANCELLED_BY_SYSTEM);
        }
        return Settled.NONE;
    }

    /** Huỷ đơn còn chờ trả + hoàn kho trong một transaction; bên thua (đơn đã đổi) không làm gì. */
    private Settled cancelUnpaid(Integer id, LocalDateTime now, String cancelledBy) {
        Boolean done = transactionTemplate.execute(tx -> {
            if (repository.changeStatusIf(id, Set.of(ShopOrder.STATUS_PENDING_PAYMENT), ShopOrder.STATUS_CANCELLED,
                    now, cancelledBy) == 0) {
                return false;
            }
            restock(itemRepository.listByOrder(id));
            return true;
        });
        return Boolean.TRUE.equals(done) ? Settled.CANCELLED : Settled.NONE;
    }

    /**
     * test-support/payment-expire (plan §5.6): lùi hạn thanh toán (đơn và link sandbox) về {@code now − 1 phút}.
     * Không có đơn → 404; không phải đơn PAYOS → 400 "Invalid request".
     */
    public ShopOrder expirePayment(String code) {
        String trimmed = trim(code);
        ShopOrder order = trimmed == null ? null : repository.getByCode(trimmed);
        if (order == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        if (!ShopOrder.PAYMENT_PAYOS.equals(order.getPaymentMethod()) || order.getPayosOrderCode() == null) {
            throw new AppException(ErrorCode.BAD_REQUEST);
        }
        LocalDateTime at = now().minusMinutes(1);
        repository.expirePayment(order.getId(), at);
        paymentGateways.sandbox().expire(order.getPayosOrderCode(), at);
        ShopOrder updated = repository.getById(order.getId());
        updated.setItems(itemRepository.listByOrder(order.getId()));
        return updated;
    }

    /** Đơn của chính {@code userId}; không có / của người khác / mã rỗng → 404 (plan §5.2). */
    public ShopOrder get(Integer userId, String code) {
        String trimmed = trim(code);
        ShopOrder order = trimmed == null ? null : repository.getByCode(trimmed);
        if (order == null || !order.getUserId().equals(userId)) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        order.setItems(itemRepository.listByOrder(order.getId()));
        return order;
    }

    /**
     * Đơn của {@code userId}, mới nhất trước (plan don-cua-toi §5.1). Dòng của cả trang lấy bằng một truy vấn.
     */
    public Page<ShopOrder> myList(Integer userId, Pageable pageable) {
        Page<ShopOrder> page = pageQuery(pageable,
                () -> repository.listByUser(userId, pageable),
                () -> repository.countByUser(userId));
        List<ShopOrder> orders = page.getItems();
        if (!orders.isEmpty()) {
            Map<Integer, List<ShopOrderItem>> itemsByOrder =
                    itemRepository.listByOrders(orders.stream().map(ShopOrder::getId).toList());
            orders.forEach(order -> order.setItems(itemsByOrder.getOrDefault(order.getId(), List.of())));
        }
        return page;
    }

    /**
     * Khách huỷ đơn của mình (plan don-cua-toi §5.3). Đơn không có / của người khác → 404. Chuyển trạng thái bằng
     * UPDATE có điều kiện: request thua (đồng thời hoặc đơn đã đổi trạng thái) đổi 0 dòng → đọc lại trạng thái có khoá
     * để báo "already" hay "can no longer". Thắng thì cộng trả kho từng dòng còn size (theo sizeId tăng dần như lúc
     * đặt để không deadlock với đơn đang tạo), tất cả trong một transaction.
     */
    @Transactional
    public ShopOrder cancel(Integer userId, Integer id) {
        ShopOrder order = id == null ? null : repository.getById(id);
        if (order == null || !order.getUserId().equals(userId)) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        if (repository.changeStatusIf(id, ShopOrder.CANCELLABLE, ShopOrder.STATUS_CANCELLED,
                now, ShopOrder.CANCELLED_BY_CUSTOMER) == 0) {
            String current = repository.lockStatus(id);
            throw badRequest(ShopOrder.STATUS_CANCELLED.equals(current) ? ALREADY_CANCELLED : CANNOT_CANCEL);
        }
        List<ShopOrderItem> items = itemRepository.listByOrder(id);
        restock(items);
        ShopOrder cancelled = repository.getById(id);
        cancelled.setItems(items);
        // Đơn PAYOS chưa trả: huỷ luôn link ở cổng để khách không trả nhầm (plan thanh-toan-payos §5.5); lỗi cổng bỏ qua.
        if (ShopOrder.PAYMENT_PAYOS.equals(cancelled.getPaymentMethod()) && cancelled.getPaidTime() == null
                && cancelled.getPayosOrderCode() != null) {
            try {
                paymentGateways.current().cancelLink(cancelled.getPayosOrderCode());
            } catch (RuntimeException e) {
                log.warn("Huỷ link thanh toán lỗi cho đơn {}: {}", cancelled.getCode(), e.getMessage());
            }
        }
        return cancelled;
    }

    /* ---------- Quản trị đơn hàng (plan quan-ly-don-hang §5) ---------- */

    /** Danh sách đơn quản trị (không gắn {@code items}). */
    public Page<ShopOrder> adminList(String keyword, String status, Pageable pageable) {
        return pageQuery(pageable,
                () -> repository.adminList(keyword, status, pageable),
                () -> repository.adminCount(keyword, status));
    }

    /**
     * Số đơn theo trạng thái với cùng {@code keyword}; luôn đủ 7 khoá theo thứ tự ALL, PENDING_PAYMENT, PLACED → CANCELLED
     * (plan thanh-toan-payos §5.5).
     */
    public Map<String, Long> statusCount(String keyword) {
        Map<String, Long> raw = repository.countByStatus(keyword);
        long pendingPayment = raw.getOrDefault(ShopOrder.STATUS_PENDING_PAYMENT, 0L);
        long placed = raw.getOrDefault(ShopOrder.STATUS_PLACED, 0L);
        long confirmed = raw.getOrDefault(ShopOrder.STATUS_CONFIRMED, 0L);
        long shipping = raw.getOrDefault(ShopOrder.STATUS_SHIPPING, 0L);
        long delivered = raw.getOrDefault(ShopOrder.STATUS_DELIVERED, 0L);
        long cancelled = raw.getOrDefault(ShopOrder.STATUS_CANCELLED, 0L);
        Map<String, Long> result = new LinkedHashMap<>();
        result.put("ALL", pendingPayment + placed + confirmed + shipping + delivered + cancelled);
        result.put(ShopOrder.STATUS_PENDING_PAYMENT, pendingPayment);
        result.put(ShopOrder.STATUS_PLACED, placed);
        result.put(ShopOrder.STATUS_CONFIRMED, confirmed);
        result.put(ShopOrder.STATUS_SHIPPING, shipping);
        result.put(ShopOrder.STATUS_DELIVERED, delivered);
        result.put(ShopOrder.STATUS_CANCELLED, cancelled);
        return result;
    }

    /** Chi tiết một đơn bất kỳ kèm dòng hàng và thông tin tài khoản đặt (plan §5.3). */
    public ShopOrder adminGet(String code) {
        String trimmed = trim(code);
        ShopOrder order = trimmed == null ? null : repository.adminGetByCode(trimmed);
        if (order == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        order.setItems(itemRepository.listByOrder(order.getId()));
        return order;
    }

    /**
     * Chuyển trạng thái đơn theo bảng §3 (plan quan-ly-don-hang §5.4).
     * Chống đổi đồng thời bằng UPDATE có điều kiện; huỷ thì cộng trả kho trong cùng transaction.
     */
    @Transactional
    public ShopOrder changeStatus(Integer id, String status) {
        ShopOrder order = id == null ? null : repository.getById(id);
        if (order == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        if (status == null || !ShopOrder.STATUSES.contains(status)) {
            throw badRequest(INVALID_STATUS);
        }
        validateTransition(order.getStatus(), status);

        LocalDateTime now = LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
        String cancelledBy = ShopOrder.STATUS_CANCELLED.equals(status) ? ShopOrder.CANCELLED_BY_STORE : null;
        if (repository.changeStatusIf(id, Set.of(order.getStatus()), status, now, cancelledBy) == 0) {
            String current = repository.lockStatus(id);
            if (current == null) {
                throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
            }
            validateTransition(current, status);
            if (repository.changeStatusIf(id, Set.of(current), status, now, cancelledBy) == 0) {
                throw badRequest(String.format(CANNOT_CHANGE,
                        ShopOrder.LABELS.getOrDefault(current, current),
                        ShopOrder.LABELS.get(status)));
            }
        }
        if (ShopOrder.STATUS_CANCELLED.equals(status)) {
            List<ShopOrderItem> items = itemRepository.listByOrder(id);
            restock(items);
            ShopOrder updated = repository.adminGetByCode(order.getCode());
            updated.setItems(items);
            return updated;
        }
        return adminGet(order.getCode());
    }

    private void restock(List<ShopOrderItem> items) {
        items.stream()
                .filter(item -> item.getSizeId() != null)
                .sorted(Comparator.comparing(ShopOrderItem::getSizeId))
                .forEach(item -> stockService.increase(item.getSizeId(), item.getQuantity()));
    }

    private static void validateTransition(String from, String to) {
        if (to.equals(from)) {
            throw badRequest(String.format(ALREADY_IN, ShopOrder.LABELS.get(to)));
        }
        Set<String> allowed = ShopOrder.TRANSITIONS.getOrDefault(from, Set.of());
        if (!allowed.contains(to)) {
            throw badRequest(String.format(CANNOT_CHANGE,
                    ShopOrder.LABELS.getOrDefault(from, from),
                    ShopOrder.LABELS.get(to)));
        }
    }

    /**
     * Đặt thẳng trạng thái đơn theo mã (test-support, plan don-cua-toi §5.4): không kiểm chủ đơn, không đổi kho, không
     * ghi {@code cancelled_time}.
     */
    public ShopOrder setStatus(String code, String status) {
        String trimmed = trim(code);
        ShopOrder order = trimmed == null ? null : repository.getByCode(trimmed);
        if (order == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        if (status == null || !ShopOrder.STATUSES.contains(status)) {
            throw badRequest(INVALID_STATUS);
        }
        repository.updateStatus(order.getId(), status, LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS));
        ShopOrder updated = repository.getById(order.getId());
        updated.setItems(itemRepository.listByOrder(order.getId()));
        return updated;
    }

    /* ---------- Dashboard & test-support thời gian (plan dashboard-giay §5, §7.2) ---------- */

    public List<DashboardSummary.Day> deliveredByDay(LocalDateTime from, LocalDateTime to) {
        return repository.deliveredByDay(from, to);
    }

    public long countPlacedBetween(LocalDateTime from, LocalDateTime to) {
        return repository.countPlacedBetween(from, to);
    }

    public long countPlacedBetween(LocalDateTime from, LocalDateTime to, String status) {
        return repository.countPlacedBetween(from, to, status);
    }

    public List<DashboardSummary.TopProduct> topDelivered(LocalDateTime from, LocalDateTime to, int limit) {
        return itemRepository.topDelivered(from, to, limit);
    }

    /**
     * Đặt thẳng ngày đặt / ngày giao theo mã (test-support, plan dashboard-giay §5.2).
     * Thứ tự kiểm: không có đơn → 404; cả hai thời gian null → 400 "Invalid request".
     */
    public ShopOrder setTimes(String code, LocalDateTime createdTime, LocalDateTime deliveredTime) {
        String trimmed = trim(code);
        ShopOrder order = trimmed == null ? null : repository.getByCode(trimmed);
        if (order == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND, NOT_FOUND);
        }
        if (createdTime == null && deliveredTime == null) {
            throw new AppException(ErrorCode.BAD_REQUEST);
        }
        repository.updateTimes(order.getId(), createdTime, deliveredTime);
        ShopOrder updated = repository.getById(order.getId());
        updated.setItems(itemRepository.listByOrder(order.getId()));
        return updated;
    }

    /** Xoá mọi dòng đơn rồi mọi đơn — cho {@code test-support/reset} (xoá trước bảng sản phẩm). */
    public void deleteAll() {
        itemRepository.deleteAll();
        repository.deleteAll();
    }

    /* ---------- Dữ liệu demo (plan du-lieu-demo §3, §5.2, §7) ---------- */

    /** Bảng {@code shop_order} đã có ít nhất một đơn chưa (dùng cho {@code DemoDataRunner}). */
    public boolean hasAnyOrder() {
        return repository.existsAny();
    }

    /**
     * Nhập sẵn một đơn với trạng thái / mốc có sẵn (dữ liệu demo, plan du-lieu-demo §7): chèn đơn, sinh {@code code}
     * bằng {@link #codeOf}, gắn {@code paymentRef = "DEMO-" + code} nếu PAYOS, chèn dòng hàng. Không trừ kho,
     * không gọi cổng thanh toán.
     */
    public ShopOrder importOrder(ShopOrder order, List<ShopOrderItem> items) {
        order.setId(null);
        order.setCode(null);
        Integer orderId = insert(order).getId();
        String code = codeOf(order.getCreatedTime(), orderId);
        if (ShopOrder.PAYMENT_PAYOS.equals(order.getPaymentMethod())) {
            String paymentRef = "DEMO-" + code;
            repository.updateCodeAndPaymentRef(orderId, code, paymentRef);
            order.setPaymentRef(paymentRef);
        } else {
            repository.updateCode(orderId, code);
        }
        order.setId(orderId);
        order.setCode(code);
        if (items != null && !items.isEmpty()) {
            for (ShopOrderItem item : items) {
                item.setId(null);
                item.setOrderId(orderId);
            }
            itemRepository.insertAll(items);
        }
        return order;
    }

    public Map<String, Long> countByStatusForCustomerEmail(String emailKeyword) {
        return repository.countByStatusForCustomerEmail(emailKeyword);
    }

    public long deliveredRevenueForCustomerEmail(String emailKeyword) {
        return repository.sumDeliveredTotalForCustomerEmail(emailKeyword);
    }

    /**
     * {@code orderCode} gửi payOS = epochSecond(created, giờ VN) × 10000 + id % 10000 (plan thanh-toan-payos §4): duy nhất
     * kể cả sau test-support/reset (payOS từ chối orderCode đã dùng), ≈ 1,8·10¹³ &lt; 2⁵³.
     */
    static long payosOrderCodeOf(LocalDateTime created, int id) {
        return created.atZone(DEFAULT_ZONE).toEpochSecond() * 10000L + id % 10000;
    }

    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    /** "DH" + yyMMdd + 4 số cuối của id, vd (19/11/2026, 7) → "DH2611190007". */
    static String codeOf(LocalDateTime time, int id) {
        return "DH" + time.format(CODE_DATE) + String.format("%04d", id % 10000);
    }

    /**
     * Trừ kho thất bại (bị người khác mua trước): kiểm lại riêng dòng đó để báo đúng trạng thái mới.
     * Nếu lần kiểm lại vẫn thấy đủ hàng (kho vừa được bù) thì vẫn báo hết hàng — khách bấm lại là đặt được.
     */
    private String recheckError(CartLine line) {
        CartLine fresh = cartService.check(List.of(new CartItem(line.getSizeId(), line.getQuantity())))
                .getItems().get(0);
        if (CartLine.AVAILABLE.equals(fresh.getStatus())) {
            fresh.setStatus(CartLine.OUT_OF_STOCK);
        }
        return lineError(fresh);
    }

    private static String lineError(CartLine line) {
        return switch (line.getStatus()) {
            case CartLine.OUT_OF_STOCK ->
                    line.getName() + " (" + line.getSizeLabel() + ") is sold out. Please update your bag.";
            case CartLine.INSUFFICIENT_STOCK -> "Only " + line.getStock() + " left of " + line.getName()
                    + " (" + line.getSizeLabel() + "). Please update your bag.";
            default -> UNAVAILABLE;
        };
    }

    private static ShopOrderItem snapshot(Integer orderId, CartLine line) {
        ShopOrderItem item = new ShopOrderItem();
        item.setOrderId(orderId);
        item.setSizeId(line.getSizeId());
        item.setProductId(line.getProductId());
        item.setProductSlug(line.getSlug());
        item.setProductName(line.getName());
        item.setProductSubtitle(line.getSubtitle());
        item.setSizeLabel(line.getSizeLabel());
        item.setImageUrl(line.getImageUrl());
        item.setUnitPrice(line.getUnitPrice());
        item.setQuantity(line.getQuantity());
        item.setLineTotal(line.getLineTotal());
        return item;
    }

    private static AppException badRequest(String message) {
        return new AppException(ErrorCode.BAD_REQUEST, message);
    }

    private static String trim(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
