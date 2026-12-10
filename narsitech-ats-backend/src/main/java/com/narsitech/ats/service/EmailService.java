package com.narsitech.ats.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class EmailService {
    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final RestTemplate restTemplate = new RestTemplate();
    private final String from;
    private final String brevoApiKey;

    public EmailService(JavaMailSender mailSender,
                        @Value("${app.mail.from:${spring.mail.username:venkatanarasimhulu021@gmail.com}}") String from,
                        @Value("${app.brevo.api-key:}") String brevoApiKey) {
        this.mailSender = mailSender;
        this.from = from;
        this.brevoApiKey = brevoApiKey == null ? "" : brevoApiKey.trim();
    }

    /**
     * Sends a shortlist/invitation email.
     * @return true when email was sent, false when sending failed or was not configured.
     */
    public boolean sendShortlistEmail(String to, String subject, String body) {
        try {
            if (!brevoApiKey.isBlank()) {
                sendViaBrevo(to, subject, body);
                log.info("Shortlist email sent via Brevo to {}", to);
                return true;
            }
            sendViaSmtp(to, subject, body);
            log.info("Shortlist email sent via SMTP to {}", to);
            return true;
        } catch (Exception e) {
            // Don't fail the shortlist action if mail isn't configured; log and continue.
            log.error("Failed to send shortlist email to {}: {}", to, e.getMessage());
            return false;
        }
    }

    private void sendViaBrevo(String to, String subject, String body) {
        String url = "https://api.brevo.com/v3/smtp/email";

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.setAccept(List.of(MediaType.APPLICATION_JSON));
        headers.set("api-key", brevoApiKey);

        Map<String, Object> payload = new HashMap<>();
        payload.put("sender", Map.of("name", "NarsiTech Solutions", "email", from));
        payload.put("to", List.of(Map.of("email", to)));
        payload.put("subject", subject);
        payload.put("textContent", body);

        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);
        ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);
        if (!response.getStatusCode().is2xxSuccessful()) {
            throw new RuntimeException("Brevo API returned " + response.getStatusCode());
        }
    }

    private void sendViaSmtp(String to, String subject, String body) {
        SimpleMailMessage msg = new SimpleMailMessage();
        msg.setFrom(from);
        msg.setTo(to);
        msg.setSubject(subject);
        msg.setText(body);
        mailSender.send(msg);
    }
}
