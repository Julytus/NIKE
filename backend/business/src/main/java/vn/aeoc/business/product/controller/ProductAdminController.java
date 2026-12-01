package vn.aeoc.business.product.controller;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import vn.aeoc.authenticate.controller.BaseController;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.authenticate.util.Mapper;
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.business.product.service.ProductAdminService;
import vn.aeoc.entity.data.mysql.product.Product;
import vn.aeoc.entity.data.mysql.product.ProductImage;

import java.security.Principal;
import java.util.List;

/**
 * API quản trị sản phẩm (plan quan-ly-giay §5): resource {@code PRODUCT} (uri {@code /product/}). Đường dẫn công khai
 * của cửa hàng là {@code /product/public/**} ở {@link ProductPublicController}, không trùng.
 */
@RestController
public class ProductAdminController extends BaseController {
    private static final String URI = "/product/";

    private final ProductAdminService productAdminService;

    public ProductAdminController(ProductAdminService productAdminService, UserService userService) {
        super(userService);
        this.productAdminService = productAdminService;
    }

    @GetMapping("/product/list")
    public ResponseEntity<ApiResponse<Page<Product>>> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer categoryId,
            @RequestParam(required = false) String status,
            @ParameterObject Pageable pageable,
            Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return Mapper.map(productAdminService.list(keyword, categoryId, status, pageable), ApiResponse::okEntity);
    }

    @GetMapping("/product/get")
    public ResponseEntity<ApiResponse<Product>> get(@RequestParam Integer id, Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return Mapper.map(productAdminService.get(id), ApiResponse::okEntity);
    }

    @PostMapping("/product/update")
    public ResponseEntity<ApiResponse<Product>> update(@RequestBody Product request, Principal principal) {
        boolean creating = request.getId() == null || request.getId() <= 0;
        checkPermission(principal, URI, creating ? "ADD" : "UPDATE");
        return Mapper.map(productAdminService.upsert(request), ApiResponse::okEntity);
    }

    @PostMapping(value = "/product/image/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<List<ProductImage>>> uploadImage(
            @RequestParam Integer productId,
            @RequestParam(value = "file", required = false) MultipartFile file,
            Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(productAdminService.uploadImage(productId, file), ApiResponse::okEntity);
    }

    /** Body {@code {productId, imageIds}}: ảnh giữ lại theo thứ tự mới, ảnh khác bị xoá. */
    @PostMapping("/product/image/update")
    public ResponseEntity<ApiResponse<List<ProductImage>>> updateImages(
            @RequestBody ProductImage request, Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(productAdminService.updateImages(request), ApiResponse::okEntity);
    }

    @PostMapping("/product/change-status")
    public ResponseEntity<ApiResponse<Product>> changeStatus(@RequestBody Product request, Principal principal) {
        checkPermission(principal, URI, "UPDATE");
        return Mapper.map(productAdminService.changeStatus(request), ApiResponse::okEntity);
    }
}
