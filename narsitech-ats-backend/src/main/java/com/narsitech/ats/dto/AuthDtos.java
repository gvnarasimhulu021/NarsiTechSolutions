package com.narsitech.ats.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Data;

public class AuthDtos {

    @Data
    public static class OtpRequest {
        @NotBlank
        @Email
        private String email;

        @NotBlank
        @Pattern(regexp = "LOGIN|REGISTER", message = "purpose must be LOGIN or REGISTER")
        private String purpose;
    }

    @Data
    public static class VerifyOtpRequest {
        @NotBlank
        @Email
        private String email;

        @NotBlank
        private String otp;

        @NotBlank
        @Pattern(regexp = "LOGIN|REGISTER", message = "purpose must be LOGIN or REGISTER")
        private String purpose;
    }

    @Data
    public static class RegisterRequest {
        @NotBlank
        private String fullName;
        @NotBlank
        @Email
        private String email;
        @NotBlank
        @Size(min = 6, message = "Password must be at least 6 characters")
        private String password;
        // "CANDIDATE" or "ADMIN" (defaults to CANDIDATE)
        private String role;
        // Required only when role is ADMIN
        private String adminSecretCode;
        // Short-lived token returned by POST /api/auth/verify-otp
        private String verificationToken;
    }

    @Data
    public static class LoginRequest {
        @NotBlank
        @Email
        private String email;
        @NotBlank
        private String password;
        // Short-lived token returned by POST /api/auth/verify-otp
        private String verificationToken;
    }

    @Data
    public static class ForgotPasswordRequest {
        @NotBlank
        @Email
        private String email;
    }

    @Data
    public static class ResetPasswordRequest {
        @NotBlank
        @Email
        private String email;

        @NotBlank
        private String otp;

        @NotBlank
        @Size(min = 6, message = "Password must be at least 6 characters")
        private String newPassword;
    }

    @Data
    public static class AuthResponse {
        private String token;
        private String role;
        private String fullName;
        private String email;

        public AuthResponse(String token, String role, String fullName, String email) {
            this.token = token;
            this.role = role;
            this.fullName = fullName;
            this.email = email;
        }
    }
}
