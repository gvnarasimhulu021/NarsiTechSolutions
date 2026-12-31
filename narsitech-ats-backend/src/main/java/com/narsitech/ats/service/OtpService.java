package com.narsitech.ats.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.narsitech.ats.entity.EmailOtp;
import com.narsitech.ats.repository.EmailOtpRepository;
import com.narsitech.ats.security.JwtService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

@Service
public class OtpService {

    private static final Logger log = LoggerFactory.getLogger(OtpService.class);

    private static final String BREVO_EMAIL_API_URL = "https://api.brevo.com/v3/smtp/email";
    private static final HttpClient HTTP_CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int OTP_LENGTH = 6;
    private static final long OTP_EXPIRY_MINUTES = 10;
    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final Pattern DIGITS = Pattern.compile("\\d+");
    public static final String PURPOSE_LOGIN = "LOGIN";
    public static final String PURPOSE_REGISTER = "REGISTER";

    private final EmailOtpRepository emailOtpRepository;
    private final JwtService jwtService;
    private final String fromAddress;
    private final String brevoApiKey;

    public OtpService(EmailOtpRepository emailOtpRepository,
                      JwtService jwtService,
                      @Value("${app.mail.from:}") String fromAddress,
                      @Value("${app.brevo.api-key:}") String brevoApiKey) {
        this.emailOtpRepository = emailOtpRepository;
        this.jwtService = jwtService;
        this.fromAddress = fromAddress == null ? "" : fromAddress.trim();
        this.brevoApiKey = brevoApiKey == null ? "" : brevoApiKey.trim();
    }

    /**
     * Generates a 6-digit code, stores a hash of it in PostgreSQL (10 minute expiry),
     * invalidates any prior unused OTP for the email, and sends the code via Brevo's HTTPS API.
     */
    @Transactional
    public void requestOtp(String email, String purpose) {
        String normalizedEmail = normalizeEmail(email);
        String normalizedPurpose = normalizePurpose(purpose);

        // Invalidate any prior unused OTPs for this email.
        for (EmailOtp pending : emailOtpRepository.findByEmailAndUsedFalse(normalizedEmail)) {
            pending.setUsed(true);
        }

        // Clean up expired records for this email.
        emailOtpRepository.deleteByEmailAndExpiresAtBefore(normalizedEmail, Instant.now());

        String code = generateCode();
        EmailOtp otp = EmailOtp.builder()
                .email(normalizedEmail)
                .purpose(normalizedPurpose)
                .otpHash(hashCode(code))
                .used(false)
                .expiresAt(Instant.now().plus(OTP_EXPIRY_MINUTES, ChronoUnit.MINUTES))
                .build();
        emailOtpRepository.save(otp);

        try {
            sendOtpEmail(normalizedEmail, code);
        } catch (Exception e) {
            log.error("Brevo API failed to send the OTP email to {}: {}", normalizedEmail, e.getMessage());
            // The transaction is rolled back, so no OTP record is persisted.
            throw new IllegalStateException("Failed to send the OTP email via Brevo API. "
                    + (e.getMessage() == null ? "Please check BREVO_API_KEY and MAIL_FROM." : e.getMessage()));
        }
    }

    /**
     * Validates the email, 6-digit OTP, expiry and unused status; increments failed attempts on
     * wrong codes and invalidates the OTP after 5 wrong tries. Marks it used/verified on match
     * and returns a short-lived verification token for register/login.
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public OtpVerification verifyOtp(String email, String otp, String purpose) {
        String normalizedEmail = normalizeEmail(email);
        String normalizedPurpose = normalizePurpose(purpose);
        String trimmedOtp = otp == null ? "" : otp.trim();
        if (trimmedOtp.length() != OTP_LENGTH || !DIGITS.matcher(trimmedOtp).matches()) {
            throw new IllegalArgumentException("The OTP must be a 6-digit number.");
        }

        Instant now = Instant.now();
        List<EmailOtp> candidates = emailOtpRepository.findByEmailAndPurposeAndUsedFalse(normalizedEmail, normalizedPurpose);
        EmailOtp active = candidates.stream()
                .filter(candidate -> candidate.getExpiresAt() != null && candidate.getExpiresAt().isAfter(now))
                .max((a, b) -> {
                    Instant ca = a.getCreatedAt();
                    Instant cb = b.getCreatedAt();
                    if (ca == null && cb == null) return 0;
                    if (ca == null) return -1;
                    if (cb == null) return 1;
                    return ca.compareTo(cb);
                })
                .orElse(null);

        if (active == null) {
            emailOtpRepository.deleteByEmailAndExpiresAtBefore(normalizedEmail, now);
            throw new IllegalArgumentException("OTP is invalid or expired. Please request a new code.");
        }

        if (!hashCode(trimmedOtp).equals(active.getOtpHash())) {
            int attempts = (active.getFailedAttempts() == null ? 0 : active.getFailedAttempts()) + 1;
            active.setFailedAttempts(attempts);
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                active.setUsed(true);
                throw new IllegalArgumentException("Too many incorrect OTP attempts. Please request a new code.");
            }
            throw new IllegalArgumentException("Invalid OTP. " + (MAX_FAILED_ATTEMPTS - attempts) + " attempt(s) remaining.");
        }

        active.setUsed(true);
        String verificationToken = jwtService.generateVerificationToken(normalizedEmail, normalizedPurpose, active.getId());
        return new OtpVerification(active.getId(), normalizedEmail, normalizedPurpose, verificationToken);
    }

    /**
     * Ensures the given short-lived verification token is valid for this email/purpose
     * and that the linked OTP record was actually verified (used).
     */
    @Transactional
    public void requireVerified(String email, String purpose, String verificationToken) {
        String normalizedEmail = normalizeEmail(email);
        String normalizedPurpose = normalizePurpose(purpose);
        if (verificationToken == null || verificationToken.isBlank()) {
            throw new IllegalArgumentException("Email verification is required. Please verify your email before continuing.");
        }
        jwtService.validateVerificationToken(verificationToken, normalizedEmail, normalizedPurpose);
        Long otpId = jwtService.getVerificationTokenOtpId(verificationToken);
        if (otpId == null) {
            throw new IllegalArgumentException("Invalid email verification token.");
        }
        emailOtpRepository.findById(otpId)
                .filter(otp -> Boolean.TRUE.equals(otp.getUsed()))
                .filter(otp -> normalizedEmail.equals(otp.getEmail()))
                .orElseThrow(() -> new IllegalArgumentException("Email verification is missing or invalid."));
    }

    private String generateCode() {
        return String.format("%06d", SECURE_RANDOM.nextInt(1000000));
    }

    private String hashCode(String code) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(code.getBytes(StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                hex.append(String.format("%02x", b));
            }
            return hex.toString();
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 algorithm is not available", e);
        }
    }

    private String normalizeEmail(String email) {
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required.");
        }
        return email.trim().toLowerCase();
    }

    private String normalizePurpose(String purpose) {
        if (purpose == null || purpose.trim().isEmpty()) {
            throw new IllegalArgumentException("Purpose is required (LOGIN or REGISTER).");
        }
        String normalized = purpose.trim().toUpperCase();
        if (!PURPOSE_LOGIN.equals(normalized) && !PURPOSE_REGISTER.equals(normalized)) {
            throw new IllegalArgumentException("Purpose must be LOGIN or REGISTER.");
        }
        return normalized;
    }

    private void sendOtpEmail(String to, String code) throws Exception {
        if (brevoApiKey.isBlank()) {
            throw new IllegalStateException("BREVO_API_KEY is not configured.");
        }
        if (fromAddress.isBlank()) {
            throw new IllegalStateException("MAIL_FROM is not configured.");
        }

        Map<String, Object> payload = Map.of(
                "sender", Map.of("name", "NarsiTech ATS", "email", fromAddress),
                "to", List.of(Map.of("email", to)),
                "subject", "Your NarsiTech ATS Verification Code",
                "textContent", "Your 6-digit verification code is: " + code + ". It expires in 10 minutes."
        );
        String json = OBJECT_MAPPER.writeValueAsString(payload);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(BREVO_EMAIL_API_URL))
                .timeout(Duration.ofSeconds(30))
                .header("api-key", brevoApiKey)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                .build();

        HttpResponse<String> response = HTTP_CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
        int status = response.statusCode();
        String responseBody = response.body() == null ? "" : response.body().trim();
        if (status < 200 || status >= 300) {
            log.error("Brevo API returned non-2xx for OTP email to {}: HTTP {} - {}", to, status, responseBody);
            throw new IllegalStateException("Brevo API returned HTTP " + status + ": " + responseBody);
        }
        log.info("OTP email sent via Brevo API to {} (HTTP {})", to, status);
    }

    /** Result of a successful OTP verification. */
    public static class OtpVerification {
        private final Long otpId;
        private final String email;
        private final String purpose;
        private final String verificationToken;

        public OtpVerification(Long otpId, String email, String purpose, String verificationToken) {
            this.otpId = otpId;
            this.email = email;
            this.purpose = purpose;
            this.verificationToken = verificationToken;
        }

        public Long getOtpId() {
            return otpId;
        }

        public String getEmail() {
            return email;
        }

        public String getPurpose() {
            return purpose;
        }

        public String getVerificationToken() {
            return verificationToken;
        }
    }
}
