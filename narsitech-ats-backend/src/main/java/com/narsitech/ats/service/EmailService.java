package com.narsitech.ats.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

/**
 * Sends transactional emails (e.g. shortlist invitations) through the configured
 * JavaMailSender (Brevo SMTP).
 */
@Service
public class EmailService {
    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final String fromAddress;

    public EmailService(JavaMailSender mailSender,
                        @Value("${app.mail.from:}") String fromAddress) {
        this.mailSender = mailSender;
        this.fromAddress = fromAddress == null ? "" : fromAddress.trim();
    }

    /**
     * Sends a shortlist/invitation email via Brevo SMTP.
     * @return true when email was sent, false when sending failed or was not configured.
     */
    public boolean sendShortlistEmail(String to, String subject, String body) {
        try {
            if (fromAddress.isBlank()) {
                throw new IllegalStateException("MAIL_FROM is not configured.");
            }
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(fromAddress);
            message.setTo(to);
            message.setSubject(subject);
            message.setText(body);
            mailSender.send(message);
            log.info("Shortlist email sent via Brevo SMTP to {}", to);
            return true;
        } catch (Exception e) {
            // Don't fail the shortlist action if mail isn't configured; log and continue.
            // Note: never log mail credentials (Brevo SMTP key) here.
            log.error("Failed to send shortlist email to {} (Brevo SMTP error)", to);
            return false;
        }
    }
}
