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
import java.util.HashMap;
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
    public static final String PURPOSE_RESET_PASSWORD = "RESET_PASSWORD";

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
     * Password-reset variant: generates a 6-digit code, overwrites any previous unused
     * RESET_PASSWORD OTP for this email (10 minute expiry), and sends a clean HTML email
     * through the exact same Brevo HTTPS API sender used by registration/login OTPs.
     * Prior LOGIN/REGISTER OTPs are intentionally left untouched.
     */
    @Transactional
    public void requestPasswordResetOtp(String email) {
        String normalizedEmail = normalizeEmail(email);

        for (EmailOtp pending : emailOtpRepository.findByEmailAndPurposeAndUsedFalse(
                normalizedEmail, PURPOSE_RESET_PASSWORD)) {
            pending.setUsed(true);
        }
        emailOtpRepository.deleteByEmailAndExpiresAtBefore(normalizedEmail, Instant.now());

        String code = generateCode();
        EmailOtp otp = EmailOtp.builder()
                .email(normalizedEmail)
                .purpose(PURPOSE_RESET_PASSWORD)
                .otpHash(hashCode(code))
                .used(false)
                .expiresAt(Instant.now().plus(OTP_EXPIRY_MINUTES, ChronoUnit.MINUTES))
                .build();
        emailOtpRepository.save(otp);

        try {
            sendPasswordResetEmail(normalizedEmail, code);
        } catch (Exception e) {
            log.error("Brevo API failed to send the password reset email to {}: {}", normalizedEmail, e.getMessage());
            // The transaction is rolled back, so no OTP record is persisted.
            throw new IllegalStateException("Failed to send the password reset email via Brevo API. "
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
        if (!PURPOSE_LOGIN.equals(normalized) && !PURPOSE_REGISTER.equals(normalized)
                && !PURPOSE_RESET_PASSWORD.equals(normalized)) {
            throw new IllegalArgumentException("Purpose must be LOGIN, REGISTER or RESET_PASSWORD.");
        }
        return normalized;
    }

    private void sendOtpEmail(String to, String code) throws Exception {
        sendBrevoEmail(
                to,
                "Your NarsiTech ATS Verification Code",
                null,
                "Your 6-digit verification code is: " + code + ". It expires in 10 minutes.",
                "OTP email"
        );
    }

    private void sendPasswordResetEmail(String to, String code) throws Exception {
        String text = "Your NarsiTech ATS password reset code is: " + code
                + ". It expires in 10 minutes. If you did not request a password reset, you can ignore this email.";
        String html = ""
                + "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"UTF-8\"></head>"
                + "<body style=\"margin:0;padding:24px;background-color:#060B18;font-family:Arial,Helvetica,sans-serif;color:#E6EDF7;\">"
                + "<table role=\"presentation\" width=\"100%\" cellpadding=\"0\" cellspacing=\"0\" style=\"max-width:520px;margin:0 auto;background-color:#0B1226;border:1px solid rgba(255,255,255,0.12);border-radius:16px;\">"
                + "<tr><td style=\"padding:32px 32px 16px;\">"
                + "<p style=\"margin:0 0 8px;color:#22D3EE;font-size:15px;font-weight:700;letter-spacing:0.04em;\">NarsiTech ATS</p>"
                + "<h1 style=\"margin:0 0 12px;font-size:24px;line-height:1.3;color:#E6EDF7;\">Reset your NarsiTech ATS password</h1>"
                + "<p style=\"margin:0;color:#9FB3CE;font-size:14px;line-height:1.6;\">Enter the 6-digit code below on the password reset screen to choose a new password.</p>"
                + "</td></tr>"
                + "<tr><td style=\"padding:8px 32px 20px;\">"
                + "<div style=\"display:inline-block;padding:14px 28px;background-color:rgba(34,211,238,0.10);border:1px solid rgba(34,211,238,0.35);border-radius:12px;font-size:32px;font-weight:700;letter-spacing:0.28em;color:#67E8F9;\">" + code + "</div>"
                + "</td></tr>"
                + "<tr><td style=\"padding:0 32px 28px;\">"
                + "<p style=\"margin:0 0 8px;color:#E6EDF7;font-size:13px;line-height:1.6;\">This code expires in <strong>10 minutes</strong> and can only be used once.</p>"
                + "<p style=\"margin:0;color:#9FB3CE;font-size:12px;line-height:1.6;\">If you didn&apos;t request a password reset, you can safely ignore this email.</p>"
                + "</td></tr>"
                + "</table></body></html>";
        sendBrevoEmail(to, "Reset your NarsiTech ATS password", html, text, "password reset email");
    }

    /**
     * Shared Brevo HTTPS REST API sender (POST https://api.brevo.com/v3/smtp/email).
     * Mirrors EmailService; outbound SMTP / JavaMailSender is never used.
     */
    private void sendBrevoEmail(String to, String subject, String htmlContent, String textContent, String label)
            throws Exception {
        if (brevoApiKey.isBlank()) {
            throw new IllegalStateException("BREVO_API_KEY is not configured.");
        }
        if (fromAddress.isBlank()) {
            throw new IllegalStateException("MAIL_FROM is not configured.");
        }

        Map<String, Object> payload = new HashMap<>();
        payload.put("sender", Map.of("name", "NarsiTech ATS", "email", fromAddress));
        payload.put("to", List.of(Map.of("email", to)));
        payload.put("subject", subject);
        if (htmlContent != null && !htmlContent.isBlank()) {
            payload.put("htmlContent", htmlContent);
        }
        payload.put("textContent", textContent);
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
            log.error("Brevo API returned non-2xx for {} to {}: HTTP {} - {}", label, to, status, responseBody);
            throw new IllegalStateException("Brevo API returned HTTP " + status + ": " + responseBody);
        }
        log.info("{} sent via Brevo API to {} (HTTP {})", label, to, status);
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
