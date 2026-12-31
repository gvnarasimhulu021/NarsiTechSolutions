package com.narsitech.ats.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.HashMap;
import java.util.Map;

@Service
public class JwtService {

    private static final String VERIFICATION_TOKEN_TYPE = "EMAIL_OTP_VERIFICATION";
    private static final long VERIFICATION_TOKEN_EXPIRATION_MS = 5 * 60 * 1000L; // short-lived: 5 minutes

    private final SecretKey key;
    private final long expirationMs;

    public JwtService(@Value("${app.jwt.secret:narsitech-ats-super-secret-key-change-in-production-2026-very-long}") String secret,
                      @Value("${app.jwt.expiration-ms:86400000}") long expirationMs) {
        // Ensure key is long enough for HS256
        String padded = secret.length() < 32 ? secret + "0".repeat(32 - secret.length()) : secret;
        this.key = Keys.hmacShaKeyFor(padded.getBytes(StandardCharsets.UTF_8));
        this.expirationMs = expirationMs;
    }

    public String generateToken(String email, String role, Long userId, String fullName) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + expirationMs);
        return Jwts.builder()
                .subject(email)
                .claims(Map.of("role", role, "uid", userId, "name", fullName))
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key)
                .compact();
    }

    public Claims parse(String token) {
        return Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
    }

    /**
     * Issues a short-lived token that proves an email OTP was verified for the given email/purpose.
     * The token is later checked (email + purpose + linked, already-used OTP record) before
     * the register/login flow may issue the real JWT session.
     */
    public String generateVerificationToken(String email, String purpose, Long otpId) {
        Date now = new Date();
        Date expiry = new Date(now.getTime() + VERIFICATION_TOKEN_EXPIRATION_MS);
        Map<String, Object> claims = new HashMap<>();
        claims.put("type", VERIFICATION_TOKEN_TYPE);
        claims.put("purpose", purpose);
        if (otpId != null) {
            claims.put("otpId", otpId);
        }
        return Jwts.builder()
                .subject(email)
                .claims(claims)
                .issuedAt(now)
                .expiration(expiry)
                .signWith(key)
                .compact();
    }

    /**
     * Validates that the token is a genuine email-verification token for the given email and purpose.
     */
    public void validateVerificationToken(String token, String email, String purpose) {
        if (token == null || token.isBlank()) {
            throw new IllegalArgumentException("Email verification token is missing.");
        }
        try {
            Claims claims = parse(token);
            if (!email.equals(claims.getSubject())) {
                throw new IllegalArgumentException("Verification token does not match the email.");
            }
            if (!purpose.equals(claims.get("purpose"))) {
                throw new IllegalArgumentException("Verification token does not match the purpose.");
            }
            if (!VERIFICATION_TOKEN_TYPE.equals(claims.get("type"))) {
                throw new IllegalArgumentException("Invalid verification token.");
            }
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid or expired email verification token.");
        }
    }

    /** Returns the linked OTP record id from a verification token, or null when absent. */
    public Long getVerificationTokenOtpId(String token) {
        try {
            Object value = parse(token).get("otpId");
            if (value instanceof Number) {
                return ((Number) value).longValue();
            }
        } catch (Exception ignored) {
            // invalid token; handled by validateVerificationToken
        }
        return null;
    }

    public String getEmail(String token) {
        return parse(token).getSubject();
    }

    public boolean isValid(String token) {
        try {
            parse(token);
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
