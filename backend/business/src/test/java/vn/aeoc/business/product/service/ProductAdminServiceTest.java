package vn.aeoc.business.product.service;

import io.minio.MinioClient;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.mock.web.MockMultipartFile;
import vn.aeoc.authenticate.service.FileStorageService;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.business.product.repository.ProductCategoryRepository;
import vn.aeoc.business.product.repository.ProductImageRepository;
import vn.aeoc.business.product.repository.ProductRepository;
import vn.aeoc.business.product.repository.ProductSizeRepository;
import vn.aeoc.entity.data.mysql.product.Product;
import vn.aeoc.entity.data.mysql.product.ProductImage;
import vn.aeoc.entity.data.mysql.product.ProductSize;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

/** Plan quan-ly-giay §9: TC-25 (upsert), TC-26 (syncSizes), TC-27 (changeStatus), TC-28 (uploadImage / updateImages). */
class ProductAdminServiceTest {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final LocalDateTime NOW = LocalDateTime.of(2026, 12, 1, 10, 30, 15);

    private ProductRepository repository;
    private ProductImageRepository imageRepository;
    private ProductSizeRepository sizeRepository;
    private ProductCategoryRepository categoryRepository;
    private FileStorageService storage;
    private ProductAdminService service;

    @BeforeEach
    void setUp() {
        repository = mock(ProductRepository.class);
        imageRepository = mock(ProductImageRepository.class);
        sizeRepository = mock(ProductSizeRepository.class);
        categoryRepository = mock(ProductCategoryRepository.class);
        storage = spy(new FileStorageService(mock(MinioClient.class)));
        doAnswer(call -> "http://files/nike-public/" + call.getArgument(0))
                .when(storage).putPublic(anyString(), any(), org.mockito.ArgumentMatchers.anyLong(), anyString());
        Clock clock = Clock.fixed(NOW.atZone(ZONE).toInstant(), ZONE);
        service = new ProductAdminService(repository, new QueryExecutor(Runnable::run), imageRepository,
                sizeRepository, categoryRepository, storage, clock);
    }

    private static ProductSize size(double value, Integer stock) {
        ProductSize size = new ProductSize();
        size.setSizeValue(BigDecimal.valueOf(value));
        size.setStock(stock);
        return size;
    }

    private static ProductSize stored(int id, String label, double value, int stock) {
        ProductSize size = size(value, stock);
        size.setId(id);
        size.setSizeLabel(label);
        return size;
    }

    private static Product product(Integer id, String status) {
        Product p = new Product();
        p.setId(id);
        p.setSlug("qa-shoe");
        p.setStatus(status);
        return p;
    }

    private static ProductImage image(int id) {
        ProductImage image = new ProductImage();
        image.setId(id);
        image.setProductId(7);
        return image;
    }

    private static Product addRequest() {
        Product p = new Product();
        p.setName("  QA Shoe  ");
        p.setSlug("qa-shoe");
        p.setStyleCode("QA0001-100");
        p.setCategoryId(5);
        p.setPrice(2_500_000L);
        p.setSizes(List.of(size(42, 10)));
        return p;
    }

    private void assertError(Runnable call, int status, String message) {
        assertThatThrownBy(call::run)
                .isInstanceOf(AppException.class)
                .hasMessage(message)
                .satisfies(e -> assertThat(((AppException) e).getStatusCode()).isEqualTo(status));
    }

    @Test
    void tc25_upsertThem_fieldServerQuanBiGhiDe() {
        when(categoryRepository.existsById(5)).thenReturn(true);
        Product saved = product(32, "DRAFT");
        when(repository.insertReturning(any())).thenReturn(saved);
        when(repository.adminGet(32)).thenReturn(saved);

        Product request = addRequest();
        request.setId(0);
        request.setStatus("PUBLISHED");
        request.setCreatedTime(LocalDateTime.of(2020, 1, 1, 0, 0));
        request.setSalePrice(0L);
        request.setBadge("");
        service.upsert(request);

        ArgumentCaptor<Product> captor = ArgumentCaptor.forClass(Product.class);
        verify(repository).insertReturning(captor.capture());
        Product inserted = captor.getValue();
        assertThat(inserted.getId()).isNull();
        assertThat(inserted.getStatus()).isEqualTo("DRAFT");
        assertThat(inserted.getCreatedTime()).isEqualTo(NOW);
        assertThat(inserted.getUpdatedTime()).isEqualTo(NOW);
        assertThat(inserted.getName()).isEqualTo("QA Shoe");
        assertThat(inserted.getSalePrice()).isNull();
        assertThat(inserted.getBadge()).isNull();
    }

    @Test
    void tc25_upsertThem_thuTuKiemVaKhongInsert() {
        Product request = addRequest();

        // category không tồn tại: kiểm trước cả slug trùng
        when(categoryRepository.existsById(5)).thenReturn(false);
        when(repository.existsSlug(any(), any())).thenReturn(true);
        assertError(() -> service.upsert(addRequest()), 400, "Category not found.");

        // slug trùng: kiểm trước style code trùng
        when(categoryRepository.existsById(5)).thenReturn(true);
        when(repository.existsStyleCode(any(), any())).thenReturn(true);
        assertError(() -> service.upsert(addRequest()), 400, "This slug is already in use.");

        when(repository.existsSlug(any(), any())).thenReturn(false);
        assertError(() -> service.upsert(addRequest()), 400, "This style code is already in use.");

        when(repository.existsStyleCode(any(), any())).thenReturn(false);
        Product sale = addRequest();
        sale.setSalePrice(2_500_000L);
        assertError(() -> service.upsert(sale), 400, "Sale price must be lower than the price.");

        Product dup = addRequest();
        dup.setSizes(List.of(size(42, 1), size(42.0, 5)));
        assertError(() -> service.upsert(dup), 400, "Each size can only appear once.");

        verify(repository, never()).insertReturning(any());
        verify(sizeRepository, never()).insertBatchReturning(anyList());
        assertThat(request.getName()).isEqualTo("  QA Shoe  ");
    }

    @Test
    void tc25_upsertSua_khongTonTaiLa404_slugCuaChinhNoKhongBaoTrung() {
        assertError(() -> {
            Product request = addRequest();
            request.setId(999999);
            service.upsert(request);
        }, 404, "Not found");
        verify(repository, never()).updateAdminFields(any());

        Product current = product(7, "DRAFT");
        when(repository.adminGet(7)).thenReturn(current);
        when(categoryRepository.existsById(5)).thenReturn(true);
        Product request = addRequest();
        request.setId(7);
        request.setSizes(null);
        service.upsert(request);

        verify(repository).existsSlug("qa-shoe", 7);
        verify(repository).updateAdminFields(request);
        assertThat(request.getUpdatedTime()).isEqualTo(NOW);
        verify(sizeRepository, never()).deleteByIds(anyCollection());
        verify(sizeRepository, never()).insertBatchReturning(anyList());
    }

    @Test
    void tc26_syncSizes_giuIdDoiTonThemXoa() {
        ProductSize a = stored(1, "EU 40", 40, 5);
        ProductSize b = stored(2, "EU 41", 41, 5);
        ProductSize c = stored(3, "EU 42", 42, 5);
        when(sizeRepository.listByProduct(7)).thenReturn(List.of(a, b, c));

        service.syncSizes(7, List.of(size(41, 7), size(42, 0), size(44, 3)), false);

        verify(sizeRepository).updateStock(2, 7);
        verify(sizeRepository).updateStock(3, 0);
        verify(sizeRepository, never()).updateStock(eq(1), anyInt());
        ArgumentCaptor<Collection<Integer>> deleted = ArgumentCaptor.forClass(Collection.class);
        verify(sizeRepository).deleteByIds(deleted.capture());
        assertThat(deleted.getValue()).containsExactly(1);
        ArgumentCaptor<List<ProductSize>> inserted = ArgumentCaptor.forClass(List.class);
        verify(sizeRepository).insertBatchReturning(inserted.capture());
        assertThat(inserted.getValue()).hasSize(1);
        assertThat(inserted.getValue().get(0).getSizeLabel()).isEqualTo("EU 44");
        assertThat(inserted.getValue().get(0).getProductId()).isEqualTo(7);
        assertThat(inserted.getValue().get(0).getStock()).isEqualTo(3);
    }

    @Test
    void tc26_syncSizes_nullKhongDungDen_rongKhiDangBanLoi_rongKhiAnXoaHet() {
        service.syncSizes(7, null, true);
        verifyNoInteractions(sizeRepository);

        assertError(() -> service.syncSizes(7, List.of(), true), 400,
                "A published product needs at least one size.");
        verifyNoInteractions(sizeRepository);

        when(sizeRepository.listByProduct(7)).thenReturn(
                List.of(stored(1, "EU 40", 40, 5), stored(2, "EU 41", 41, 5), stored(3, "EU 42", 42, 5)));
        service.syncSizes(7, List.of(), false);
        ArgumentCaptor<Collection<Integer>> deleted = ArgumentCaptor.forClass(Collection.class);
        verify(sizeRepository).deleteByIds(deleted.capture());
        assertThat(deleted.getValue()).containsExactlyInAnyOrder(1, 2, 3);
        verify(sizeRepository, never()).insertBatchReturning(anyList());
    }

    @Test
    void tc27_changeStatus() {
        Product request = new Product();
        request.setId(7);
        request.setStatus("PUBLISHED");
        when(repository.adminGet(7)).thenReturn(product(7, "DRAFT"));
        when(imageRepository.countByProduct(7)).thenReturn(0);

        assertError(() -> service.changeStatus(request), 400, "Add at least one image before publishing.");

        when(imageRepository.countByProduct(7)).thenReturn(1);
        when(sizeRepository.listByProduct(7)).thenReturn(List.of());
        assertError(() -> service.changeStatus(request), 400, "Add at least one size before publishing.");
        verify(repository, never()).updateStatus(anyInt(), anyString(), any());

        when(sizeRepository.listByProduct(7)).thenReturn(List.of(stored(1, "EU 42", 42, 5)));
        service.changeStatus(request);
        verify(repository).updateStatus(7, "PUBLISHED", NOW);

        // cùng trạng thái: không ghi
        when(repository.adminGet(7)).thenReturn(product(7, "PUBLISHED"));
        service.changeStatus(request);
        verify(repository).updateStatus(anyInt(), anyString(), any()); // vẫn chỉ 1 lần (lần trên)

        Product draft = new Product();
        draft.setId(7);
        draft.setStatus("DRAFT");
        assertError(() -> service.changeStatus(draft), 400, "Invalid status.");
        Product missing = new Product();
        missing.setId(999999);
        missing.setStatus("HIDDEN");
        assertError(() -> service.changeStatus(missing), 404, "Not found");
    }

    private static MockMultipartFile file(String name, byte[] bytes) {
        return new MockMultipartFile("file", name, "application/octet-stream", bytes);
    }

    private static final byte[] PNG = new byte[]{(byte) 0x89, 'P', 'N', 'G', 1, 2, 3, 4, 5, 6, 7, 8};

    @Test
    void tc28_uploadImage_loiTheoThuTuVaKhongGhi() throws Exception {
        when(repository.adminGet(7)).thenReturn(product(7, "DRAFT"));

        // đủ 5 ảnh: lỗi trước cả khi file rỗng
        when(imageRepository.countByProduct(7)).thenReturn(5);
        assertError(() -> service.uploadImage(7, null), 400, "A product can have up to 5 images.");

        when(imageRepository.countByProduct(7)).thenReturn(1);
        assertError(() -> service.uploadImage(7, null), 400, "Please choose an image.");
        assertError(() -> service.uploadImage(7, file("a.png", new byte[0])), 400, "Please choose an image.");
        assertError(() -> service.uploadImage(7, file("a.gif", PNG)), 415,
                "Only JPG, PNG or WEBP images are allowed.");
        assertError(() -> service.uploadImage(7, file("a.png", "<html>not an image</html>".getBytes())), 415,
                "File content doesn't match the .png format");
        assertError(() -> service.uploadImage(999999, file("a.png", PNG)), 404, "Not found");

        verify(storage, never()).putPublic(anyString(), any(), org.mockito.ArgumentMatchers.anyLong(), anyString());
        verify(imageRepository, never()).insertReturning(any());
    }

    @Test
    void tc28_uploadImage_thanhCongThemVaoCuoi() throws Exception {
        when(repository.adminGet(7)).thenReturn(product(7, "DRAFT"));
        when(imageRepository.countByProduct(7)).thenReturn(2);

        service.uploadImage(7, file("a.PNG", PNG));

        verify(storage).putPublic(anyString(), any(), org.mockito.ArgumentMatchers.anyLong(), eq("image/png"));
        ArgumentCaptor<ProductImage> captor = ArgumentCaptor.forClass(ProductImage.class);
        verify(imageRepository).insertReturning(captor.capture());
        assertThat(captor.getValue().getSortOrder()).isEqualTo(3);
        assertThat(captor.getValue().getUrl()).contains("products/qa-shoe/").endsWith(".png");
        verify(repository).touch(7, NOW);
    }

    @Test
    void tc28_updateImages_sapXepXoaVaLoi() {
        when(repository.adminGet(7)).thenReturn(product(7, "DRAFT"));
        when(imageRepository.listByProduct(7)).thenReturn(List.of(image(1), image(2), image(3)));

        ProductImage request = new ProductImage();
        request.setProductId(7);
        request.setImageIds(new ArrayList<>(List.of(3, 1)));
        service.updateImages(request);

        ArgumentCaptor<Collection<Integer>> removed = ArgumentCaptor.forClass(Collection.class);
        verify(imageRepository).deleteByIds(removed.capture());
        assertThat(removed.getValue()).containsExactly(2);
        verify(imageRepository).reorder(7, List.of(3, 1));
        verify(repository).touch(7, NOW);

        ProductImage foreign = new ProductImage();
        foreign.setProductId(7);
        foreign.setImageIds(List.of(1, 99));
        assertError(() -> service.updateImages(foreign), 400, "Image list doesn't match this product.");
        ProductImage twice = new ProductImage();
        twice.setProductId(7);
        twice.setImageIds(List.of(1, 1));
        assertError(() -> service.updateImages(twice), 400, "Image list doesn't match this product.");

        when(repository.adminGet(7)).thenReturn(product(7, "PUBLISHED"));
        ProductImage none = new ProductImage();
        none.setProductId(7);
        none.setImageIds(List.of());
        assertError(() -> service.updateImages(none), 400, "A published product needs at least one image.");

        ProductImage missing = new ProductImage();
        missing.setProductId(999999);
        missing.setImageIds(List.of(1));
        assertError(() -> service.updateImages(missing), 404, "Not found");
        verify(imageRepository).reorder(anyInt(), anyList()); // chỉ lần thành công đầu tiên
    }
}
