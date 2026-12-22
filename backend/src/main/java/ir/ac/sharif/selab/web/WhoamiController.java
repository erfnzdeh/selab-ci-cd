package ir.ac.sharif.selab.web;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.net.InetAddress;
import java.util.List;
import java.net.UnknownHostException;

// Says which backend instance answered, so load balancing can be counted,
// and which version it runs, so a deployment or a rollback can be checked.
// In a container the hostname is the container id, so each replica differs.
@RestController
@RequestMapping("/api")
public class WhoamiController {

    // Upper bound for the artificial delay, so one request can't hold a
    // worker thread for long.
    static final long MAX_DELAY_MS = 10_000;

    private final String instance = resolveInstance();
    private final String version;

    // APP_VERSION is set in the image to the commit it was built from.
    public WhoamiController(@Value("${app.version:dev}") String version) {
        this.version = version;
    }

    @GetMapping("/whoami")
    public Whoami whoami(@RequestParam(name = "delayMs", defaultValue = "0") long delayMs)
            throws InterruptedException {
        if (delayMs < 0 || delayMs > MAX_DELAY_MS) {
            throw new BadRequestException("delayMs must be between 0 and " + MAX_DELAY_MS);
        }
        if (delayMs > 0) {
            Thread.sleep(delayMs);
        }
        return new Whoami(instance, version, delayMs);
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

    public record Whoami(String instance, String version, long delayMs) {
    }
}
