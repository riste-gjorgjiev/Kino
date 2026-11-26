package mk.ukim.finki.wp.kino.auth.service;

import mk.ukim.finki.wp.kino.auth.dto.AuthResponse;
import mk.ukim.finki.wp.kino.auth.dto.LoginRequest;
import mk.ukim.finki.wp.kino.auth.dto.RefreshRequest;
import mk.ukim.finki.wp.kino.auth.dto.RegisterRequest;
import mk.ukim.finki.wp.kino.auth.dto.UserDto;
import mk.ukim.finki.wp.kino.config.JwtProperties;
import mk.ukim.finki.wp.kino.exception.ConflictException;
import mk.ukim.finki.wp.kino.exception.NotFoundException;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;

@Service
public class AuthService {

    /**
     * A constant bcrypt hash checked when the email is unknown, so login timing
     * does not reveal whether an account exists.
     */
    private static final String DUMMY_HASH = "$2a$10$7EqJtq98hPqEX7fNZaFWoOhi5B0nD0d0rQ0Z2M0h5mbm5R4Zz9w2W";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final JwtProperties properties;
    private final Clock clock;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       RefreshTokenService refreshTokenService,
                       JwtProperties properties,
                       Clock clock) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
        this.properties = properties;
        this.clock = clock;
    }

    public AuthResponse register(RegisterRequest request) {
        String email = normaliseEmail(request.email());
        if (userRepository.existsByEmailIgnoreCase(email)) {
            throw new ConflictException("An account with this email already exists");
        }

        User user = new User(
                email,
                passwordEncoder.encode(request.password()),
                request.displayName().trim()
        );
        userRepository.saveAndFlush(user);

        Instant now = clock.instant();
        return buildResponse(user, now, refreshTokenService.startSession(user, now).refreshToken());
    }

    public AuthResponse login(LoginRequest request) {
        String email = normaliseEmail(request.email());
        User user = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (user == null) {
            // Equalise timing with the real-password path before failing.
            passwordEncoder.matches(request.password(), DUMMY_HASH);
            throw new BadCredentialsException("Invalid email or password");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadCredentialsException("Invalid email or password");
        }
        Instant now = clock.instant();
        return buildResponse(user, now, refreshTokenService.startSession(user, now).refreshToken());
    }

    public AuthResponse refresh(RefreshRequest request) {
        Instant now = clock.instant();
        RefreshTokenService.Result result = refreshTokenService.rotate(request.refreshToken(), now).orThrow();
        return buildResponse(result.user(), now, result.refreshToken());
    }

    public void logout(String refreshToken) {
        refreshTokenService.revokeFamilyFor(refreshToken, clock.instant());
    }

    @Transactional(readOnly = true)
    public UserDto currentUser(Long userId) {
        return userRepository.findById(userId)
                .map(UserDto::from)
                .orElseThrow(() -> new NotFoundException("User not found"));
    }

    private AuthResponse buildResponse(User user, Instant now, RefreshTokenService.Issued refresh) {
        JwtService.IssuedToken access = jwtService.issue(user, now);
        return new AuthResponse(
                access.token(),
                refresh.token(),
                properties.accessTokenTtl().toSeconds(),
                properties.refreshTokenTtl().toSeconds(),
                toDto(user)
        );
    }

    /**
     * Reads every persisted field up front so the DTO can be built after the
     * transaction that loaded the user has closed.
     */
    private static UserDto toDto(User user) {
        return new UserDto(user.getId(), user.getEmail(), user.getDisplayName(), user.getRole().name(), user.getCreatedAt());
    }

    private static String normaliseEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
