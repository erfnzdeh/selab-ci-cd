package ir.ac.sharif.selab.web;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.InetAddress;
import java.net.UnknownHostException;

// Says which backend instance answered, so load balancing can be counted.
// In a container the hostname is the container id, so each replica differs.
@RestController
@RequestMapping("/api")
public class WhoamiController {

    // Upper bound for the artificial delay, so one request can't hold a
    // worker thread for long.
    static final long MAX_DELAY_MS = 10_000;

    private final String instance = resolveInstance();

    @GetMapping("/whoami")
    public Whoami whoami(@RequestParam(name = "delayMs", defaultValue = "0") long delayMs)
            throws InterruptedException {
        if (delayMs < 0 || delayMs > MAX_DELAY_MS) {
            throw new BadRequestException("delayMs must be between 0 and " + MAX_DELAY_MS);
        }
        if (delayMs > 0) {
            Thread.sleep(delayMs);
        }
        return new Whoami(instance, delayMs);
    }

    private static String resolveInstance() {
        String host = System.getenv("HOSTNAME");
        if (host != null && !host.isBlank()) {
            return host;
        }
        try {
            return InetAddress.getLocalHost().getHostName();
        } catch (UnknownHostException e) {
            return "unknown";
        }
    }

    public record Whoami(String instance, long delayMs) {
    }
}
