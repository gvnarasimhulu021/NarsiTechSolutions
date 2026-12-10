package com.narsitech.ats.config;

import com.narsitech.ats.entity.Role;
import com.narsitech.ats.entity.User;
import com.narsitech.ats.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class DataSeeder {
    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    @Bean
    CommandLineRunner seedAdmin(UserRepository userRepository,
                                PasswordEncoder passwordEncoder,
                                @Value("${app.seed-admin.email:admin@narsitech.com}") String email,
                                @Value("${app.seed-admin.password:admin123}") String password,
                                @Value("${app.seed-admin.full-name:NarsiTech Admin}") String fullName) {
        return args -> {
            if (!userRepository.existsByRole(Role.ADMIN)) {
                User admin = User.builder()
                        .fullName(fullName)
                        .email(email.toLowerCase().trim())
                        .password(passwordEncoder.encode(password))
                        .role(Role.ADMIN)
                        .build();
                userRepository.save(admin);
                log.info("Seeded default admin account: {}", email);
            } else {
                log.info("Admin account already exists; skipping seed.");
            }
        };
    }
}
