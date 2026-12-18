package mk.ukim.finki.wp.kino.config;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.cache.CacheManager;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Duration;

@Configuration
public class CacheConfig {
    @Bean
    public CacheManager cacheManager(){
        CaffeineCacheManager caffeineCacheManager = new CaffeineCacheManager(
                "trendingMovies", "popularMovies", "topRatedMovies", "upcomingMovies",
                "trendingTv", "popularTv", "topRatedTv", "airingTvShows",
                "searchMovies", "searchTv",
                "tvSeasons", "tvSeasonDetails", "tvSeasonEpisodes",
                "mediaSnapshots", "homeLanding"
        );

        caffeineCacheManager.setCaffeine(
                Caffeine.newBuilder()
                        .recordStats()
                        .expireAfterWrite(Duration.ofMinutes(10))
                        .maximumSize(1000)
        );
        return caffeineCacheManager;
    }
}
