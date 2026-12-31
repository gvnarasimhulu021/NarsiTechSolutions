package com.narsitech.ats.service;

import com.narsitech.ats.dto.AuthDtos;
import com.narsitech.ats.entity.Role;
import com.narsitech.ats.entity.User;
import com.narsitech.ats.repository.UserRepository;
import com.narsitech.ats.security.JwtService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final OtpService otpService;
    private final String adminSecretCode;

    @PersistenceContext
    private EntityManager entityManager;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       OtpService otpService,
                       @Value("${app.admin-secret-code:NARSITECH2026}") String adminSecretCode) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.otpService = otpService;
        this.adminSecretCode = adminSecretCode;
    }

    public AuthDtos.AuthResponse register(AuthDtos.RegisterRequest req) {
        String email = req.getEmail().trim().toLowerCase();
        // Email must be verified with the OTP flow before the account is created.
        otpService.requireVerified(email, OtpService.PURPOSE_REGISTER, req.getVerificationToken());
        if (userRepository.existsByEmail(email)) {
            throw new IllegalArgumentException("An account with this email already exists.");
        }

        Role role = Role.CANDIDATE;
        if (req.getRole() != null && req.getRole().equalsIgnoreCase("ADMIN")) {
            String provided = req.getAdminSecretCode() == null ? "" : req.getAdminSecretCode().trim();
            if (!adminSecretCode.equals(provided)) {
                throw new IllegalArgumentException("Invalid company admin code.");
            }
            role = Role.ADMIN;
        }

        User user = User.builder()
                .fullName(req.getFullName().trim())
                .email(email)
                .password(passwordEncoder.encode(req.getPassword()))
                .role(role)
                .verified(true)
                .profileCompletion(0)
                .build();
        user = userRepository.save(user);

        String token = jwtService.generateToken(user.getEmail(), user.getRole().name(), user.getId(), user.getFullName());
        return new AuthDtos.AuthResponse(token, user.getRole().name(), user.getFullName(), user.getEmail());
    }

    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest req) {
        String email = req.getEmail().trim().toLowerCase();
        // Email must be verified with the OTP flow before the JWT session is issued.
        otpService.requireVerified(email, OtpService.PURPOSE_LOGIN, req.getVerificationToken());
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password."));
        if (!passwordEncoder.matches(req.getPassword(), user.getPassword())) {
            throw new IllegalArgumentException("Invalid email or password.");
        }
        String token = jwtService.generateToken(user.getEmail(), user.getRole().name(), user.getId(), user.getFullName());
        return new AuthDtos.AuthResponse(token, user.getRole().name(), user.getFullName(), user.getEmail());
    }

    /**
     * Deletes all records referencing the user in dependency order (stored resume blobs,
     * applications, email OTPs) and flushes each step before deleting the User row so
     * PostgreSQL never hits a foreign-key constraint error.
     */
    @Transactional
    public void deleteMyAccount(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        Long userId = user.getId();
        String userEmail = user.getEmail();

        // 1. Clear stored resume files/blobs on applications and the user profile.
        entityManager.createQuery(
                        "UPDATE Application a SET a.resumeBytes = NULL, a.resumeFilename = NULL WHERE a.user.id = :userId")
                .setParameter("userId", userId)
                .executeUpdate();
        entityManager.createQuery("UPDATE User u SET u.resumeUrl = NULL WHERE u.id = :userId")
                .setParameter("userId", userId)
                .executeUpdate();
        entityManager.flush();

        // 2. Delete all job applications for this user (carries resume_bytes BYTEA).
        entityManager.createQuery("DELETE FROM Application a WHERE a.user.id = :userId")
                .setParameter("userId", userId)
                .executeUpdate();
        entityManager.flush();

        // 3. Delete all email OTP rows for this user's email.
        entityManager.createQuery("DELETE FROM EmailOtp e WHERE e.email = :email")
                .setParameter("email", userEmail)
                .executeUpdate();
        entityManager.flush();

        // 4. Finally delete the user row itself.
        entityManager.clear();
        User managed = entityManager.find(User.class, userId);
        if (managed != null) {
            entityManager.remove(managed);
            entityManager.flush();
        }
    }
}
