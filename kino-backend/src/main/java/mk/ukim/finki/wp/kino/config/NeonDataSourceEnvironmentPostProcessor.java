package mk.ukim.finki.wp.kino.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.PropertySource;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Bridges Neon's connection strings (written by {@code neon init} / {@code neon env pull})
 * into the Spring JDBC datasource properties whenever the {@code neon} profile is active.
 *
 * <p>Neon ships libpq URLs such as {@code postgresql://user:pass@host/db?sslmode=require};
 * the PostgreSQL JDBC driver only accepts {@code jdbc:postgresql://}. This converts them and
 * splits the connection per Neon's guidance:</p>
 * <ul>
 *   <li>{@code DATABASE_URL} (pooled / PgBouncer) → application traffic</li>
 *   <li>{@code DATABASE_URL_UNPOOLED} (direct) → Flyway migrations</li>
 * </ul>
 *
 * <p>Values are added at the front of the environment so they beat stale local defaults from a
 * {@code .env} file (for example {@code KINO_DB_URL=...localhost...}), which would otherwise
 * point the application at a different database than Flyway migrates.</p>
 */
public class NeonDataSourceEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    static final String NEON_PROFILE = "neon";
    static final String POOLED = "DATABASE_URL";
    static final String DIRECT = "DATABASE_URL_UNPOOLED";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        if (!environment.matchesProfiles(NEON_PROFILE)) {
            return;
        }
        String pooled = environment.getProperty(POOLED);
        JdbcConnection app = parse(pooled);
        if (app == null) {
            return; // Profile selected but no Neon env pulled; fall back to the standard config.
        }

        JdbcConnection direct = parse(environment.getProperty(DIRECT));
        JdbcConnection migrations = direct != null ? direct : app;

        Map<String, Object> derived = new HashMap<>();
        derived.put("spring.datasource.url", app.url());
        derived.put("spring.datasource.username", app.username());
        derived.put("spring.datasource.password", app.password());
        derived.put("spring.flyway.url", migrations.url());
        derived.put("spring.flyway.user", migrations.username());
        derived.put("spring.flyway.password", migrations.password());

        environment.getPropertySources().addFirst(new MapPropertySource("neonDatasource", derived));
    }

    @Override
    public int getOrder() {
        // Run after profile activation and config-file loading so the profile check is meaningful.
        return Ordered.LOWEST_PRECEDENCE;
    }

    record JdbcConnection(String url, String username, String password) {
    }

    /**
     * Converts {@code postgresql://user:pass@host:port/db?opts} to
     * {@code jdbc:postgresql://host:port/db?opts}. The JDBC driver has no URL-level
     * credentials, so user and password are returned separately.
     */
    static JdbcConnection parse(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String value = raw.trim();
        if (value.startsWith("jdbc:postgresql://")) {
            String[] credentials = decodeUserInfo(URI.create(value));
            return new JdbcConnection(value, credentials[0], credentials[1]);
        }
        if (!value.startsWith("postgresql://") && !value.startsWith("postgres://")) {
            return null;
        }

        URI uri = URI.create(value.replaceFirst("^postgres://", "postgresql://"));
        String host = uri.getHost();
        if (host == null) {
            return null;
        }

        StringBuilder url = new StringBuilder("jdbc:postgresql://").append(host);
        if (uri.getPort() != -1) {
            url.append(':').append(uri.getPort());
        }
        url.append(uri.getPath() == null ? "" : uri.getPath());
        String query = uri.getRawQuery();
        if (query != null && !query.isBlank()) {
            url.append('?').append(query);
        }

        String[] credentials = decodeUserInfo(uri);
        return new JdbcConnection(url.toString(), credentials[0], credentials[1]);
    }

    private static String[] decodeUserInfo(URI uri) {
        String userInfo = uri.getRawUserInfo();
        if (userInfo == null) {
            // jdbc: URLs carry no user info; let Spring fall back to other properties.
            return new String[]{null, null};
        }
        int split = userInfo.indexOf(':');
        String user = split < 0 ? userInfo : userInfo.substring(0, split);
        String password = split < 0 ? null : userInfo.substring(split + 1);
        return new String[]{decode(user), password == null ? null : decode(password)};
    }

    private static String decode(String value) {
        return URLDecoder.decode(value, StandardCharsets.UTF_8);
    }
}
