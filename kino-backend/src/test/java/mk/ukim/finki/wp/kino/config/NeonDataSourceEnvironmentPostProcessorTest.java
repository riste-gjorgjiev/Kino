package mk.ukim.finki.wp.kino.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.env.MockEnvironment;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class NeonDataSourceEnvironmentPostProcessorTest {

    private static final String POOLED =
            "postgresql://neondb_owner:s%40cret@ep-blue-field-bgzhvh3s-pooler.c-9.eu-central-1.aws.neon.tech/neondb"
                    + "?channel_binding=require&sslmode=require";
    private static final String DIRECT =
            "postgresql://neondb_owner:s%40cret@ep-blue-field-bgzhvh3s.c-9.eu-central-1.aws.neon.tech/neondb"
                    + "?channel_binding=require&sslmode=require";

    private final NeonDataSourceEnvironmentPostProcessor processor = new NeonDataSourceEnvironmentPostProcessor();

    @Test
    void rewritesPooledUrlForTheAppAndDirectUrlForFlyway() {
        MockEnvironment env = neonEnvironment(POOLED, DIRECT);
        env.setActiveProfiles("neon");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://ep-blue-field-bgzhvh3s-pooler.c-9.eu-central-1.aws.neon.tech/neondb"
                        + "?channel_binding=require&sslmode=require");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("neondb_owner");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("s@cret");

        // Migrations must not run through PgBouncer.
        assertThat(env.getProperty("spring.flyway.url"))
                .isEqualTo("jdbc:postgresql://ep-blue-field-bgzhvh3s.c-9.eu-central-1.aws.neon.tech/neondb"
                        + "?channel_binding=require&sslmode=require");
        assertThat(env.getProperty("spring.flyway.password")).isEqualTo("s@cret");
    }

    @Test
    void fallsBackToPooledUrlForFlywayWhenDirectIsMissing() {
        MockEnvironment env = neonEnvironment(POOLED, null);
        env.setActiveProfiles("neon");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("spring.flyway.url")).isEqualTo(env.getProperty("spring.datasource.url"));
    }

    @Test
    void doesNothingWithoutTheNeonProfile() {
        MockEnvironment env = neonEnvironment(POOLED, DIRECT);
        env.setActiveProfiles("default");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("spring.datasource.url")).isNull();
        assertThat(env.getProperty("spring.flyway.url")).isNull();
    }

    @Test
    void doesNothingWhenNeonVariablesAreMissing() {
        MockEnvironment env = new MockEnvironment();
        env.setActiveProfiles("neon");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("spring.datasource.url")).isNull();
    }

    @Test
    void neonWinsOverStaleLocalDatabaseUrl() {
        MockEnvironment env = neonEnvironment(POOLED, DIRECT);
        env.setActiveProfiles("neon");
        env.setProperty("KINO_DB_URL", "jdbc:postgresql://127.0.0.1:5432/kino");
        env.setProperty("spring.datasource.url", "${KINO_DB_URL:jdbc:postgresql://localhost:5432/kino}");

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("spring.datasource.url"))
                .startsWith("jdbc:postgresql://ep-blue-field-bgzhvh3s-pooler.");
    }

    @Test
    void parsesAlreadyJdbcUrl() {
        NeonDataSourceEnvironmentPostProcessor.JdbcConnection connection =
                NeonDataSourceEnvironmentPostProcessor.parse("jdbc:postgresql://host:5432/kino?sslmode=require");

        assertThat(connection).isNotNull();
        assertThat(connection.url()).isEqualTo("jdbc:postgresql://host:5432/kino?sslmode=require");
    }

    @Test
    void ignoresUnrelatedValues() {
        assertThat(NeonDataSourceEnvironmentPostProcessor.parse("")).isNull();
        assertThat(NeonDataSourceEnvironmentPostProcessor.parse("not-a-url")).isNull();
    }

    private static MockEnvironment neonEnvironment(String pooled, String direct) {
        MockEnvironment env = new MockEnvironment();
        Map<String, Object> values = new java.util.HashMap<>();
        values.put(NeonDataSourceEnvironmentPostProcessor.POOLED, pooled);
        if (direct != null) {
            values.put(NeonDataSourceEnvironmentPostProcessor.DIRECT, direct);
        }
        env.getPropertySources().addFirst(new MapPropertySource("test", values));
        return env;
    }
}
