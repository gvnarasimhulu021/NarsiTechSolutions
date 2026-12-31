package com.narsitech.ats.repository;

import com.narsitech.ats.entity.EmailOtp;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface EmailOtpRepository extends JpaRepository<EmailOtp, Long> {

    /** All unused (not yet consumed) OTP records for the given email. */
    List<EmailOtp> findByEmailAndUsedFalse(String email);

    /** All OTP records (used or not) for the given email and purpose. */
    List<EmailOtp> findByEmailAndPurpose(String email, String purpose);

    /** All unused (not yet consumed) OTP records for the given email and purpose. */
    List<EmailOtp> findByEmailAndPurposeAndUsedFalse(String email, String purpose);

    /** Remove expired OTP records for the given email. */
    void deleteByEmailAndExpiresAtBefore(String email, Instant cutoff);

    /** Remove consumed OTP records for the given email and purpose (password reset cleanup). */
    void deleteByEmailAndPurposeAndUsedTrue(String email, String purpose);

    /** Remove all OTP records for the given email (used when deleting an account). */
    void deleteByEmail(String email);
}
