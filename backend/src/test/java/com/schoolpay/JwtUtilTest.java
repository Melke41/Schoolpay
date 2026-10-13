package com.schoolpay;

import com.schoolpay.util.JwtUtil;
import io.jsonwebtoken.Claims;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Field;

import static org.junit.jupiter.api.Assertions.*;

class JwtUtilTest {

    private JwtUtil jwtUtil;

    @BeforeEach
    void setUp() throws Exception {
        jwtUtil = new JwtUtil();

        Field secretField = JwtUtil.class.getDeclaredField("secret");
        secretField.setAccessible(true);
        secretField.set(jwtUtil, "01234567890123456789012345678901");

        Field expirationField = JwtUtil.class.getDeclaredField("expiration");
        expirationField.setAccessible(true);
        expirationField.setLong(jwtUtil, 3600000L);
    }

    @Test
    void generateToken_andExtractClaims_shouldReturnExpectedValues() {
        String token = jwtUtil.generateToken("1234567890", 5L, "SUPER_ADMIN");

        assertNotNull(token);
        assertFalse(token.isBlank());

        assertTrue(jwtUtil.validateToken(token));

        assertEquals("1234567890", jwtUtil.extractPhone(token));
        assertEquals(5L, jwtUtil.extractSchoolId(token));
        assertEquals("SUPER_ADMIN", jwtUtil.extractRole(token));

        Claims claims = jwtUtil.getClaims(token);
        assertNotNull(claims);
        assertEquals("1234567890", claims.get("phone", String.class));
    }

    @Test
    void validateToken_withInvalidToken_returnsFalse() {
        String token = jwtUtil.generateToken("1234567890", 5L, "SUPER_ADMIN");
        String badToken = token + "INVALID";

        assertFalse(jwtUtil.validateToken(badToken));
    }

    @Test
    void generateRefreshToken_returnsSecureRandomString() {
        String refreshToken1 = jwtUtil.generateRefreshToken();
        String refreshToken2 = jwtUtil.generateRefreshToken();

        assertNotNull(refreshToken1);
        assertNotNull(refreshToken2);
        assertNotEquals(refreshToken1, refreshToken2);
        assertTrue(refreshToken1.length() >= 64);
    }
}
