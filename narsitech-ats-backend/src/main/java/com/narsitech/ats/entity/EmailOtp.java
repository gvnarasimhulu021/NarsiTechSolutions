package com.narsitech.ats.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.Instant;

@Entity
@Table(name = "email_otps")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EmailOtp {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String email;

    // "LOGIN", "REGISTER" or "RESET_PASSWORD"
    @Column(nullable = false)
    private String purpose;

    // SHA-256 hex digest of the 6-digit code (the code itself is never stored)
    @Column(name = "otp_hash", nullable = false)
    private String otpHash;

    @Column(nullable = false)
    private Boolean used = false;

    @Column(name = "failed_attempts")
    @Builder.Default
    private Integer failedAttempts = 0;

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    public void prePersist() {
        if (createdAt == null) createdAt = Instant.now();
    }
}
