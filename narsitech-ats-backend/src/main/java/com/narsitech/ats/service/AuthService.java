package com.narsitech.ats.service;

import com.narsitech.ats.dto.AuthDtos;
import com.narsitech.ats.entity.Role;
import com.narsitech.ats.entity.User;
import com.narsitech.ats.repository.ApplicationRepository;
import com.narsitech.ats.repository.EmailOtpRepository;
import com.narsitech.ats.repository.UserRepository;
import com.narsitech.ats.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final ApplicationRepository applicationRepository;
    private final EmailOtpRepository emailOtpRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final OtpService otpService;
    private final String adminSecretCode;

    public AuthService(UserRepository userRepository,
                       ApplicationRepository applicationRepository,
                       EmailOtpRepository emailOtpRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       OtpService otpService,
                       @Value("${app.admin-secret-code:NARSITECH2026}") String adminSecretCode) {
        this.userRepository = userRepository;
        this.applicationRepository = applicationRepository;
        this.emailOtpRepository = emailOtpRepository;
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

    /** Deletes the authenticated user's dependent rows (applications + resumes, OTPs) before the user. */
    @Transactional
    public void deleteAccount(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        // Applications own the uploaded resume bytes (BYTEA), so removing them removes stored resumes too.
        applicationRepository.deleteAll(applicationRepository.findByUserId(user.getId()));
        emailOtpRepository.deleteByEmail(user.getEmail());
        userRepository.delete(user);
    }
}
