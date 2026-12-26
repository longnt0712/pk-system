package com.globits.richy.rest;

import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.Collections;
import java.util.Map;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.Assert.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

public class RestServerRestartControllerTest {
    @Rule public TemporaryFolder folder = new TemporaryFolder();

    private final byte[] key = new byte[32];

    private String mac(String message) throws Exception {
        Mac m = Mac.getInstance("HmacSHA256");
        m.init(new SecretKeySpec(key, "HmacSHA256"));
        return Base64.getEncoder().encodeToString(m.doFinal(message.getBytes(StandardCharsets.US_ASCII)));
    }

    private RestServerRestartController controller(String operator, Path web, Path sql) {
        Path root = folder.getRoot().toPath();
        return new RestServerRestartController(operator, web, sql,
                new SqlRestartBridge(root.resolve("sql.key"), sql.getParent(), Clock.systemUTC()), root.resolve("operator"));
    }

    @Test public void onlyTheConfiguredAdminCanQueueAConfirmedRestart() throws Exception {
        Path marker = folder.getRoot().toPath().resolve("request");
        Path sqlMarker = folder.getRoot().toPath().resolve("missing").resolve("request");
        RestServerRestartController controller = controller("operator", marker, sqlMarker);
        Authentication operator = user("operator", "ROLE_ADMIN");
        Map<String, Object> confirm = Collections.singletonMap("confirmed", true);

        assertTrue(controller.availability(operator).getBody().get("available"));
        assertFalse(controller.availability(operator).getBody().get("sqlAvailable"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE, controller.requestSqlRestart(operator, confirm).getStatusCode());
        assertFalse(controller.availability(user("another-admin", "ROLE_ADMIN")).getBody().get("available"));
        assertEquals(HttpStatus.FORBIDDEN, controller.requestRestart(user("another-admin", "ROLE_ADMIN"), confirm).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN, controller.requestRestart(user("operator", "ROLE_VIEWER"), confirm).getStatusCode());
        assertEquals(HttpStatus.FORBIDDEN, controller.requestRestart(null, confirm).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, controller.requestRestart(operator, Collections.emptyMap()).getStatusCode());
        assertFalse(Files.exists(marker));
        assertEquals(HttpStatus.ACCEPTED, controller.requestRestart(operator, confirm).getStatusCode());
        assertEquals(0L, Files.size(marker));
        assertEquals(HttpStatus.CONFLICT, controller.requestRestart(operator, confirm).getStatusCode());
    }

    @Test public void aMissingQueueLeavesTheCapabilityDisabled() {
        Path marker = folder.getRoot().toPath().resolve("missing").resolve("request");
        Authentication operator = user("operator", "ROLE_ADMIN");
        RestServerRestartController controller = controller("operator", marker, marker.resolveSibling("sql"));
        assertFalse(controller.availability(operator).getBody().get("available"));
        assertEquals(HttpStatus.SERVICE_UNAVAILABLE,
                controller.requestRestart(operator, Collections.singletonMap("confirmed", true)).getStatusCode());
        assertFalse(Files.exists(marker.getParent()));
    }

    @Test public void separateSqlActionRequiresConfiguredAdminAndExplicitConfirmation() throws Exception {
        Path web = folder.newFolder("web").toPath().resolve("request");
        Path sql = folder.newFolder("sql").toPath().resolve("request");
        SqlRestartBridge bridge = new SqlRestartBridge(Files.write(folder.newFile("sql.key").toPath(), key),
                sql.getParent(), Clock.systemUTC());
        Path operatorFile = folder.getRoot().toPath().resolve("operator");
        RestServerRestartController controller = new RestServerRestartController("", web, sql, bridge, operatorFile);
        Authentication operator = user("operator", "ROLE_ADMIN");
        Files.write(operatorFile, "operator\n".getBytes(StandardCharsets.UTF_8));
        assertFalse(controller.availability(operator).getBody().get("sqlAvailable"));
        String ready = System.currentTimeMillis() + ":1234567890abcdef1234567890abcdef:ready";
        bridge.poll(new MockHttpServletRequest(), ready, mac("poll:" + ready));
        assertTrue(controller.availability(operator).getBody().get("sqlAvailable"));
        assertFalse(controller.availability(user("other", "ROLE_ADMIN")).getBody().get("sqlAvailable"));
        Files.delete(operatorFile);
        assertFalse(controller.availability(operator).getBody().get("sqlAvailable"));
        Files.write(operatorFile, "operator".getBytes(StandardCharsets.UTF_8));
        MockMvc mvc = MockMvcBuilders.standaloneSetup(controller).build();
        String endpoint = "/api/system/server-restart/sql";
        String confirmed = "{\"confirmed\":true}";
        for (Authentication denied : new Authentication[]{user("other", "ROLE_ADMIN"), user("operator", "ROLE_VIEWER")}) {
            mvc.perform(post(endpoint).principal(denied).contentType(MediaType.APPLICATION_JSON).content(confirmed))
                    .andExpect(status().isForbidden());
        }
        for (String invalid : new String[]{"{}", "{\"confirmed\":false}", "{\"confirmed\":true,\"service\":\"other\"}"}) {
            mvc.perform(post(endpoint).principal(operator).contentType(MediaType.APPLICATION_JSON).content(invalid))
                    .andExpect(status().isBadRequest());
        }
        assertFalse(Files.exists(web));
        assertFalse(Files.exists(sql));
        mvc.perform(post(endpoint).principal(operator).contentType(MediaType.APPLICATION_JSON).content(confirmed))
                .andExpect(status().isAccepted());
        assertEquals(0L, Files.size(sql));
        assertFalse(Files.exists(web));
        mvc.perform(post(endpoint).principal(operator).contentType(MediaType.APPLICATION_JSON).content(confirmed))
                .andExpect(status().isConflict());
    }

    @Test public void localSignedWorkerOnlyClaimsOneFreshOfferAndAcknowledgesThatJob() throws Exception {
        Path queue = folder.newFolder("queue").toPath();
        SqlRestartBridge bridge = new SqlRestartBridge(Files.write(folder.newFile("key").toPath(), key), queue, Clock.systemUTC());
        String job = "0123456789abcdef0123456789abcdef";
        Path offer = Files.write(queue.resolve("offer"), job.getBytes(StandardCharsets.US_ASCII));
        long time = System.currentTimeMillis();
        String check = time + ":" + job + ":check";
        String ready = (time + 1) + ":" + job + ":ready";
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("192.0.2.10");
        assertEquals(404, bridge.poll(request, ready, mac("poll:" + ready)).getStatusCodeValue());
        request.setRemoteAddr("127.0.0.1");
        request.addHeader("X-Forwarded-For", "192.0.2.1");
        assertEquals(404, bridge.poll(request, ready, mac("poll:" + ready)).getStatusCodeValue());
        request = new MockHttpServletRequest();
        assertEquals(403, bridge.poll(request, ready, "bad").getStatusCodeValue());
        assertTrue(bridge.poll(request, check, mac("poll:" + check)).getBody().startsWith("idle:"));
        assertTrue(Files.exists(offer));
        assertFalse(bridge.online());
        String reply = "restart-" + job;
        assertEquals(reply + ":" + mac("reply:" + ready + ":" + reply), bridge.poll(request, ready, mac("poll:" + ready)).getBody());
        assertTrue(bridge.online());
        assertFalse(Files.exists(offer));
        assertEquals(403, bridge.poll(request, ready, mac("poll:" + ready)).getStatusCodeValue());
        String done = (time + 2) + ":" + job + ":done-" + job;
        bridge.poll(request, done, mac("poll:" + done));
        assertTrue(Files.exists(queue.resolve("done-" + job)));
        Files.write(offer, job.getBytes(StandardCharsets.US_ASCII));
        Files.setLastModifiedTime(offer, java.nio.file.attribute.FileTime.fromMillis(time - 40000));
        String later = (time + 3) + ":" + job + ":ready";
        assertTrue(bridge.poll(request, later, mac("poll:" + later)).getBody().startsWith("idle:"));
        assertTrue(Files.exists(offer));
    }

    private Authentication user(String name, String role) {
        return new UsernamePasswordAuthenticationToken(name, "", AuthorityUtils.createAuthorityList(role));
    }
}
