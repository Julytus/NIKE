package vn.aeoc.authenticate.controller.auth;

import org.springdoc.core.annotations.ParameterObject;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.aeoc.authenticate.controller.BaseController;
import vn.aeoc.authenticate.service.auth.UserAdminService;
import vn.aeoc.authenticate.service.auth.UserService;
import vn.aeoc.base.config.extention.paging.Page;
import vn.aeoc.base.config.extention.paging.Pageable;
import vn.aeoc.base.config.model.ApiResponse;
import vn.aeoc.entity.data.mysql.auth.RoleOption;
import vn.aeoc.entity.data.mysql.auth.User;
import vn.aeoc.entity.data.mysql.auth.UserAdminView;

import java.security.Principal;
import java.util.List;

import static vn.aeoc.authenticate.util.Mapper.map;

/**
 * Quản lý người dùng (plan quan-ly-nguoi-dung §5, resource USER). {@code /user/info}, {@code /user/update-password},
 * {@code /user/authenticate} có sẵn ở UserController / AuthController không kiểm resource này.
 */
@RestController
public class UserAdminController extends BaseController {
    private static final String URI = "/user/";

    private final UserAdminService userAdminService;

    public UserAdminController(UserAdminService userAdminService, UserService userService) {
        super(userService);
        this.userAdminService = userAdminService;
    }

    @GetMapping(URI + "list")
    public ResponseEntity<ApiResponse<Page<UserAdminView>>> list(
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Integer roleId,
            @RequestParam(required = false) String status,
            @ParameterObject Pageable pageable,
            Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return map(userAdminService.list(keyword, roleId, status, pageable), ApiResponse::okEntity);
    }

    @GetMapping(URI + "role-options")
    public ResponseEntity<ApiResponse<List<RoleOption>>> roleOptions(Principal principal) {
        checkPermission(principal, URI, "VIEW");
        return map(userAdminService.roleOptions(), ApiResponse::okEntity);
    }

    @PostMapping(URI + "create")
    public ResponseEntity<ApiResponse<UserAdminView>> create(@RequestBody User request, Principal principal) {
        User actor = checkPermission(principal, URI, "ADD");
        return map(userAdminService.create(actor, request), ApiResponse::okEntity);
    }

    @PostMapping(URI + "update/{id}")
    public ResponseEntity<ApiResponse<UserAdminView>> update(
            @PathVariable Integer id, @RequestBody User request, Principal principal) {
        User actor = checkPermission(principal, URI, "UPDATE");
        return map(userAdminService.update(actor, id, request), ApiResponse::okEntity);
    }

    @PostMapping(URI + "status/{id}")
    public ResponseEntity<ApiResponse<UserAdminView>> status(
            @PathVariable Integer id, @RequestBody User request, Principal principal) {
        User actor = checkPermission(principal, URI, "UPDATE");
        return map(userAdminService.setStatus(actor, id, request), ApiResponse::okEntity);
    }
}
