package com.narsitech.ats.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/**
 * Sends transactional emails (shortlist invitations) via Brevo's HTTPS REST API.
 * Uses the same endpoint and BREVO_API_KEY as OtpService so outbound SMTP is never required.
 */
@Service
public class EmailService {
    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private static final String BREVO_EMAIL_API_URL = "https://api.brevo.com/v3/smtp/email";
    private static final HttpClient HTTP_CLIENT = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(15))
            .build();
    private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();

    private final String fromAddress;
    private final String brevoApiKey;

    public EmailService(@Value("${app.mail.from:}") String fromAddress,
                        @Value("${app.brevo.api-key:}") String brevoApiKey) {
        this.fromAddress = fromAddress == null ? "" : fromAddress.trim();
        this.brevoApiKey = brevoApiKey == null ? "" : brevoApiKey.trim();
    }

    /**
     * Sends a shortlist/invitation email via Brevo HTTPS API.
     * Throws IllegalStateException (with the HTTP status and response body) on failure
     * so the caller can return a real HTTP error instead of falsely reporting success.
     */
    public void sendShortlistEmail(String to, String subject, String body) {
        if (brevoApiKey.isBlank()) {
            throw new IllegalStateException("BREVO_API_KEY is not configured.");
        }
        if (fromAddress.isBlank()) {
            throw new IllegalStateException("MAIL_FROM is not configured.");
        }

        Map<String, Object> payload = Map.of(
                "sender", Map.of("name", "NarsiTech ATS", "email", fromAddress),
                "to", List.of(Map.of("email", to)),
                "subject", subject,
                "textContent", body
        );

        try {
            String json = OBJECT_MAPPER.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(BREVO_EMAIL_API_URL))
                    .timeout(Duration.ofSeconds(30))
                    .header("api-key", brevoApiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = HTTP_CLIENT.send(request, HttpResponse.BodyHandlers.ofString());
            int status = response.statusCode();
            String responseBody = response.body() == null ? "" : response.body().trim();
            if (status < 200 || status >= 300) {
                log.error("Brevo API returned non-2xx for shortlist email to {}: HTTP {} - {}", to, status, responseBody);
                throw new IllegalStateException("Brevo API returned HTTP " + status + ": " + responseBody);
            }
            log.info("Shortlist email sent via Brevo API to {} (HTTP {})", to, status);
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            log.error("Brevo API failed to send shortlist email to {}: {}", to, e.getMessage());
            throw new IllegalStateException("Failed to send shortlist email via Brevo API: "
                    + (e.getMessage() == null ? "unknown error" : e.getMessage()));
        }
    }
}
