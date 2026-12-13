package vn.aeoc.business.payment;

import org.springframework.stereotype.Component;
import vn.aeoc.business.payment.payos.PayosClient;
import vn.aeoc.business.payment.payos.PayosCreateLinkRequest;
import vn.aeoc.business.payment.payos.PayosCreateLinkResult;
import vn.aeoc.business.payment.payos.PayosProperties;

/** Cổng payOS thật: bọc {@link PayosClient} có sẵn, khoá webhook = {@code payos.checksum-key}. */
@Component
public class PayosGateway implements PaymentGateway {
    private final PayosClient client;
    private final PayosProperties properties;

    public PayosGateway(PayosClient client, PayosProperties properties) {
        this.client = client;
        this.properties = properties;
    }

    @Override
    public PayosCreateLinkResult createLink(PayosCreateLinkRequest request) {
        return client.createLink(request);
    }

    @Override
    public PayosClient.PaymentLinkStatus getStatus(long orderCode) {
        return client.getStatus(orderCode);
    }

    @Override
    public void cancelLink(long orderCode) {
        client.cancelLink(orderCode);
    }

    @Override
    public String checksumKey() {
        return properties.getChecksumKey();
    }
}
