package mk.ukim.finki.wp.kino.user;

import mk.ukim.finki.wp.kino.config.CacheConfig;
import mk.ukim.finki.wp.kino.user.entity.Role;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.data.jpa.test.autoconfigure.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Repository contract for users. The app context enables caching, and the
 * slice only loads JPA slices, so the Caffeine manager is imported explicitly.
 */
@DataJpaTest
@Import(CacheConfig.class)
class UserPersistenceTest {

    @Autowired
    private UserRepository userRepository;

    @Test
    void save_setsIdTimestampsAndDefaultRole() {
        User saved = userRepository.save(new User("riste@example.com", "$2a$10$hash", "Riste"));

        assertThat(saved.getId()).isNotNull();
        assertThat(saved.getRole()).isEqualTo(Role.USER);
        assertThat(saved.getCreatedAt()).isNotNull();
        assertThat(saved.getUpdatedAt()).isNotNull();
    }

    @Test
    void findByEmailIgnoreCase_matchesRegardlessOfCase() {
        userRepository.save(new User("Riste@Example.com", "$2a$10$hash", "Riste"));

        Optional<User> found = userRepository.findByEmailIgnoreCase("riste@example.com");

        assertThat(found).isPresent();
        assertThat(found.get().getDisplayName()).isEqualTo("Riste");
        assertThat(userRepository.existsByEmailIgnoreCase("RISTE@EXAMPLE.COM")).isTrue();
    }

    @Test
    void updatableFields_arePersisted() {
        User saved = userRepository.saveAndFlush(new User("edit@example.com", "$2a$10$hash", "Old"));
        Instant createdAt = saved.getCreatedAt();
        saved.setDisplayName("New");

        User reloaded = userRepository.saveAndFlush(saved);

        assertThat(reloaded.getDisplayName()).isEqualTo("New");
        assertThat(reloaded.getCreatedAt()).isEqualTo(createdAt);
    }

    @Test
    void duplicateEmail_isRejectedByUniqueConstraint() {
        userRepository.saveAndFlush(new User("dup@example.com", "$2a$10$hash", "First"));

        assertThatThrownBy(() ->
                userRepository.saveAndFlush(new User("dup@example.com", "$2a$10$hash", "Second")))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void unknownEmail_returnsEmpty() {
        assertThat(userRepository.findByEmailIgnoreCase("nobody@example.com")).isEmpty();
    }
}
