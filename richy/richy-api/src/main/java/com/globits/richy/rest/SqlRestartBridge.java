package com.globits.richy.rest;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Clock;
import java.util.Base64;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import javax.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;

/** Windows polls over its existing SSH loopback forward. This endpoint cannot enqueue a restart. */
@RestController
public class SqlRestartBridge {
    private final Path keyFile;
    private final Path queue;
    private final Clock clock;
    private long lastPoll;
    private long lastTimestamp;
    private String activeJob;

    public SqlRestartBridge() {
        this(Paths.get("/etc/pk-system/restart/sql.key"), Paths.get("/run/pk-system-sql-restart"), Clock.systemUTC());
    }

    SqlRestartBridge(Path keyFile, Path queue, Clock clock) {
        this.keyFile = keyFile;
        this.queue = queue;
        this.clock = clock;
    }

    synchronized boolean online() {
        long age = clock.millis() - lastPoll;
        return lastPoll > 0 && age >= 0 && age < 35000 && Files.isRegularFile(keyFile, LinkOption.NOFOLLOW_LINKS);
    }

    @RequestMapping(value = "/public/system/sql-restart/poll", method = RequestMethod.POST)
    public synchronized ResponseEntity<String> poll(HttpServletRequest request,
            @RequestHeader("X-PK-Poll") String message, @RequestHeader("X-PK-Mac") String signature)
            throws IOException, GeneralSecurityException {
        String remote = request.getRemoteAddr();
        if (!("127.0.0.1".equals(remote) || "::1".equals(remote) || "0:0:0:0:0:0:0:1".equals(remote))
                || request.getHeader("X-Forwarded-For") != null || request.getHeader("Forwarded") != null
                || request.getHeader("X-Real-IP") != null || !Files.isRegularFile(keyFile, LinkOption.NOFOLLOW_LINKS)
                || !message.matches("[0-9]{13}:[a-f0-9]{32}:(check|ready|done-[a-f0-9]{32})")) {
            return ResponseEntity.notFound().build();
        }
        long now = clock.millis();
        long timestamp = Long.parseLong(message.substring(0, 13));
        byte[] key = Files.readAllBytes(keyFile);
        if (key.length != 32 || Math.abs(now - timestamp) > 90000 || timestamp <= lastTimestamp
                || !MessageDigest.isEqual(mac(key, "poll:" + message).getBytes(StandardCharsets.US_ASCII),
                                          signature.getBytes(StandardCharsets.US_ASCII))) {
            return ResponseEntity.status(403).build();
        }
        lastTimestamp = timestamp;
        String state = message.substring(message.lastIndexOf(':') + 1);
        String result = "idle";
        if (!"check".equals(state)) {
            lastPoll = now;
            if (state.startsWith("done-") && activeJob != null && state.substring(5).equals(activeJob)) {
                Files.createFile(queue.resolve("done-" + activeJob));
                activeJob = null;
            }
            Path offer = queue.resolve("offer");
            if ("ready".equals(state) && Files.isRegularFile(offer, LinkOption.NOFOLLOW_LINKS)) {
                long age = now - Files.getLastModifiedTime(offer, LinkOption.NOFOLLOW_LINKS).toMillis();
                String job = new String(Files.readAllBytes(offer), StandardCharsets.US_ASCII);
                if (age >= 0 && age <= 30000 && job.matches("[a-f0-9]{32}") && Files.deleteIfExists(offer)) {
                    activeJob = job;
                    result = "restart-" + job;
                }
            }
        }
        String reply = result + ":" + mac(key, "reply:" + message + ":" + result);
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(reply);
    }

    private static String mac(byte[] key, String text) throws GeneralSecurityException {
        Mac hmac = Mac.getInstance("HmacSHA256");
        hmac.init(new SecretKeySpec(key, "HmacSHA256"));
        return Base64.getEncoder().encodeToString(hmac.doFinal(text.getBytes(StandardCharsets.US_ASCII)));
    }
}
