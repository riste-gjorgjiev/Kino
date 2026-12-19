package mk.ukim.finki.wp.kino.reviews;

import mk.ukim.finki.wp.kino.dto.api.MediaItemType;
import mk.ukim.finki.wp.kino.dto.api.MediaSnapshotDto;
import mk.ukim.finki.wp.kino.user.entity.Review;
import mk.ukim.finki.wp.kino.user.entity.User;
import mk.ukim.finki.wp.kino.user.repository.RefreshTokenRepository;
import mk.ukim.finki.wp.kino.user.repository.ReviewRepository;
import mk.ukim.finki.wp.kino.user.repository.UserRepository;
import mk.ukim.finki.wp.kino.watchlist.MediaSnapshotService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.ObjectMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Real security filter chain, MVC, repositories and H2 for the recent feed. */
@SpringBootTest
class RecentReviewFlowIntegrationTest {
    @Autowired private WebApplicationContext context;
    @Autowired private ReviewRepository reviewRepository;
    @Autowired private RefreshTokenRepository refreshTokenRepository;
    @Autowired private UserRepository userRepository;
    @Autowired private ObjectMapper objectMapper;
    @MockitoBean private MediaSnapshotService snapshotService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        mockMvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        clean();
    }

    @AfterEach
    void tearDown() {
        clean();
    }

    private void clean() {
        reviewRepository.deleteAll();
        refreshTokenRepository.deleteAll();
        userRepository.deleteAll();
    }

    @Test
    void recentIsExactlyPublicWhileMineCountAndWritesStayPrivate() throws Exception {
        mockMvc.perform(get("/api/reviews/recent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").isArray())
                .andExpect(jsonPath("$.length()").value(0));
        mockMvc.perform(get("/api/reviews/recent/extra"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/reviews/mine"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/reviews/count"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/reviews")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(put("/api/reviews/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(delete("/api/reviews/1"))
                .andExpect(status().isUnauthorized());

        String token = register("private@example.com");
        mockMvc.perform(get("/api/reviews/mine").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/reviews/count").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void publicFeedDeduplicatesAcrossUsersAndNeverSerializesPrivateFields() throws Exception {
        User alice = userRepository.saveAndFlush(new User("alice@example.com", "hash", "Alice"));
        User bob = userRepository.saveAndFlush(new User("bob@example.com", "hash", "Bob"));
        Review older = review(alice, MediaItemType.MOVIE, 550L, null, null,
                Instant.parse("2026-12-18T00:00:00Z"), 7);
        Review newest = review(bob, MediaItemType.MOVIE, 550L, null, null,
                Instant.parse("2026-12-19T00:00:00Z"), 9);
        Review tv = review(alice, MediaItemType.TV, 1396L, null, null,
                Instant.parse("2026-12-17T00:00:00Z"), null);
        Review episode = review(bob, MediaItemType.EPISODE, 1396L, 1, 2,
                Instant.parse("2026-12-16T00:00:00Z"), 8);
        episode.setParentTmdbId(999L);
        reviewRepository.saveAndFlush(older);
        newest = reviewRepository.saveAndFlush(newest);
        reviewRepository.saveAndFlush(tv);
        reviewRepository.saveAndFlush(episode);

        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenAnswer(inv ->
                new MediaSnapshotDto("Metadata " + inv.getArgument(1), "subtitle",
                        "/poster.jpg", "2020-01-01", null));

        mockMvc.perform(get("/api/reviews/recent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(3))
                .andExpect(jsonPath("$[0].id").value(newest.getId()))
                .andExpect(jsonPath("$[0].authorDisplayName").value("Bob"))
                .andExpect(jsonPath("$[0].score").value(9))
                .andExpect(jsonPath("$[0].title").value("Metadata 550"))
                .andExpect(jsonPath("$[1].itemType").value("TV"))
                .andExpect(jsonPath("$[2].itemType").value("EPISODE"))
                .andExpect(jsonPath("$[2].detailId").value(999))
                .andExpect(jsonPath("$[0].email").doesNotExist())
                .andExpect(jsonPath("$[0].authorId").doesNotExist())
                .andExpect(jsonPath("$[0].userId").doesNotExist())
                .andExpect(jsonPath("$[0].mine").doesNotExist())
                .andExpect(jsonPath("$[0].body").doesNotExist())
                .andExpect(jsonPath("$[0].watchedOn").doesNotExist())
                .andExpect(jsonPath("$[0].rewatch").doesNotExist())
                .andExpect(jsonPath("$[0].updatedAt").doesNotExist());
    }

    @Test
    void h2FeedDeduplicatesAcrossSortedPageBoundaries() throws Exception {
        User author = userRepository.saveAndFlush(new User("pages@example.com", "hash", "Pages"));
        int[] targets = {1, 1, 2, 2, 3, 3, 1, 4, 5, 6, 7, 8, 9, 10};
        Instant base = Instant.parse("2026-12-19T00:00:00Z");
        java.util.ArrayList<Review> saved = new java.util.ArrayList<>();
        for (int i = 0; i < targets.length; i++) {
            saved.add(reviewRepository.saveAndFlush(review(author, MediaItemType.MOVIE,
                    1000L + targets[i], null, null, base.minusSeconds(i), 8)));
        }
        when(snapshotService.resolve(any(), anyLong(), any(), any())).thenReturn(
                new MediaSnapshotDto("Title", null, null, null, null));

        List<Long> expectedIds = List.of(saved.get(0).getId(), saved.get(2).getId(),
                saved.get(4).getId(), saved.get(7).getId(), saved.get(8).getId(), saved.get(9).getId());
        mockMvc.perform(get("/api/reviews/recent"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6))
                .andExpect(jsonPath("$[0].id").value(expectedIds.get(0)))
                .andExpect(jsonPath("$[1].id").value(expectedIds.get(1)))
                .andExpect(jsonPath("$[2].id").value(expectedIds.get(2)))
                .andExpect(jsonPath("$[3].id").value(expectedIds.get(3)))
                .andExpect(jsonPath("$[4].id").value(expectedIds.get(4)))
                .andExpect(jsonPath("$[5].id").value(expectedIds.get(5)));
        verify(snapshotService, times(6)).resolve(any(), anyLong(), any(), any());
    }

    private String register(String email) throws Exception {
        String body = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"password123\",\"displayName\":\"Private\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        return objectMapper.readTree(body).get("accessToken").asText();
    }

    private static Review review(User user, MediaItemType type, long tmdbId, Integer season,
                                 Integer episode, Instant createdAt, Integer score) {
        Review review = new Review();
        review.setUser(user);
        review.setItemType(type);
        review.setTmdbId(tmdbId);
        review.setSeasonNumber(season);
        review.setEpisodeNumber(episode);
        review.setBody("A private review body");
        review.setScore(score);
        review.setWatchedOn(LocalDate.of(2026, 1, 1));
        review.setCreatedAt(createdAt);
        review.setUpdatedAt(createdAt);
        return review;
    }
}
