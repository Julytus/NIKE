package vn.aeoc.business.product.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.unit.DataSize;
import org.springframework.web.multipart.MultipartFile;
import vn.aeoc.authenticate.service.FileStorageService;
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.constant.ErrorCode;
import vn.aeoc.base.exception.AppException;
import vn.aeoc.base.service.BaseService;
import vn.aeoc.base.util.QueryExecutor;
import vn.aeoc.business.product.repository.ProductCategoryRepository;
import vn.aeoc.business.product.repository.ProductImageRepository;
import vn.aeoc.business.product.repository.ProductRepository;
import vn.aeoc.business.product.repository.ProductSizeRepository;
import vn.aeoc.business.product.seed.ShoeSeedData;
import vn.aeoc.entity.data.mysql.product.Product;
import vn.aeoc.entity.data.mysql.product.ProductImage;
import vn.aeoc.entity.data.mysql.product.ProductSize;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Quản trị sản phẩm (plan quan-ly-giay §5): danh sách / chi tiết mọi trạng thái, thêm / sửa kèm danh sách size + tồn
 * kho, tải / sắp xếp / xoá ảnh, xuất bản / ẩn. Backend không validate định dạng (việc của frontend); chỉ giữ quy tắc
 * cần tra DB (trùng slug / mã, danh mục tồn tại, đủ ảnh + size mới xuất bản).
 */
@Service
public class ProductAdminService extends BaseService<ProductRepository, Product, Integer> {
    public static final String STATUS_PUBLISHED = ProductRepository.STATUS_PUBLISHED;
    public static final String STATUS_HIDDEN = ProductRepository.STATUS_HIDDEN;
    public static final int MAX_IMAGES = 5;
    public static final DataSize MAX_IMAGE_SIZE = DataSize.ofMegabytes(10);
    public static final Set<String> IMAGE_EXTENSIONS = Set.of("jpg", "jpeg", "png", "webp");

    public static final String CATEGORY_NOT_FOUND = "Category not found.";
    public static final String SLUG_IN_USE = "This slug is already in use.";
    public static final String STYLE_CODE_IN_USE = "This style code is already in use.";
    public static final String SALE_PRICE_TOO_HIGH = "Sale price must be lower than the price.";
    public static final String DUPLICATE_SIZE = "Each size can only appear once.";
    public static final String PUBLISHED_NEEDS_SIZE = "A published product needs at least one size.";
    public static final String PUBLISHED_NEEDS_IMAGE = "A published product needs at least one image.";
    public static final String TOO_MANY_IMAGES = "A product can have up to 5 images.";
    public static final String CHOOSE_IMAGE = "Please choose an image.";
    public static final String IMAGE_TYPE = "Only JPG, PNG or WEBP images are allowed.";
    public static final String IMAGE_LIST_MISMATCH = "Image list doesn't match this product.";
    public static final String INVALID_STATUS = "Invalid status.";
    public static final String PUBLISH_NEEDS_IMAGE = "Add at least one image before publishing.";
    public static final String PUBLISH_NEEDS_SIZE = "Add at least one size before publishing.";

    private static final ZoneId DEFAULT_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final ProductImageRepository imageRepository;
    private final ProductSizeRepository sizeRepository;
    private final ProductCategoryRepository categoryRepository;
    private final FileStorageService fileStorageService;
    private final Clock clock;

    @Autowired
    public ProductAdminService(ProductRepository repository, QueryExecutor queryExecutor,
                               ProductImageRepository imageRepository, ProductSizeRepository sizeRepository,
                               ProductCategoryRepository categoryRepository, FileStorageService fileStorageService) {
        this(repository, queryExecutor, imageRepository, sizeRepository, categoryRepository, fileStorageService,
                Clock.system(DEFAULT_ZONE));
    }

    /** Cho unit test truyền {@link Clock} cố định. */
    public ProductAdminService(ProductRepository repository, QueryExecutor queryExecutor,
                               ProductImageRepository imageRepository, ProductSizeRepository sizeRepository,
                               ProductCategoryRepository categoryRepository, FileStorageService fileStorageService,
                               Clock clock) {
        super(repository, queryExecutor);
        this.imageRepository = imageRepository;
        this.sizeRepository = sizeRepository;
        this.categoryRepository = categoryRepository;
        this.fileStorageService = fileStorageService;
        this.clock = clock;
    }

    /* ---------- Đọc ---------- */

    public Page<Product> list(String keyword, Integer categoryId, String status, Pageable pageable) {
        var condition = repository.adminCondition(keyword, categoryId, status);
        return pageQuery(pageable,
                () -> repository.adminList(condition, pageable),
                () -> repository.adminCount(condition));
    }

    /** Sản phẩm mọi trạng thái kèm ảnh (theo sort_order) và size (theo size_value). */
    public Product get(Integer id) {
        Product product = require(id);
        product.setImages(imageRepository.listByProduct(id));
        product.setSizes(sizeRepository.listByProduct(id));
        return product;
    }

    /* ---------- Thêm / sửa ---------- */

    @Transactional
    public Product upsert(Product request) {
        boolean creating = request.getId() == null || request.getId() <= 0;
        Product current = creating ? null : require(request.getId());
        Integer exceptId = creating ? null : current.getId();

        request.setName(trim(request.getName()));
        request.setSlug(trim(request.getSlug()));
        request.setStyleCode(trim(request.getStyleCode()));
        request.setSubtitle(trim(request.getSubtitle()));
        request.setDescription(trim(request.getDescription()));
        request.setBadge(blankToNull(request.getBadge()));
        if (request.getSalePrice() != null && request.getSalePrice() == 0L) {
            request.setSalePrice(null);
        }

        if (request.getCategoryId() == null || !categoryRepository.existsById(request.getCategoryId())) {
            throw new AppException(ErrorCode.BAD_REQUEST, CATEGORY_NOT_FOUND);
        }
        if (request.getSlug() != null && repository.existsSlug(request.getSlug(), exceptId)) {
            throw new AppException(ErrorCode.BAD_REQUEST, SLUG_IN_USE);
        }
        if (request.getStyleCode() != null && repository.existsStyleCode(request.getStyleCode(), exceptId)) {
            throw new AppException(ErrorCode.BAD_REQUEST, STYLE_CODE_IN_USE);
        }
        if (request.getSalePrice() != null && request.getPrice() != null
                && request.getSalePrice() >= request.getPrice()) {
            throw new AppException(ErrorCode.BAD_REQUEST, SALE_PRICE_TOO_HIGH);
        }
        boolean published = !creating && STATUS_PUBLISHED.equals(current.getStatus());
        checkSizes(request.getSizes(), published);

        LocalDateTime now = now();
        List<ProductSize> sizes = request.getSizes();
        Integer id;
        if (creating) {
            // Field do server quản lý: ghi đè, không lấy từ client.
            request.setId(null);
            request.setStatus(ProductRepository.STATUS_DRAFT);
            request.setCreatedTime(now);
            request.setUpdatedTime(now);
            id = repository.insertReturning(request).getId();
        } else {
            id = current.getId();
            request.setId(id);
            request.setUpdatedTime(now);
            repository.updateAdminFields(request);
        }
        syncSizes(id, sizes, published);
        return get(id);
    }

    /**
     * Đồng bộ size với danh sách gửi lên (khoá là nhãn size): nhãn đã có chỉ đổi tồn kho (giữ id), nhãn mới thì thêm,
     * nhãn không còn thì xoá. {@code sizes == null} → không đụng; {@code []} khi đang bán → lỗi.
     */
    void syncSizes(Integer productId, List<ProductSize> sizes, boolean published) {
        if (sizes == null) {
            return;
        }
        if (sizes.isEmpty() && published) {
            throw new AppException(ErrorCode.BAD_REQUEST, PUBLISHED_NEEDS_SIZE);
        }
        Map<String, ProductSize> existing = sizeRepository.listByProduct(productId).stream()
                .collect(Collectors.toMap(ProductSize::getSizeLabel, Function.identity()));
        Set<String> wanted = new HashSet<>();
        List<ProductSize> toInsert = new ArrayList<>();
        List<ProductSize> toUpdate = new ArrayList<>();
        for (ProductSize size : sizes) {
            String label = ShoeSeedData.sizeLabel(size.getSizeValue());
            wanted.add(label);
            ProductSize old = existing.get(label);
            if (old != null) {
                toUpdate.add(withStock(old.getId(), size.getStock()));
            } else {
                ProductSize created = new ProductSize();
                created.setProductId(productId);
                created.setSizeLabel(label);
                created.setSizeValue(size.getSizeValue());
                created.setStock(size.getStock());
                toInsert.add(created);
            }
        }
        List<Integer> toDelete = existing.values().stream()
                .filter(s -> !wanted.contains(s.getSizeLabel()))
                .map(ProductSize::getId)
                .toList();
        sizeRepository.deleteByIds(toDelete);
        for (ProductSize size : toUpdate) {
            sizeRepository.updateStock(size.getId(), size.getStock());
        }
        if (!toInsert.isEmpty()) {
            sizeRepository.insertBatchReturning(toInsert);
        }
    }

    /** Hai dòng cùng size → lỗi; {@code []} khi đang bán → lỗi. */
    private void checkSizes(List<ProductSize> sizes, boolean published) {
        if (sizes == null) {
            return;
        }
        Set<String> labels = new HashSet<>();
        for (ProductSize size : sizes) {
            if (size == null || size.getSizeValue() == null) {
                throw new AppException(ErrorCode.BAD_REQUEST);
            }
            if (!labels.add(ShoeSeedData.sizeLabel(size.getSizeValue()))) {
                throw new AppException(ErrorCode.BAD_REQUEST, DUPLICATE_SIZE);
            }
        }
        if (sizes.isEmpty() && published) {
            throw new AppException(ErrorCode.BAD_REQUEST, PUBLISHED_NEEDS_SIZE);
        }
    }

    private static ProductSize withStock(Integer id, Integer stock) {
        ProductSize size = new ProductSize();
        size.setId(id);
        size.setStock(stock);
        return size;
    }

    /* ---------- Ảnh ---------- */

    /** Thêm ảnh vào cuối; trả danh sách ảnh sau khi thêm (plan §5.4, thứ tự kiểm theo §5.4). */
    @Transactional
    public List<ProductImage> uploadImage(Integer productId, MultipartFile file) {
        Product product = require(productId);
        int count = imageRepository.countByProduct(productId);
        if (count >= MAX_IMAGES) {
            throw new AppException(ErrorCode.BAD_REQUEST, TOO_MANY_IMAGES);
        }
        if (file == null || file.isEmpty()) {
            throw new AppException(ErrorCode.BAD_REQUEST, CHOOSE_IMAGE);
        }
        String ext = fileStorageService.requireExtension(file, IMAGE_EXTENSIONS, IMAGE_TYPE);
        fileStorageService.requireMaxSize(file, MAX_IMAGE_SIZE);
        fileStorageService.verifySignature(file, ext);

        String key = "products/" + product.getSlug() + "/" + UUID.randomUUID() + "." + ext;
        String url;
        try (InputStream in = file.getInputStream()) {
            url = fileStorageService.putPublic(key, in, file.getSize(), contentTypeOf(ext));
        } catch (IOException e) {
            throw new AppException(ErrorCode.UPLOAD_FILE_FAILED);
        }
        ProductImage image = new ProductImage();
        image.setProductId(productId);
        image.setUrl(url);
        image.setSortOrder(count + 1);
        imageRepository.insertReturning(image);
        repository.touch(productId, now());
        return imageRepository.listByProduct(productId);
    }

    /**
     * {@code request.imageIds} = ảnh giữ lại theo thứ tự mới; ảnh không có trong danh sách bị xoá (chỉ dòng DB,
     * object MinIO giữ nguyên — plan §4).
     */
    @Transactional
    public List<ProductImage> updateImages(ProductImage request) {
        Product product = require(request == null ? null : request.getProductId());
        if (request.getImageIds() == null) {
            throw new AppException(ErrorCode.BAD_REQUEST);
        }
        List<Integer> ids = request.getImageIds();
        Set<Integer> currentIds = imageRepository.listByProduct(product.getId()).stream()
                .map(ProductImage::getId)
                .collect(Collectors.toCollection(LinkedHashSet::new));
        if (new HashSet<>(ids).size() != ids.size() || !currentIds.containsAll(ids)) {
            throw new AppException(ErrorCode.BAD_REQUEST, IMAGE_LIST_MISMATCH);
        }
        if (ids.isEmpty() && STATUS_PUBLISHED.equals(product.getStatus())) {
            throw new AppException(ErrorCode.BAD_REQUEST, PUBLISHED_NEEDS_IMAGE);
        }
        Set<Integer> removed = new LinkedHashSet<>(currentIds);
        removed.removeAll(ids);
        imageRepository.deleteByIds(removed);
        imageRepository.reorder(product.getId(), ids);
        repository.touch(product.getId(), now());
        return imageRepository.listByProduct(product.getId());
    }

    /* ---------- Trạng thái ---------- */

    @Transactional
    public Product changeStatus(Product request) {
        Product current = require(request == null ? null : request.getId());
        String status = request.getStatus();
        if (!STATUS_PUBLISHED.equals(status) && !STATUS_HIDDEN.equals(status)) {
            throw new AppException(ErrorCode.BAD_REQUEST, INVALID_STATUS);
        }
        if (!status.equals(current.getStatus())) {
            if (STATUS_PUBLISHED.equals(status)) {
                if (imageRepository.countByProduct(current.getId()) == 0) {
                    throw new AppException(ErrorCode.BAD_REQUEST, PUBLISH_NEEDS_IMAGE);
                }
                if (sizeRepository.listByProduct(current.getId()).isEmpty()) {
                    throw new AppException(ErrorCode.BAD_REQUEST, PUBLISH_NEEDS_SIZE);
                }
            }
            repository.updateStatus(current.getId(), status, now());
        }
        return get(current.getId());
    }

    /* ---------- Hỗ trợ ---------- */

    /** Sản phẩm (thẻ quản trị) theo id; không có → 404. */
    private Product require(Integer id) {
        Product product = id == null ? null : repository.adminGet(id);
        if (product == null) {
            throw new AppException(ErrorCode.DATA_NOT_FOUND);
        }
        return product;
    }

    /** Giờ hiện tại cắt tới giây (cột DATETIME không có phần thập phân). */
    private LocalDateTime now() {
        return LocalDateTime.now(clock).truncatedTo(ChronoUnit.SECONDS);
    }

    private static String contentTypeOf(String ext) {
        return switch (ext) {
            case "png" -> "image/png";
            case "webp" -> "image/webp";
            default -> "image/jpeg";
        };
    }

    private static String trim(String value) {
        return value == null ? null : value.trim();
    }

    private static String blankToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
