package com.narsitech.ats.service;

import com.narsitech.ats.entity.User;
import com.narsitech.ats.repository.EmailOtpRepository;
import com.narsitech.ats.repository.UserRepository;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Email-OTP based password reset. Reuses OtpService's stored OTP validation and
 * Brevo HTTPS API sender; passwords are hashed with the existing PasswordEncoder.
 */
@Service
public class PasswordResetService {

    private final UserRepository userRepository;
    private final EmailOtpRepository emailOtpRepository;
    private final PasswordEncoder passwordEncoder;
    private final OtpService otpService;

    public PasswordResetService(UserRepository userRepository,
                                EmailOtpRepository emailOtpRepository,
                                PasswordEncoder passwordEncoder,
                                OtpService otpService) {
        this.userRepository = userRepository;
        this.emailOtpRepository = emailOtpRepository;
        this.passwordEncoder = passwordEncoder;
        this.otpService = otpService;
    }

    /** Sends a 6-digit reset OTP only when an account exists for the email. */
    public void requestResetOtp(String email) {
        String normalizedEmail = normalizeEmail(email);
        if (!userRepository.existsByEmail(normalizedEmail)) {
            throw new AccountNotFoundException("No account found with this email address.");
        }
        otpService.requestPasswordResetOtp(normalizedEmail);
    }

    /**
     * Verifies the RESET_PASSWORD OTP (expiry, match, failed-attempt limit), hashes the
     * new password with the existing encoder, updates the user, and removes used reset OTPs.
     */
    @Transactional(noRollbackFor = IllegalArgumentException.class)
    public void resetPassword(String email, String otp, String newPassword) {
        String normalizedEmail = normalizeEmail(email);
        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> new AccountNotFoundException("No account found with this email address."));

        // Marks the OTP used on success; increments failed attempts on invalid codes.
        otpService.verifyOtp(normalizedEmail, otp, OtpService.PURPOSE_RESET_PASSWORD);

        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        emailOtpRepository.deleteByEmailAndPurposeAndUsedTrue(normalizedEmail, OtpService.PURPOSE_RESET_PASSWORD);
    }

    private String normalizeEmail(String email) {
        if (email == null || email.trim().isEmpty()) {
            throw new IllegalArgumentException("Email is required.");
        }
        return email.trim().toLowerCase();
    }

    /** Signals that no registered user exists for the supplied email (HTTP 404). */
    public static class AccountNotFoundException extends RuntimeException {
        public AccountNotFoundException(String message) {
            super(message);
        }
    }
}
