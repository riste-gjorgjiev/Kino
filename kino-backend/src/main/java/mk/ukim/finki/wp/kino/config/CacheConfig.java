package mk.ukim.finki.wp.kino.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import com.github.benmanes.caffeine.cache.Ticker;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;

@Configuration
public class CacheConfig {
    @Bean
    public CaffeineCacheManager cacheManager() {
        return cacheManager(Ticker.systemTicker());
    }

    /**
     * Package-independent factory overload also makes the expiry policies
     * testable with a fake Caffeine ticker (no sleeping in tests).
     */
    public CaffeineCacheManager cacheManager(Ticker ticker) {
        CaffeineCacheManager manager = new CaffeineCacheManager(
                "trendingMovies", "popularMovies", "topRatedMovies", "upcomingMovies",
                "trendingTv", "popularTv", "topRatedTv", "airingTvShows",
                "movieBrowse", "tvBrowse",
                "searchMovies", "searchTv",
                "tvSeasons", "tvSeasonDetails", "tvSeasonEpisodes",
                "mediaSnapshots", "homeLanding"
        );

        manager.setCaffeine(Caffeine.newBuilder()
                .recordStats()
                .ticker(ticker)
                .expireAfterWrite(Duration.ofMinutes(10))
                .maximumSize(1000));

        manager.registerCustomCache("movieGenres",
                Caffeine.newBuilder()
                        .recordStats()
                        .ticker(ticker)
                        .expireAfterWrite(Duration.ofHours(24))
                        .maximumSize(100)
                        .build());
        manager.registerCustomCache("tvGenres",
                Caffeine.newBuilder()
                        .recordStats()
                        .ticker(ticker)
                        .expireAfterWrite(Duration.ofHours(24))
                        .maximumSize(100)
                        .build());
        return manager;
    }
}
