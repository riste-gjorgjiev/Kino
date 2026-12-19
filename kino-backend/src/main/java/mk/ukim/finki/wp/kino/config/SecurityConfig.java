package mk.ukim.finki.wp.kino.config;

import mk.ukim.finki.wp.kino.auth.security.JsonSecurityErrorHandler;
import mk.ukim.finki.wp.kino.auth.security.JwtAuthenticationFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfigurationSource;

/**
 * Stateless bearer-token security.
 *
 * <p>Access rules:</p>
 * <ul>
 *   <li>{@code /api/auth/register}, {@code /api/auth/login}, {@code /api/auth/refresh} and the
 *       actuator health endpoints are public;</li>
 *   <li>anonymous GET requests may read movies, TV (including seasons and episodes), search,
 *       people, the exact landing endpoint {@code /api/home/landing}, and the exact
 *       title-review collection {@code /api/reviews}, and exact ratings summaries;</li>
 *   <li>every other {@code /api/**} endpoint requires a valid access token, including private
 *       review routes and all writes;</li>
 *   <li>anything else is denied.</li>
 * </ul>
 *
 * <p>401/403 are rendered as {@code ApiErrorDto} JSON by {@link JsonSecurityErrorHandler}.
 * A plain {@code @Configuration} so {@code @WebMvcTest} slices include it (they opt out via
 * {@code TestSecurityConfig}).</p>
 */
@Configuration
@Import(CorsConfig.class)
public class SecurityConfig {

    private static final String[] PUBLIC_AUTH_ENDPOINTS = {
            "/api/auth/register", "/api/auth/login", "/api/auth/refresh"
    };
    private static final String[] PUBLIC_OTHER_ENDPOINTS = {
            "/actuator/health", "/actuator/health/**"
    };
    private static final String[] PUBLIC_GET_ENDPOINTS = {
            "/api/movies/**", "/api/tv/**", "/api/search/**", "/api/person/**",
            "/api/home/landing"
    };

    @Bean
    PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http,
                                            CorsConfigurationSource corsConfigurationSource,
                                            JwtAuthenticationFilter jwtAuthenticationFilter,
                                            JsonSecurityErrorHandler securityErrorHandler) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource))
                .csrf(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .httpBasic(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(securityErrorHandler)
                        .accessDeniedHandler(securityErrorHandler))
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(securityErrorHandler)
                        .accessDeniedHandler(securityErrorHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(PUBLIC_AUTH_ENDPOINTS).permitAll()
                        .requestMatchers(PUBLIC_OTHER_ENDPOINTS).permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/reviews/recent").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/reviews").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/ratings/*/*/summary").permitAll()
                        .requestMatchers(HttpMethod.GET, PUBLIC_GET_ENDPOINTS).permitAll()
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().denyAll())
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }
}
