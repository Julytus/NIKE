package vn.aeoc.business.favorite.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.aeoc.authenticate.controller.BaseController;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.authenticate.util.Mapper;
import vn.aeoc.authenticate.util.SecurityUtils;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.business.favorite.service.FavoriteService;
import vn.aeoc.entity.data.mysql.favorite.Favorite;
import vn.aeoc.entity.data.mysql.product.Product;

import java.security.Principal;
import java.util.List;

/**
 * Yêu thích của khách đã đăng nhập (plan yeu-thich §2, §5): chỉ cần token hợp lệ (JwtAuthenticationFilter chặn khi
 * thiếu), không checkPermission, không resource; {@code user_id} lấy từ token, không bao giờ từ body.
 */
@RestController
public class FavoriteController extends BaseController {
    private static final String URI = "/favorite/";

    private final FavoriteService favoriteService;

    public FavoriteController(FavoriteService favoriteService, UserService userService) {
        super(userService);
        this.favoriteService = favoriteService;
    }

    /** Giày yêu thích của mình, chỉ giày đang bán (plan §5.1). */
    @GetMapping(URI + "my-list")
    public ResponseEntity<ApiResponse<List<Product>>> myList(Principal principal) {
        return Mapper.map(favoriteService.myList(SecurityUtils.userId(principal)), ApiResponse::okEntity);
    }

    /** Thích một giày; body chỉ dùng {@code productId} (plan §5.2). */
    @PostMapping(URI + "add")
    public ResponseEntity<ApiResponse<Favorite>> add(@RequestBody Favorite request, Principal principal) {
        return Mapper.map(favoriteService.add(SecurityUtils.userId(principal), request.getProductId()),
                ApiResponse::okEntity);
    }

    /** Bỏ thích; body chỉ dùng {@code productId} (plan §5.3). */
    @PostMapping(URI + "remove")
    public ResponseEntity<ApiResponse<Boolean>> remove(@RequestBody Favorite request, Principal principal) {
        return Mapper.map(favoriteService.remove(SecurityUtils.userId(principal), request.getProductId()),
                ApiResponse::okEntity);
    }
}
