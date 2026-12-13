package vn.aeoc.business.shoporder.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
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
import vn.aeoc.entity.data.mysql.cart.CartLine;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrder;
import vn.aeoc.entity.data.mysql.shoporder.ShopOrderItem;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Plan thanh-toan-payos §9 TC-21 → TC-24: {@code payosOrderCodeOf}, {@code create} PAYOS (tham số tạo link, cổng lỗi →
 * 502), {@code handleWebhook} (6 nhánh §5.3), {@code expireOverdue} (PAID / chưa trả / cổng lỗi).
 */
class ShopOrderPaymentTest {
    private static final ZoneId VN = ZoneId.of("Asia/Ho_Chi_Minh");
    /** 13/12/2026 10:20:00 giờ VN = epoch 1797132000. */
    private static final Clock CLOCK = Clock.fixed(Instant.ofEpochSecond(1_797_132_000L), VN);
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 13, 10, 20, 0);
    private static final String FE = "http://localhost:4500";
    private static final String KEY = "nike-sandbox-checksum-key";
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private ShopOrderRepository repository;
    private ShopOrderItemRepository itemRepository;
    private CartService cartService;
    private ProductStockService stockService;
    private PaymentGateway gateway;
    private ShopOrderService service;

    @BeforeEach
    void setUp() {
        repository = mock(ShopOrderRepository.class);
        itemRepository = mock(ShopOrderItemRepository.class);
        cartService = mock(CartService.class);
        stockService = mock(ProductStockService.class);
        gateway = mock(PaymentGateway.class);
        PaymentGateways gateways = mock(PaymentGateways.class);
        when(gateways.current()).thenReturn(gateway);
        when(gateway.checksumKey()).thenReturn(KEY);
        service = new ShopOrderService(repository, new QueryExecutor(Runnable::run), itemRepository, cartService,
                stockService, gateways, new TransactionTemplate(mock(PlatformTransactionManager.class)), FE + "/",
                CLOCK);
    }

    /* ---------- TC-21 ---------- */

    @Test
    void tc21_payosOrderCodeOf() {
        assertThat(ShopOrderService.payosOrderCodeOf(NOW, 41)).isEqualTo(17_971_320_000_041L);
        assertThat(ShopOrderService.payosOrderCodeOf(NOW, 42)).isEqualTo(17_971_320_000_042L);
        assertThat(ShopOrderService.payosOrderCodeOf(NOW.plusSeconds(1), 41)).isEqualTo(17_971_320_010_041L);
        assertThat(ShopOrderService.payosOrderCodeOf(NOW, 10_041)).isEqualTo(17_971_320_000_041L);
        assertThat(ShopOrderService.payosOrderCodeOf(LocalDateTime.of(2099, 12, 31, 23, 59, 59), 9_999))
                .isLessThan(1L << 53);
    }

    /* ---------- TC-22 ---------- */

    private void stubCreate() {
        CartLine line = new CartLine();
        line.setSizeId(1902);
        line.setQuantity(1);
        line.setStatus(CartLine.AVAILABLE);
        line.setStock(20);
        line.setAvailableQuantity(1);
        line.setProductId(19);
        line.setName("Nike Precision 8 Low");
        line.setSizeLabel("EU 39");
        line.setUnitPrice(2_000_000L);
        line.setLineTotal(2_000_000L);
        when(cartService.check(anyList()))
                .thenReturn(new CartCheck(List.of(line), 1, 2_000_000L, 30_000L, 2_030_000L));
        when(stockService.decrease(anyInt(), anyInt())).thenReturn(true);
        when(repository.insertReturning(any())).thenAnswer(inv -> {
            ShopOrder copy = new ShopOrder();
            copy.setId(41);
            return copy;
        });
        ShopOrder saved = new ShopOrder();
        saved.setId(41);
        saved.setUserId(34);
        saved.setCode("DH2612130041");
        when(repository.getByCode("DH2612130041")).thenReturn(saved);
    }

    private static ShopOrder payosRequest() {
        ShopOrder request = new ShopOrder();
        request.setReceiverName("Customer One");
        request.setPhone("0901234567");
        request.setAddress("12 Nguyen Hue Street");
        request.setPaymentMethod("PAYOS");
        ShopOrderItem item = new ShopOrderItem();
        item.setSizeId(1902);
        item.setQuantity(1);
        request.setItems(new ArrayList<>(List.of(item)));
        return request;
    }

    @Test
    void tc22_createPayos_goiCongDungThamSo_luuLink() {
        stubCreate();
        when(gateway.createLink(any())).thenReturn(
                new PayosCreateLinkResult(FE + "/payment/sandbox/17971320000041", "sandbox-17971320000041"));

        service.create(34, payosRequest());

        ArgumentCaptor<ShopOrder> inserted = ArgumentCaptor.forClass(ShopOrder.class);
        verify(repository).insertReturning(inserted.capture());
        assertThat(inserted.getValue().getStatus()).isEqualTo(ShopOrder.STATUS_PENDING_PAYMENT);
        assertThat(inserted.getValue().getPaymentMethod()).isEqualTo(ShopOrder.PAYMENT_PAYOS);

        ArgumentCaptor<PayosCreateLinkRequest> link = ArgumentCaptor.forClass(PayosCreateLinkRequest.class);
        verify(gateway).createLink(link.capture());
        PayosCreateLinkRequest r = link.getValue();
        assertThat(r.orderCode()).isEqualTo(17_971_320_000_041L);
        assertThat(r.amount()).isEqualTo(2_030_000L);
        assertThat(r.description()).isEqualTo("DH2612130041");
        assertThat(r.returnUrl()).isEqualTo(FE + "/checkout/result/DH2612130041");
        assertThat(r.cancelUrl()).isEqualTo(r.returnUrl());
        assertThat(r.expiredAt()).isEqualTo(1_797_132_000L + 900);
        assertThat(r.items()).containsExactly(
                new PayosCreateLinkRequest.Item("Nike Precision 8 Low EU 39", 1, 2_000_000L));
        verify(repository).updatePayment(41, 17_971_320_000_041L, FE + "/payment/sandbox/17971320000041",
                NOW.plusMinutes(15));
    }

    @Test
    void tc22_congLoi_502_khongLuuLink() {
        stubCreate();
        when(gateway.createLink(any())).thenThrow(new AppException(ErrorCode.PAYMENT_GATEWAY_ERROR));

        assertThatThrownBy(() -> service.create(34, payosRequest()))
                .isInstanceOf(AppException.class)
                .hasMessage("Couldn't connect to the payment service. Please try again or choose Cash on Delivery.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(502));
        verify(repository, never()).updatePayment(anyInt(), anyLong(), anyString(), any());
    }

    /* ---------- TC-23 ---------- */

    private static ShopOrder order(int id, String status, long total) {
        ShopOrder order = new ShopOrder();
        order.setId(id);
        order.setCode("DH26121300" + id);
        order.setUserId(34);
        order.setStatus(status);
        order.setTotal(total);
        order.setPaymentMethod(ShopOrder.PAYMENT_PAYOS);
        order.setPayosOrderCode(17_971_320_000_000L + id);
        order.setPaymentExpiresAt(NOW.minusMinutes(1));
        return order;
    }

    private static ObjectNode webhook(long orderCode, long amount, String dataCode, String key) {
        ObjectNode data = MAPPER.createObjectNode();
        data.put("orderCode", orderCode);
        data.put("amount", amount);
        data.put("description", "DH2612130041");
        data.put("reference", "FT25347123456");
        data.put("code", dataCode);
        data.put("desc", "success");
        ObjectNode body = MAPPER.createObjectNode();
        body.put("code", "00");
        body.put("desc", "success");
        body.set("data", data);
        body.put("signature", PayosSignature.signData(data, key));
        return body;
    }

    @Test
    void tc23_handleWebhook_dungThuTu() {
        long oc = 17_971_320_000_041L;
        assertThatThrownBy(() -> service.handleWebhook(webhook(oc, 2_030_000L, "00", "another-key")))
                .isInstanceOf(AppException.class)
                .hasMessage("Invalid signature.")
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(400));
        ObjectNode noSignature = webhook(oc, 2_030_000L, "00", KEY);
        noSignature.remove("signature");
        assertThatThrownBy(() -> service.handleWebhook(noSignature)).hasMessage("Invalid signature.");

        assertThat(service.handleWebhook(webhook(oc, 2_030_000L, "01", KEY)).outcome())
                .isEqualTo(PaymentWebhookResult.IGNORED);

        when(repository.getByPayosOrderCode(123L)).thenReturn(null);
        assertThat(service.handleWebhook(webhook(123L, 2_030_000L, "00", KEY)))
                .isEqualTo(new PaymentWebhookResult(123L, PaymentWebhookResult.NOT_FOUND));

        ShopOrder pending = order(41, ShopOrder.STATUS_PENDING_PAYMENT, 2_030_000L);
        when(repository.getByPayosOrderCode(oc)).thenReturn(pending);
        assertThat(service.handleWebhook(webhook(oc, 2_029_000L, "00", KEY)).outcome())
                .isEqualTo(PaymentWebhookResult.AMOUNT_MISMATCH);

        when(repository.getByPayosOrderCode(oc)).thenReturn(order(41, ShopOrder.STATUS_CANCELLED, 2_030_000L));
        assertThat(service.handleWebhook(webhook(oc, 2_030_000L, "00", KEY)).outcome())
                .isEqualTo(PaymentWebhookResult.LATE_PAYMENT);
        verify(repository, never()).markPaid(any(), any(), any());

        when(repository.getByPayosOrderCode(oc)).thenReturn(pending);
        when(repository.markPaid(41, NOW, "FT25347123456")).thenReturn(1);
        assertThat(service.handleWebhook(webhook(oc, 2_030_000L, "00", KEY)))
                .isEqualTo(new PaymentWebhookResult(oc, PaymentWebhookResult.PAID));

        when(repository.markPaid(41, NOW, "FT25347123456")).thenReturn(0);
        when(repository.getById(41)).thenReturn(order(41, ShopOrder.STATUS_PLACED, 2_030_000L));
        assertThat(service.handleWebhook(webhook(oc, 2_030_000L, "00", KEY)).outcome())
                .isEqualTo(PaymentWebhookResult.DUPLICATE);

        verify(stockService, never()).increase(anyInt(), anyInt());
    }

    /* ---------- TC-24 ---------- */

    @Test
    void tc24_expireOverdue_daTra_chuaTra_congLoi() {
        ShopOrder paid = order(1, ShopOrder.STATUS_PENDING_PAYMENT, 2_030_000L);
        ShopOrder unpaid = order(2, ShopOrder.STATUS_PENDING_PAYMENT, 2_030_000L);
        ShopOrder broken = order(3, ShopOrder.STATUS_PENDING_PAYMENT, 2_030_000L);
        when(repository.listOverdue(NOW)).thenReturn(List.of(paid, unpaid, broken));
        when(gateway.getStatus(paid.getPayosOrderCode()))
                .thenReturn(new PayosClient.PaymentLinkStatus("PAID", 2_030_000L, "SBX1234567890", null));
        when(gateway.getStatus(unpaid.getPayosOrderCode()))
                .thenReturn(new PayosClient.PaymentLinkStatus("PENDING", 2_030_000L, null, null));
        when(gateway.getStatus(broken.getPayosOrderCode()))
                .thenThrow(new AppException(ErrorCode.PAYMENT_GATEWAY_ERROR));
        when(repository.markPaid(1, NOW, "SBX1234567890")).thenReturn(1);
        when(repository.changeStatusIf(eq(2), eq(Set.of(ShopOrder.STATUS_PENDING_PAYMENT)),
                eq(ShopOrder.STATUS_CANCELLED), eq(NOW), eq(ShopOrder.CANCELLED_BY_SYSTEM))).thenReturn(1);
        ShopOrderItem item = new ShopOrderItem();
        item.setSizeId(1907);
        item.setQuantity(1);
        when(itemRepository.listByOrder(2)).thenReturn(List.of(item));

        PaymentExpiryResult result = service.expireOverdue();

        assertThat(result).isEqualTo(new PaymentExpiryResult(3, 1, 1));
        verify(repository).markPaid(1, NOW, "SBX1234567890");
        verify(gateway).cancelLink(unpaid.getPayosOrderCode());
        verify(stockService).increase(1907, 1);
        verify(gateway, never()).cancelLink(broken.getPayosOrderCode());
        verify(repository, never()).changeStatusIf(eq(3), any(), any(), any(), any());
        verify(repository, never()).markPaid(eq(3), any(), any());
    }
}
