package com.schoolpay;
import static com.schoolpay.service.StaffFactor.digest;

import com.schoolpay.dto.TokenPair;
import com.schoolpay.exception.UnauthorizedException;
import com.schoolpay.model.RefreshToken;
import com.schoolpay.repository.RefreshTokenRepository;
import com.schoolpay.service.RefreshTokenService;
import com.schoolpay.util.JwtUtil;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.Mockito;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

public class RefreshTokenServiceTest {

    private RefreshTokenRepository refreshTokenRepository;
    private JwtUtil jwtUtil;
    private RefreshTokenService refreshTokenService;

    @BeforeEach
    void setUp() {
        refreshTokenRepository = Mockito.mock(RefreshTokenRepository.class);
        jwtUtil = Mockito.mock(JwtUtil.class);
        refreshTokenService = new RefreshTokenService();
        ReflectionTestUtils.setField(refreshTokenService, "refreshTokenRepository", refreshTokenRepository);
        ReflectionTestUtils.setField(refreshTokenService, "jwtUtil", jwtUtil);
        ReflectionTestUtils.setField(refreshTokenService, "refreshExpiration", 604800000L);
        ReflectionTestUtils.setField(refreshTokenService,"db",org.mockito.Mockito.mock(org.springframework.jdbc.core.JdbcTemplate.class));
    }

    @Test
    void createRefreshToken_createsIndependentDeviceSession() {
        RefreshToken oldToken = RefreshToken.builder()
                .token("old-token")
                .userPhone("0911000003")
                .isRevoked(false)
                .build();
        List<RefreshToken> existing = new ArrayList<>(List.of(oldToken));

        when(jwtUtil.generateRefreshToken()).thenReturn("new-random-token");
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(invocation -> invocation.getArgument(0));

        RefreshToken created = refreshTokenService.createRefreshToken("0911000003", "SCHOOL_ADMIN", 1L, 2L);

        assertFalse(oldToken.getIsRevoked());
        assertEquals("new-random-token",created.getIssuedValue());
        assertEquals(digest("new-random-token"),created.getToken());
        assertEquals("0911000003", created.getUserPhone());
        assertEquals("SCHOOL_ADMIN", created.getUserRole());
        assertEquals(1L, created.getSchoolId());
        assertEquals(2L, created.getUserId());
        assertFalse(created.getIsRevoked());
        assertNotNull(created.getExpiresAt());
    }

    @Test
    void validateRefreshToken_whenTokenValid_returnsToken() {
        RefreshToken token = RefreshToken.builder()
                .token(digest("valid-token"))
                .userPhone("0911000003")
                .expiresAt(LocalDateTime.now().plusDays(2))
                .isRevoked(false)
                .build();

        when(refreshTokenRepository.lockByPresentedToken(digest("valid-token"))).thenReturn(Optional.of(token));

        RefreshToken result = refreshTokenService.validateRefreshToken("valid-token");
        assertSame(token, result);
    }

    @Test
    void validateRefreshToken_whenNotFound_throwsUnauthorized() {
        when(refreshTokenRepository.lockByPresentedToken(digest("unknown"))).thenReturn(Optional.empty());

        assertThrows(UnauthorizedException.class, () -> refreshTokenService.validateRefreshToken("unknown"));
    }

    @Test
    void validateRefreshToken_whenRevoked_detectsReuseAndPreservesOtherDevices() {
        RefreshToken reusedToken = RefreshToken.builder()
                .token(digest("reused-token"))
                .userPhone("0911000003")
                .userRole("SCHOOL_ADMIN")
                .expiresAt(LocalDateTime.now().plusDays(2))
                .isRevoked(true)
                .build();

        RefreshToken otherActive = RefreshToken.builder()
                .token("other-active")
                .userPhone("0911000003")
                .isRevoked(false)
                .build();

        List<RefreshToken> activeList = new ArrayList<>(List.of(otherActive));

        when(refreshTokenRepository.lockByPresentedToken(digest("reused-token"))).thenReturn(Optional.of(reusedToken));

        UnauthorizedException ex = assertThrows(UnauthorizedException.class,
                () -> refreshTokenService.validateRefreshToken("reused-token"));

        assertTrue(ex.getMessage().contains("reuse detected"));
        assertFalse(otherActive.getIsRevoked());
    }

    @Test
    void validateRefreshToken_whenExpired_throwsUnauthorized() {
        RefreshToken expired = RefreshToken.builder()
                .token(digest("expired-token"))
                .userPhone("0911000003")
                .expiresAt(LocalDateTime.now().minusMinutes(5))
                .isRevoked(false)
                .build();

        when(refreshTokenRepository.lockByPresentedToken(digest("expired-token"))).thenReturn(Optional.of(expired));

        UnauthorizedException ex = assertThrows(UnauthorizedException.class,
                () -> refreshTokenService.validateRefreshToken("expired-token"));

        assertTrue(ex.getMessage().contains("expired"));
    }

    @Test
    void rotateRefreshToken_revokesOldLinksToNewAndIssuesTokenPair() {
        RefreshToken oldToken = RefreshToken.builder()
                .token("old-refresh")
                .userPhone("0911000003")
                .userRole("SCHOOL_ADMIN")
                .schoolId(10L)
                .userId(5L)
                .expiresAt(LocalDateTime.now().plusDays(1))
                .isRevoked(false)
                .build();

        when(jwtUtil.generateToken("0911000003", 10L, "SCHOOL_ADMIN", 5L,null)).thenReturn("new-access-token");
        when(jwtUtil.generateRefreshToken()).thenReturn("new-refresh-token");
        when(refreshTokenRepository.save(any(RefreshToken.class))).thenAnswer(invocation -> invocation.getArgument(0));

        TokenPair pair = refreshTokenService.rotateRefreshToken(oldToken);

        assertEquals("new-access-token", pair.getAccessToken());
        assertEquals("new-refresh-token", pair.getRefreshToken());
        verify(refreshTokenRepository).saveAndFlush(oldToken);
        assertFalse(oldToken.getIsRevoked());
        assertEquals(digest("new-refresh-token"), oldToken.getToken());
        ArgumentCaptor<RefreshToken> captor = ArgumentCaptor.forClass(RefreshToken.class);
        verify(refreshTokenRepository).save(captor.capture());
        RefreshToken history = captor.getValue();
        assertTrue(history.getIsRevoked());
        assertEquals("old-refresh", history.getToken());
        assertEquals(oldToken.getToken(), history.getReplacedByToken());
    }

    @Test
    void concurrentReplayRevokesOnlyTheRotatedSession() {
        var sid = java.util.UUID.randomUUID();
        var live = RefreshToken.builder().token(digest("rotated")).sessionKey(sid).build();
        when(refreshTokenRepository.lockByPresentedToken(digest("old"))).thenReturn(Optional.of(live));
        assertThrows(UnauthorizedException.class, () -> refreshTokenService.validateRefreshToken("old"));
        var db = (org.springframework.jdbc.core.JdbcTemplate) ReflectionTestUtils.getField(refreshTokenService, "db");
        verify(db).update(contains("where session_key=?"), eq(sid));
    }

    @Test
    void renewalRequiresMatchingSession() {
        var live = RefreshToken.builder().token(digest("cookie")).sessionKey(java.util.UUID.randomUUID())
                .expiresAt(LocalDateTime.now().plusHours(1)).build();
        when(refreshTokenRepository.lockByPresentedToken(digest("cookie"))).thenReturn(Optional.of(live));
        assertThrows(UnauthorizedException.class, () -> refreshTokenService.renew("cookie", null));
        assertThrows(UnauthorizedException.class, () -> refreshTokenService.renew("cookie", "wrong"));
        verifyNoInteractions(jwtUtil);
    }
}
