package mk.ukim.finki.wp.kino.config;

import com.github.benmanes.caffeine.cache.Ticker;
import org.junit.jupiter.api.Test;
import org.springframework.cache.Cache;
import org.springframework.cache.caffeine.CaffeineCacheManager;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicLong;

import static org.junit.jupiter.api.Assertions.*;

class CacheConfigTest {

    @Test
    void genreCachesExpireAfter24HoursUsingFakeTicker() {
        AtomicLong nanos = new AtomicLong();
        Ticker ticker = nanos::get;
        CaffeineCacheManager manager = new CacheConfig().cacheManager(ticker);
        Cache genres = manager.getCache("movieGenres");
        assertNotNull(genres);
        genres.put("all", "genres");

        nanos.addAndGet(Duration.ofHours(23).toNanos());
        assertEquals("genres", genres.get("all", String.class));
        nanos.addAndGet(Duration.ofHours(1).toNanos());
        assertNull(genres.get("all"));

        Cache tvGenres = manager.getCache("tvGenres");
        assertNotNull(tvGenres);
        tvGenres.put("all", "tv");
        nanos.addAndGet(Duration.ofHours(24).toNanos());
        assertNull(tvGenres.get("all"));
    }

    @Test
    void browseUsesTheExistingTenMinutePolicy() {
        AtomicLong nanos = new AtomicLong();
        CaffeineCacheManager manager = new CacheConfig().cacheManager(nanos::get);
        Cache browse = manager.getCache("movieBrowse");
        assertNotNull(browse);
        browse.put("query", "page");
        nanos.addAndGet(Duration.ofMinutes(9).toNanos());
        assertEquals("page", browse.get("query", String.class));
        nanos.addAndGet(Duration.ofMinutes(1).toNanos());
        assertNull(browse.get("query"));
    }
}
