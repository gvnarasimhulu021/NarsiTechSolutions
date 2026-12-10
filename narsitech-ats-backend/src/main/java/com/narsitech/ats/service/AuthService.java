package com.narsitech.ats.service;

import com.narsitech.ats.dto.AuthDtos;
import com.narsitech.ats.entity.Role;
import com.narsitech.ats.entity.User;
import com.narsitech.ats.repository.UserRepository;
import com.narsitech.ats.security.JwtService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final String adminSecretCode;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       @Value("${app.admin-secret-code:NARSITECH2026}") String adminSecretCode) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.adminSecretCode = adminSecretCode;
    }

    public AuthDtos.AuthResponse register(AuthDtos.RegisterRequest req) {
        String email = req.getEmail().trim().toLowerCase();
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
                .verified(false)
                .profileCompletion(0)
                .build();
        user = userRepository.save(user);

        String token = jwtService.generateToken(user.getEmail(), user.getRole().name(), user.getId(), user.getFullName());
        return new AuthDtos.AuthResponse(token, user.getRole().name(), user.getFullName(), user.getEmail());
    }

    public AuthDtos.AuthResponse login(AuthDtos.LoginRequest req) {
        String email = req.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password."));
        if (!passwordEncoder.matches(req.getPassword(), user.getPassword())) {
            throw new IllegalArgumentException("Invalid email or password.");
        }
        String token = jwtService.generateToken(user.getEmail(), user.getRole().name(), user.getId(), user.getFullName());
        return new AuthDtos.AuthResponse(token, user.getRole().name(), user.getFullName(), user.getEmail());
    }
}
