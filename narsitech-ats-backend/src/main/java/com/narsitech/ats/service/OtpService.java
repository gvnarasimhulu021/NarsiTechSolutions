package com.narsitech.ats.service;

import com.narsitech.ats.entity.EmailOtp;
import com.narsitech.ats.repository.EmailOtpRepository;
import com.narsitech.ats.security.JwtService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.regex.Pattern;

@Service
public class OtpService {

    private static final Logger log = LoggerFactory.getLogger(OtpService.class);

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int OTP_LENGTH = 6;
    private static final long OTP_EXPIRY_MINUTES = 10;
    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final Pattern DIGITS = Pattern.compile("\\d+");
    public static final String PURPOSE_LOGIN = "LOGIN";
    public static final String PURPOSE_REGISTER = "REGISTER";

    private final EmailOtpRepository emailOtpRepository;
    private final JavaMailSender mailSender;
    private final JwtService jwtService;
    private final String fromAddress;

    public OtpService(EmailOtpRepository emailOtpRepository,
                      JavaMailSender mailSender,
                      JwtService jwtService,
                      @Value("${app.mail.from:}") String fromAddress) {
        this.emailOtpRepository = emailOtpRepository;
        this.mailSender = mailSender;
        this.jwtService = jwtService;
        this.fromAddress = fromAddress == null ? "" : fromAddress.trim();
    }

    /**
     * Generates a 6-digit code, stores a hash of it in PostgreSQL (10 minute expiry),
     * invalidates any prior unused OTP for the email, and sends the code via Brevo SMTP.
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
            log.error("Brevo SMTP failed to send the OTP email to {} (SMTP failure)", normalizedEmail);
            // The transaction is rolled back, so no OTP record is persisted.
            throw new IllegalStateException("Failed to send the OTP email via Brevo SMTP. Please check the Brevo SMTP configuration.");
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
        if (fromAddress == null || fromAddress.isBlank()) {
            throw new IllegalStateException("MAIL_FROM is not configured.");
        }
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(to);
        message.setSubject("NarsiTech Solutions - Email Verification Code");
        message.setText("Your NarsiTech Solutions email verification code is " + code
                + " (it expires in 10 minutes). If you did not request this code, you can safely ignore this email.");
        mailSender.send(message);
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
