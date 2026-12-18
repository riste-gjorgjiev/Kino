package mk.ukim.finki.wp.kino.config;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

import static org.assertj.core.api.Assertions.assertThat;

class CorsConfigTest {

    @Test
    void localAndProductionFrontendOriginsAreSupported() {
        CorsConfig config = new CorsConfig();
        ReflectionTestUtils.setField(config, "allowedOrigins",
                "http://localhost:4200,https://kino.riste-gjorgjiev.dev");
        CorsConfigurationSource source = config.corsConfigurationSource();

        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRequestURI("/api/movies/popular");
        CorsConfiguration cors = source.getCorsConfiguration(request);

        assertThat(cors).isNotNull();
        assertThat(cors.checkOrigin("http://localhost:4200")).isEqualTo("http://localhost:4200");
        assertThat(cors.checkOrigin("https://kino.riste-gjorgjiev.dev"))
                .isEqualTo("https://kino.riste-gjorgjiev.dev");
        assertThat(cors.checkOrigin("https://example.com")).isNull();
    }
}
