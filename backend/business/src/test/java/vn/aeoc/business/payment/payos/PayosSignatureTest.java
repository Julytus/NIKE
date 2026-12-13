package vn.aeoc.business.payment.payos;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.Test;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** TC-U1 (plan go-lut §9): chữ ký payOS vẫn đúng sau khi chuyển sang {@code business.payment.payos}. */
class PayosSignatureTest {
    private static final String KEY = "test-key";
    private static final String RAW = "amount=2499000&cancelUrl=http://localhost:4500/huy"
            + "&description=DH2611180001&orderCode=1001&returnUrl=http://localhost:4500/ok";

    /** HMAC-SHA256 hex tính độc lập với code đang kiểm. */
    private static String expectedHmac(String data) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(KEY.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
    }

    private static ObjectNode sample() {
        // Cố tình chèn khoá lộn thứ tự: chữ ký phải sắp xếp theo khoá
        ObjectNode data = new ObjectMapper().createObjectNode();
        data.put("orderCode", 1001);
        data.put("returnUrl", "http://localhost:4500/ok");
        data.put("amount", 2499000);
        data.put("description", "DH2611180001");
        data.put("cancelUrl", "http://localhost:4500/huy");
        return data;
    }

    @Test
    void signCreate_matchesHmacOfSortedQueryString() throws Exception {
        String signature = PayosSignature.signCreate(2499000, "http://localhost:4500/huy", "DH2611180001",
                1001, "http://localhost:4500/ok", KEY);

        assertEquals(expectedHmac(RAW), signature);
    }

    @Test
    void signData_sortsKeys_sameAsSignCreate() throws Exception {
        assertEquals(expectedHmac(RAW), PayosSignature.signData(sample(), KEY));
    }

    @Test
    void verify_acceptsCorrectSignature_rejectsOneCharChanged() throws Exception {
        String signature = expectedHmac(RAW);
        char last = signature.charAt(signature.length() - 1);
        String tampered = signature.substring(0, signature.length() - 1) + (last == '0' ? '1' : '0');

        assertTrue(PayosSignature.verify(sample(), signature, KEY));
        assertFalse(PayosSignature.verify(sample(), tampered, KEY));
    }

    /**
     * TC-20 (plan thanh-toan-payos §9): payload webhook mẫu trong tài liệu payOS + khoá mẫu → chữ ký cố định. Giá trị mong
     * đợi tính độc lập bằng {@code node:crypto} (cách automation {@code utils/payos.js} ký), nên test này cũng giữ hai
     * bên ký giống nhau. Sửa một field của {@code data} → {@code verify} false.
     */
    @Test
    void tc20_webhookMauPayos_chuKyCoDinh_suaMotFieldLaSai() throws Exception {
        String key = "1a54716c8f0efb2744fb28b6e38b25da7f67a925d98bc1c18bd8faaecadd7675";
        com.fasterxml.jackson.databind.node.ObjectNode data = new com.fasterxml.jackson.databind.ObjectMapper()
                .createObjectNode();
        data.put("orderCode", 123);
        data.put("amount", 3000);
        data.put("description", "VQRIO123");
        data.put("accountNumber", "12345678");
        data.put("reference", "TF230204212323");
        data.put("transactionDateTime", "2023-02-04 18:25:00");
        data.put("currency", "VND");
        data.put("paymentLinkId", "124c33293c43417ab7879e14c8d9eb18");
        data.put("code", "00");
        data.put("desc", "Thành công");
        for (String empty : new String[]{"counterAccountBankId", "counterAccountBankName", "counterAccountName",
                "counterAccountNumber", "virtualAccountName", "virtualAccountNumber"}) {
            data.put(empty, "");
        }
        String expected = "412e915d2871504ed31be63c8f62a149a4410d34c4c42affc9006ef9917eaa03";
        assertEquals(expected, PayosSignature.signData(data, key));
        assertTrue(PayosSignature.verify(data, expected, key));

        data.put("amount", 3001);
        assertFalse(PayosSignature.verify(data, expected, key));
    }
}
