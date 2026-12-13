package vn.aeoc.business.shoporder.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.InOrder;
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.util.QueryExecutor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.aeoc.business.cart.service.CartService;
import vn.aeoc.business.payment.PaymentGateways;
import vn.aeoc.business.product.service.ProductStockService;
import vn.aeoc.business.shoporder.repository.ShopOrderItemRepository;
import vn.aeoc.business.shoporder.repository.ShopOrderRepository;
import vn.aeoc.entity.data.mysql.cart.CartCheck;
import vn.aeoc.entity.data.mysql.cart.CartItem;
import vn.aeoc.entity.data.mysql.cart.CartLine;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrderItem;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.reset;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Plan dat-hang §9: TC-U1 → TC-U6; plan don-cua-toi §9: TC-19, TC-20; plan quan-ly-don-hang §9: TC-20 → TC-22; plan dashboard-giay §9: TC-23. */
class ShopOrderServiceTest {
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    /** 19/11/2026 14:05:09 giờ Việt Nam. */
    private static final Clock CLOCK = Clock.fixed(Instant.parse("2026-11-19T07:05:09Z"), VN);

    private ShopOrderRepository repository;
    private ShopOrderItemRepository itemRepository;
    private CartService cartService;
    private ProductStockService stockService;
    private ShopOrderService service;

    @BeforeEach
    void setUp() {
        repository = mock(ShopOrderRepository.class);
        itemRepository = mock(ShopOrderItemRepository.class);
        cartService = mock(CartService.class);
        stockService = mock(ProductStockService.class);
        service = new ShopOrderService(repository, new QueryExecutor(Runnable::run), itemRepository,
                cartService, stockService, mock(PaymentGateways.class),
                new TransactionTemplate(mock(PlatformTransactionManager.class)), "http://localhost:4500", CLOCK);
    }

    private static ShopOrderItem item(Integer sizeId, Integer quantity) {
        ShopOrderItem item = new ShopOrderItem();
        item.setSizeId(sizeId);
        item.setQuantity(quantity);
        return item;
    }

    private static ShopOrder request(ShopOrderItem... items) {
        ShopOrder request = new ShopOrder();
        request.setReceiverName("Customer One");
        request.setPhone("0901234567");
        request.setAddress("12 Nguyen Hue Street");
        request.setNote("Please call before delivery.");
        request.setPaymentMethod("COD");
        request.setItems(items == null ? null : new ArrayList<>(Arrays.asList(items)));
        return request;
    }

    private static CartLine line(int sizeId, int quantity, String status, int stock, String name, String sizeLabel,
                                 long unitPrice) {
        CartLine line = new CartLine();
        line.setSizeId(sizeId);
        line.setQuantity(quantity);
        line.setStatus(status);
        line.setStock(stock);
        line.setAvailableQuantity(CartLine.AVAILABLE.equals(status) ? quantity : 0);
        line.setProductId(sizeId / 100);
        line.setSlug("slug-" + sizeId);
        line.setName(name);
        line.setSubtitle("Men's Shoes");
        line.setSizeLabel(sizeLabel);
        line.setImageUrl("http://minio/products/slug-" + sizeId + "/1.webp");
        line.setUnitPrice(unitPrice);
        line.setLineTotal(CartLine.AVAILABLE.equals(status) ? unitPrice * quantity : 0L);
        return line;
    }

    private static CartLine available(int sizeId, int quantity, long unitPrice) {
        return line(sizeId, quantity, CartLine.AVAILABLE, 20, "Name " + sizeId, "EU 42", unitPrice);
    }

    private static CartCheck checkOf(CartLine... lines) {
        int itemCount = Arrays.stream(lines).mapToInt(CartLine::getAvailableQuantity).sum();
        long subtotal = Arrays.stream(lines).mapToLong(CartLine::getLineTotal).sum();
        long fee = subtotal > 0 && subtotal < 5_000_000L ? 30_000L : 0L;
        return new CartCheck(List.of(lines), itemCount, subtotal, fee, subtotal + fee);
    }

    private void assertBadRequest(ShopOrder request, String message) {
        assertThatThrownBy(() -> service.create(34, request))
                .isInstanceOf(AppException.class)
                .hasMessage(message)
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));
    }

    @Test
    void tcU1_thuTuValidate_khongGoiGiCaKhiLoi() {
        ShopOrder noItems = request((ShopOrderItem[]) null);
        assertBadRequest(noItems, "Your bag is empty.");
        assertBadRequest(request(), "Your bag is empty.");

        ShopOrder blankName = request(item(1305, 1));
        blankName.setReceiverName("  ");
        assertBadRequest(blankName, "Please enter the recipient's name.");

        ShopOrder noPhone = request(item(1305, 1));
        noPhone.setPhone(null);
        assertBadRequest(noPhone, "Please enter a phone number.");

        ShopOrder emptyAddress = request(item(1305, 1));
        emptyAddress.setAddress("");
        assertBadRequest(emptyAddress, "Please enter a delivery address.");

        // "PAYOS" nay hợp lệ (plan thanh-toan-payos §5.1) → phương thức lạ là "CARD"
        ShopOrder card = request(item(1305, 1));
        card.setPaymentMethod("CARD");
        assertBadRequest(card, "This payment method is not available.");

        ShopOrder nameFirst = request(item(1305, 11));
        nameFirst.setReceiverName("");
        assertBadRequest(nameFirst, "Please enter the recipient's name.");

        verifyNoInteractions(cartService, stockService, repository, itemRepository);
    }

    @Test
    void tcU2_dongKhongMuaDuoc_khongTruKhoKhongGhi() {
        when(cartService.check(anyList())).thenReturn(checkOf(
                line(201, 1, CartLine.OUT_OF_STOCK, 0, "Nike Dunk Low Retro", "EU 38.5", 3_519_000L)));
        assertBadRequest(request(item(201, 1)), "Nike Dunk Low Retro (EU 38.5) is sold out. Please update your bag.");

        when(cartService.check(anyList())).thenReturn(checkOf(
                line(1805, 4, CartLine.INSUFFICIENT_STOCK, 3, "Nike Vaporfly 4", "EU 38", 6_609_000L)));
        assertBadRequest(request(item(1805, 4)), "Only 3 left of Nike Vaporfly 4 (EU 38). Please update your bag.");

        when(cartService.check(anyList())).thenReturn(checkOf(
                available(1304, 1, 1_909_000L),
                line(3106, 1, CartLine.UNAVAILABLE, 0, null, null, 0L),
                line(201, 1, CartLine.OUT_OF_STOCK, 0, "Nike Dunk Low Retro", "EU 38.5", 3_519_000L)));
        assertBadRequest(request(item(1304, 1), item(3106, 1), item(201, 1)),
                "An item in your bag is no longer available. Please update your bag.");

        verify(stockService, never()).decrease(anyInt(), anyInt());
        verify(repository, never()).insertReturning(any());
        verify(itemRepository, never()).insertAll(anyList());
    }

    @Test
    @SuppressWarnings("unchecked")
    void tcU3_taoDonThanhCong() {
        when(cartService.check(anyList())).thenReturn(new CartCheck(List.of(
                available(1906, 2, 2_000_000L),
                available(206, 1, 3_519_000L),
                available(1305, 1, 1_909_000L)), 4, 9_428_000L, 0L, 9_428_000L));
        when(stockService.decrease(anyInt(), anyInt())).thenReturn(true);
        when(repository.insertReturning(any())).thenAnswer(inv -> {
            ShopOrder inserted = inv.getArgument(0);
            ShopOrder copy = new ShopOrder();
            copy.setId(7);
            copy.setUserId(inserted.getUserId());
            return copy;
        });
        ShopOrder saved = new ShopOrder();
        saved.setId(7);
        saved.setUserId(34);
        saved.setCode("DH2611190007");
        when(repository.getByCode("DH2611190007")).thenReturn(saved);
        when(itemRepository.listByOrder(7)).thenReturn(List.of(new ShopOrderItem()));

        ShopOrder request = request(item(1906, 2), item(206, 1), item(1305, 1));
        request.setId(999);
        request.setStatus("DELIVERED");
        request.setTotal(1L);
        ShopOrder result = service.create(34, request);

        ArgumentCaptor<List<CartItem>> cartItems = ArgumentCaptor.forClass(List.class);
        verify(cartService).check(cartItems.capture());
        assertThat(cartItems.getValue()).extracting(CartItem::getSizeId).containsExactly(1906, 206, 1305);

        InOrder order = inOrder(stockService);
        order.verify(stockService).decrease(206, 1);
        order.verify(stockService).decrease(1305, 1);
        order.verify(stockService).decrease(1906, 2);

        ArgumentCaptor<ShopOrder> inserted = ArgumentCaptor.forClass(ShopOrder.class);
        verify(repository).insertReturning(inserted.capture());
        ShopOrder o = inserted.getValue();
        assertThat(o.getId()).isNull();
        assertThat(o.getCode()).isNull();
        assertThat(o.getUserId()).isEqualTo(34);
        assertThat(o.getStatus()).isEqualTo("PLACED");
        assertThat(o.getPaymentMethod()).isEqualTo("COD");
        assertThat(o.getItemCount()).isEqualTo(4);
        assertThat(o.getSubtotal()).isEqualTo(9_428_000L);
        assertThat(o.getShippingFee()).isZero();
        assertThat(o.getTotal()).isEqualTo(9_428_000L);
        assertThat(o.getCreatedTime()).isEqualTo(LocalDateTime.of(2026, 11, 19, 14, 5, 9));
        assertThat(o.getUpdatedTime()).isEqualTo(o.getCreatedTime());
        assertThat(o.getReceiverName()).isEqualTo("Customer One");

        verify(repository).updateCode(7, "DH2611190007");

        ArgumentCaptor<List<ShopOrderItem>> items = ArgumentCaptor.forClass(List.class);
        verify(itemRepository).insertAll(items.capture());
        assertThat(items.getValue()).extracting(ShopOrderItem::getSizeId).containsExactly(1906, 206, 1305);
        ShopOrderItem first = items.getValue().get(0);
        assertThat(first.getOrderId()).isEqualTo(7);
        assertThat(first.getProductId()).isEqualTo(19);
        assertThat(first.getProductSlug()).isEqualTo("slug-1906");
        assertThat(first.getProductName()).isEqualTo("Name 1906");
        assertThat(first.getProductSubtitle()).isEqualTo("Men's Shoes");
        assertThat(first.getSizeLabel()).isEqualTo("EU 42");
        assertThat(first.getImageUrl()).isEqualTo("http://minio/products/slug-1906/1.webp");
        assertThat(first.getUnitPrice()).isEqualTo(2_000_000L);
        assertThat(first.getQuantity()).isEqualTo(2);
        assertThat(first.getLineTotal()).isEqualTo(4_000_000L);

        assertThat(result.getCode()).isEqualTo("DH2611190007");
        assertThat(result.getItems()).hasSize(1);
    }

    @Test
    void tcU4_truKhoThatBai_baoTheoTrangThaiMoi_khongGhiDon() {
        when(cartService.check(anyList()))
                .thenReturn(checkOf(available(206, 1, 3_519_000L), available(1306, 1, 1_909_000L)))
                .thenReturn(checkOf(line(1306, 1, CartLine.OUT_OF_STOCK, 0, "Nike Revolution 8", "EU 42", 1_909_000L)));
        when(stockService.decrease(206, 1)).thenReturn(true);
        when(stockService.decrease(1306, 1)).thenReturn(false);

        assertBadRequest(request(item(206, 1), item(1306, 1)),
                "Nike Revolution 8 (EU 42) is sold out. Please update your bag.");

        verify(repository, never()).insertReturning(any());
        verify(repository, never()).updateCode(anyInt(), anyString());
        verify(itemRepository, never()).insertAll(anyList());
    }

    @Test
    void tcU5_sinhMa() {
        LocalDateTime time = LocalDateTime.of(2026, 11, 19, 14, 5, 9);
        assertThat(ShopOrderService.codeOf(time, 7)).isEqualTo("DH2611190007");
        assertThat(ShopOrderService.codeOf(time, 12345)).isEqualTo("DH2611192345");
        assertThat(ShopOrderService.codeOf(LocalDateTime.of(2026, 1, 2, 0, 0, 1), 10000)).isEqualTo("DH2601020000");
    }

    @Test
    void tcU6_get_chiChuDon() {
        ShopOrder order = new ShopOrder();
        order.setId(7);
        order.setUserId(34);
        order.setCode("DH2611190007");
        when(repository.getByCode("DH2611190007")).thenReturn(order);
        when(itemRepository.listByOrder(7)).thenReturn(List.of(new ShopOrderItem(), new ShopOrderItem()));

        assertThatThrownBy(() -> service.get(35, "DH2611190007"))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(404));
        assertThatThrownBy(() -> service.get(34, "DH0000000000"))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.");
        verify(itemRepository, never()).listByOrder(any());

        ShopOrder mine = service.get(34, "DH2611190007");
        assertThat(mine.getItems()).hasSize(2);
        verify(itemRepository).listByOrder(eq(7));
    }

    private static ShopOrder order(int id, int userId, String status) {
        ShopOrder order = new ShopOrder();
        order.setId(id);
        order.setUserId(userId);
        order.setCode("DH261119" + String.format("%04d", id));
        order.setStatus(status);
        return order;
    }

    private static ShopOrderItem line(Integer sizeId, int quantity, int orderId) {
        ShopOrderItem item = item(sizeId, quantity);
        item.setOrderId(orderId);
        return item;
    }

    @Test
    void tc19_cancel_donNguoiKhac_404KhongGhi() {
        when(repository.getById(7)).thenReturn(order(7, 34, ShopOrder.STATUS_PLACED));

        assertThatThrownBy(() -> service.cancel(35, 7))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(404));
        assertThatThrownBy(() -> service.cancel(34, 999))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.");
        verify(repository, never()).changeStatusIf(any(), anyCollection(), any(), any(), any());
        verifyNoInteractions(stockService);
    }

    @Test
    void tc19_cancel_khongDoiDuocDong_baoTheoTrangThaiMoi() {
        when(repository.getById(7)).thenReturn(order(7, 34, ShopOrder.STATUS_PLACED));
        when(repository.changeStatusIf(eq(7), anyCollection(), eq(ShopOrder.STATUS_CANCELLED), any(),
                eq(ShopOrder.CANCELLED_BY_CUSTOMER))).thenReturn(0);

        when(repository.lockStatus(7)).thenReturn(ShopOrder.STATUS_CANCELLED);
        assertThatThrownBy(() -> service.cancel(34, 7))
                .isInstanceOf(AppException.class)
                .hasMessage("This order has already been cancelled.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));

        when(repository.lockStatus(7)).thenReturn(ShopOrder.STATUS_DELIVERED);
        assertThatThrownBy(() -> service.cancel(34, 7))
                .isInstanceOf(AppException.class)
                .hasMessage("This order can no longer be cancelled.");

        verifyNoInteractions(stockService);
        verify(itemRepository, never()).listByOrder(any());
    }

    @Test
    void tc19_cancel_thanhCong_congKhoTungDongConSize() {
        ShopOrder placed = order(7, 34, ShopOrder.STATUS_PLACED);
        ShopOrder cancelled = order(7, 34, ShopOrder.STATUS_CANCELLED);
        LocalDateTime now = LocalDateTime.of(2026, 11, 19, 14, 5, 9);
        cancelled.setCancelledTime(now);
        cancelled.setCancelledBy(ShopOrder.CANCELLED_BY_CUSTOMER);
        cancelled.setUpdatedTime(now);
        when(repository.getById(7)).thenReturn(placed, cancelled);
        when(repository.changeStatusIf(eq(7), anyCollection(), eq(ShopOrder.STATUS_CANCELLED), any(),
                eq(ShopOrder.CANCELLED_BY_CUSTOMER))).thenReturn(1);
        List<ShopOrderItem> items = List.of(line(1906, 2, 7), line(null, 1, 7), line(206, 1, 7));
        when(itemRepository.listByOrder(7)).thenReturn(items);

        ShopOrder result = service.cancel(34, 7);

        // CANCELLABLE = {PLACED, PENDING_PAYMENT} (plan thanh-toan-payos §5.5)
        verify(repository).changeStatusIf(7, Set.of(ShopOrder.STATUS_PLACED, ShopOrder.STATUS_PENDING_PAYMENT),
                ShopOrder.STATUS_CANCELLED, now, ShopOrder.CANCELLED_BY_CUSTOMER);
        InOrder order = inOrder(stockService);
        order.verify(stockService).increase(206, 1);
        order.verify(stockService).increase(1906, 2);
        verify(stockService, times(2)).increase(anyInt(), anyInt());
        verify(repository, never()).lockStatus(any());
        assertThat(result.getStatus()).isEqualTo("CANCELLED");
        assertThat(result.getCancelledTime()).isEqualTo(now);
        assertThat(result.getCancelledBy()).isEqualTo(ShopOrder.CANCELLED_BY_CUSTOMER);
        assertThat(result.getItems()).isEqualTo(items);
    }

    @Test
    void tc20_myList_ganDongTheoLo() {
        List<ShopOrder> orders = List.of(order(3, 34, "PLACED"), order(2, 34, "CANCELLED"), order(1, 34, "PLACED"));
        Pageable pageable = new Pageable();
        when(repository.listByUser(34, pageable)).thenReturn(orders);
        when(repository.countByUser(34)).thenReturn(3L);
        when(itemRepository.listByOrders(List.of(3, 2, 1))).thenReturn(Map.of(
                3, List.of(line(206, 1, 3)),
                1, List.of(line(1906, 1, 1), line(1305, 2, 1))));

        Page<ShopOrder> page = service.myList(34, pageable);

        verify(itemRepository, times(1)).listByOrders(anyList());
        verify(itemRepository, never()).listByOrder(any());
        assertThat(page.getTotal()).isEqualTo(3L);
        assertThat(page.getPage()).isEqualTo(1);
        assertThat(page.getItems()).extracting(o -> o.getItems().size()).containsExactly(1, 0, 2);
        assertThat(page.getItems().get(2).getItems()).extracting(ShopOrderItem::getSizeId).containsExactly(1906, 1305);
    }

    @Test
    void tc20_myList_trangRong_khongGoiListByOrders() {
        Pageable pageable = new Pageable().setPage(3);
        when(repository.listByUser(34, pageable)).thenReturn(new ArrayList<>());
        when(repository.countByUser(34)).thenReturn(12L);

        Page<ShopOrder> page = service.myList(34, pageable);

        assertThat(page.getItems()).isEmpty();
        assertThat(page.getTotal()).isEqualTo(12L);
        verifyNoInteractions(itemRepository);
    }

    /* ---------- Quản trị đơn hàng (plan quan-ly-don-hang §9: TC-20 → TC-22) ---------- */

    @Test
    void tc20_changeStatus_404vaTrangThaiSai_dungThuTu() {
        when(repository.getById(999)).thenReturn(null);
        assertThatThrownBy(() -> service.changeStatus(999, "LOST"))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(404));
        assertThatThrownBy(() -> service.changeStatus(null, ShopOrder.STATUS_CONFIRMED))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(404));

        when(repository.getById(7)).thenReturn(order(7, 34, ShopOrder.STATUS_DELIVERED));
        assertThatThrownBy(() -> service.changeStatus(7, null))
                .isInstanceOf(AppException.class)
                .hasMessage("Invalid status.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));
        assertThatThrownBy(() -> service.changeStatus(7, "LOST"))
                .isInstanceOf(AppException.class)
                .hasMessage("Invalid status.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));

        verify(repository, never()).changeStatusIf(any(), anyCollection(), any(), any(), any());
        verifyNoInteractions(stockService, itemRepository);
    }

    @Test
    void tc20_changeStatus_25CaBangQuyetDinh() {
        LocalDateTime now = LocalDateTime.of(2026, 11, 19, 14, 5, 9);
        List<String> allStatuses = List.of(
                ShopOrder.STATUS_PLACED,
                ShopOrder.STATUS_CONFIRMED,
                ShopOrder.STATUS_SHIPPING,
                ShopOrder.STATUS_DELIVERED,
                ShopOrder.STATUS_CANCELLED
        );
        int checked = 0;

        for (String from : allStatuses) {
            for (String to : allStatuses) {
                checked++;
                reset(repository, itemRepository, stockService);

                ShopOrder current = order(7, 34, from);
                when(repository.getById(7)).thenReturn(current);

                if (from.equals(to)) {
                    assertThatThrownBy(() -> service.changeStatus(7, to))
                            .isInstanceOf(AppException.class)
                            .hasMessage("This order is already " + ShopOrder.LABELS.get(to) + ".")
                            .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));
                    verify(repository, never()).changeStatusIf(any(), anyCollection(), any(), any(), any());
                    verifyNoInteractions(stockService);
                } else if (ShopOrder.TRANSITIONS.get(from).contains(to)) {
                    boolean cancelling = ShopOrder.STATUS_CANCELLED.equals(to);
                    String expectedCancelledBy = cancelling ? ShopOrder.CANCELLED_BY_STORE : null;
                    ShopOrder updated = order(7, 34, to);
                    updated.setUpdatedTime(now);
                    if (cancelling) {
                        updated.setCancelledBy(ShopOrder.CANCELLED_BY_STORE);
                    }
                    List<ShopOrderItem> items = List.of(line(1906, 2, 7), line(null, 1, 7), line(206, 1, 7));

                    if (cancelling) {
                        when(repository.changeStatusIf(eq(7), eq(Set.of(from)), eq(to), eq(now),
                                eq(ShopOrder.CANCELLED_BY_STORE))).thenReturn(1);
                    } else {
                        when(repository.changeStatusIf(eq(7), eq(Set.of(from)), eq(to), eq(now), isNull()))
                                .thenReturn(1);
                    }
                    when(repository.adminGetByCode(current.getCode())).thenReturn(updated);
                    when(itemRepository.listByOrder(7)).thenReturn(items);

                    ShopOrder result = service.changeStatus(7, to);

                    assertThat(result.getStatus()).isEqualTo(to);
                    assertThat(result.getItems()).isEqualTo(items);
                    verify(repository, times(1)).changeStatusIf(7, Set.of(from), to, now, expectedCancelledBy);
                    verify(repository, never()).lockStatus(any());

                    if (cancelling) {
                        InOrder io = inOrder(stockService);
                        io.verify(stockService).increase(206, 1);
                        io.verify(stockService).increase(1906, 2);
                        verify(stockService, times(2)).increase(anyInt(), anyInt());
                    } else {
                        verifyNoInteractions(stockService);
                    }
                } else {
                    assertThatThrownBy(() -> service.changeStatus(7, to))
                            .isInstanceOf(AppException.class)
                            .hasMessage("Can't change this order from " + ShopOrder.LABELS.get(from)
                                    + " to " + ShopOrder.LABELS.get(to) + ".")
                            .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));
                    verify(repository, never()).changeStatusIf(any(), anyCollection(), any(), any(), any());
                    verifyNoInteractions(stockService);
                }
            }
        }
        assertThat(checked).isEqualTo(25);
    }

    @Test
    void tc21_changeStatus_thuaKhiDoiDongThoi() {
        LocalDateTime now = LocalDateTime.of(2026, 11, 19, 14, 5, 9);
        when(repository.getById(7)).thenReturn(order(7, 34, ShopOrder.STATUS_PLACED));
        when(repository.changeStatusIf(eq(7), eq(Set.of(ShopOrder.STATUS_PLACED)), eq(ShopOrder.STATUS_CONFIRMED),
                eq(now), isNull())).thenReturn(0);

        when(repository.lockStatus(7)).thenReturn(ShopOrder.STATUS_CANCELLED);
        assertThatThrownBy(() -> service.changeStatus(7, ShopOrder.STATUS_CONFIRMED))
                .isInstanceOf(AppException.class)
                .hasMessage("Can't change this order from Cancelled to Confirmed.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));

        when(repository.lockStatus(7)).thenReturn(ShopOrder.STATUS_CONFIRMED);
        assertThatThrownBy(() -> service.changeStatus(7, ShopOrder.STATUS_CONFIRMED))
                .isInstanceOf(AppException.class)
                .hasMessage("This order is already Confirmed.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));

        verifyNoInteractions(stockService, itemRepository);
    }

    @Test
    void tc22_statusCountVaAdminList() {
        when(repository.countByStatus("qa@nike.local")).thenReturn(Map.of(
                ShopOrder.STATUS_PLACED, 2L,
                ShopOrder.STATUS_DELIVERED, 1L
        ));

        Map<String, Long> counts = service.statusCount("qa@nike.local");

        assertThat(counts.keySet()).containsExactly(
                "ALL",
                ShopOrder.STATUS_PENDING_PAYMENT,
                ShopOrder.STATUS_PLACED,
                ShopOrder.STATUS_CONFIRMED,
                ShopOrder.STATUS_SHIPPING,
                ShopOrder.STATUS_DELIVERED,
                ShopOrder.STATUS_CANCELLED
        );
        assertThat(counts)
                .containsEntry("ALL", 3L)
                .containsEntry(ShopOrder.STATUS_PLACED, 2L)
                .containsEntry(ShopOrder.STATUS_CONFIRMED, 0L)
                .containsEntry(ShopOrder.STATUS_SHIPPING, 0L)
                .containsEntry(ShopOrder.STATUS_DELIVERED, 1L)
                .containsEntry(ShopOrder.STATUS_CANCELLED, 0L);

        List<ShopOrder> orders = List.of(order(2, 34, ShopOrder.STATUS_PLACED), order(1, 35, ShopOrder.STATUS_DELIVERED));
        Pageable pageable = new Pageable();
        when(repository.adminList("qa", ShopOrder.STATUS_PLACED, pageable)).thenReturn(orders);
        when(repository.adminCount("qa", ShopOrder.STATUS_PLACED)).thenReturn(2L);

        Page<ShopOrder> page = service.adminList("qa", ShopOrder.STATUS_PLACED, pageable);

        assertThat(page.getTotal()).isEqualTo(2L);
        assertThat(page.getPage()).isEqualTo(1);
        assertThat(page.getItems()).hasSize(2);
        assertThat(page.getItems()).allMatch(o -> o.getItems() == null);
        verify(itemRepository, never()).listByOrders(anyList());
        verifyNoInteractions(itemRepository);
    }

    /* ---------- Dashboard test-support thời gian (plan dashboard-giay §9: TC-23) ---------- */

    @Test
    void tc23_setTimes_404va400vaChiGhiMotCot() {
        LocalDateTime created = LocalDateTime.of(2026, 12, 5, 23, 59, 59);
        when(repository.getByCode("DH0000000000")).thenReturn(null);

        assertThatThrownBy(() -> service.setTimes("DH0000000000", created, null))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(404));
        assertThatThrownBy(() -> service.setTimes(null, null, null))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(404));
        assertThatThrownBy(() -> service.setTimes("   ", created, null))
                .isInstanceOf(AppException.class)
                .hasMessage("Order not found.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(404));

        ShopOrder existing = order(7, 34, ShopOrder.STATUS_DELIVERED);
        when(repository.getByCode(existing.getCode())).thenReturn(existing);
        assertThatThrownBy(() -> service.setTimes(existing.getCode(), null, null))
                .isInstanceOf(AppException.class)
                .hasMessage("Invalid request")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));
        verify(repository, never()).updateTimes(any(), any(), any());

        ShopOrder updated = order(7, 34, ShopOrder.STATUS_DELIVERED);
        updated.setCreatedTime(created);
        List<ShopOrderItem> items = List.of(line(1301, 1, 7));
        when(repository.getById(7)).thenReturn(updated);
        when(itemRepository.listByOrder(7)).thenReturn(items);

        ShopOrder result = service.setTimes(existing.getCode(), created, null);

        verify(repository, times(1)).updateTimes(7, created, null);
        verify(repository, never()).updateStatus(any(), any(), any());
        verify(repository, never()).changeStatusIf(any(), anyCollection(), any(), any(), any());
        assertThat(result.getCreatedTime()).isEqualTo(created);
        assertThat(result.getItems()).isEqualTo(items);
    }
}
