package com.globits.richy.rest;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.annotation.Secured;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/system/server-restart")
@Secured("ROLE_ADMIN")
public class RestServerRestartController {
    private static final Logger LOG = LoggerFactory.getLogger(RestServerRestartController.class);
    private final String operator;
    private final Path requestFile;
    private final Path sqlRequestFile;
    private final SqlRestartBridge bridge;
    private final Path operatorFile;

    @Autowired
    public RestServerRestartController(@Value("${pk.system.restart.operator:}") String operator, SqlRestartBridge bridge) {
        this(operator, Paths.get("/run/pk-system-web-restart/request"), Paths.get("/run/pk-system-sql-restart/request"),
                bridge, Paths.get("/etc/pk-system/restart/operator"));
    }

    RestServerRestartController(String operator, Path requestFile, Path sqlRequestFile, SqlRestartBridge bridge, Path operatorFile) {
        this.operator = operator.trim();
        this.requestFile = requestFile;
        this.sqlRequestFile = sqlRequestFile;
        this.bridge = bridge;
        this.operatorFile = operatorFile;
    }

    @RequestMapping(method = RequestMethod.GET)
    public ResponseEntity<Map<String, Boolean>> availability(Authentication user) {
        boolean allowed = authorizedOperator(user);
        Map<String, Boolean> actions = new LinkedHashMap<>();
        actions.put("available", allowed && queueAvailable(requestFile));
        actions.put("sqlAvailable", allowed && queueAvailable(sqlRequestFile));
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(actions);
    }

    @RequestMapping(method = RequestMethod.POST, consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, String>> requestRestart(Authentication user, @RequestBody Map<String, Object> request) {
        return enqueue(user, request, requestFile, "dịch vụ ứng dụng");
    }

    @RequestMapping(value = "/sql", method = RequestMethod.POST, consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Map<String, String>> requestSqlRestart(Authentication user, @RequestBody Map<String, Object> request) {
        return enqueue(user, request, sqlRequestFile, "SQL Server");
    }

    private ResponseEntity<Map<String, String>> enqueue(Authentication user, Map<String, Object> request, Path marker, String service) {
        if (!authorizedOperator(user)) {
            return message(HttpStatus.FORBIDDEN, "Tài khoản này không có quyền khởi động lại " + service + ".");
        }
        if (!Collections.singletonMap("confirmed", true).equals(request)) {
            return message(HttpStatus.BAD_REQUEST, "Cần xác nhận trước khi khởi động lại " + service + ".");
        }
        if (!queueAvailable(marker)) {
            return message(HttpStatus.SERVICE_UNAVAILABLE, "Chưa bật tính năng khởi động lại " + service + ".");
        }
        try {
            Files.createFile(marker);
            LOG.info("Restart of {} requested by {}", service, user.getName());
            return message(HttpStatus.ACCEPTED, "Đã gửi yêu cầu khởi động lại " + service + ".");
        } catch (FileAlreadyExistsException alreadyQueued) {
            return message(HttpStatus.CONFLICT, "Đã có yêu cầu khởi động lại đang chờ.");
        } catch (IOException failure) {
            LOG.warn("Could not enqueue restart of " + service, failure);
            return message(HttpStatus.SERVICE_UNAVAILABLE, "Chưa gửi được yêu cầu khởi động lại.");
        }
    }

    private boolean authorizedOperator(Authentication user) {
        if (user == null || !user.isAuthenticated()
                || user.getAuthorities().stream().noneMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()))) {
            return false;
        }
        String configured = operator;
        if (Files.isRegularFile(operatorFile, LinkOption.NOFOLLOW_LINKS)) {
            try {
                configured = new String(Files.readAllBytes(operatorFile), StandardCharsets.UTF_8).trim();
            } catch (IOException unreadable) {
                return false;
            }
        }
        return !configured.isEmpty() && configured.equals(user.getName());
    }

    private boolean queueAvailable(Path marker) {
        Path directory = marker.getParent();
        return Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS) && Files.isWritable(directory)
                && (!marker.equals(sqlRequestFile) || bridge.online());
    }

    private ResponseEntity<Map<String, String>> message(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Collections.singletonMap("message", message));
    }
}
