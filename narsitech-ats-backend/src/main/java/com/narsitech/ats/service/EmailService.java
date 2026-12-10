package com.narsitech.ats.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

@Service
public class EmailService {
    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;
    private final String scriptUrl;
    private final String scriptSecret;

    public EmailService(
            @Value("${app.gmail.script-url}") String scriptUrl,
            @Value("${app.gmail.script-secret}") String scriptSecret) {
        this.scriptUrl = scriptUrl == null ? "" : scriptUrl.trim();
        this.scriptSecret = scriptSecret == null ? "" : scriptSecret.trim();
        this.objectMapper = new ObjectMapper();
        this.httpClient = HttpClient.newBuilder()
                .followRedirects(HttpClient.Redirect.NORMAL)
                .connectTimeout(Duration.ofSeconds(15))
                .build();
    }

    /**
     * Sends a shortlist/invitation email.
     * @return true when email was sent, false when sending failed or was not configured.
     */
    public boolean sendShortlistEmail(String to, String subject, String body) {
        try {
            sendViaGmailScript(to, subject, body);
            log.info("Shortlist email sent via Gmail script to {}", to);
            return true;
        } catch (Exception e) {
            // Don't fail the shortlist action if mail isn't configured; log and continue.
            log.error("Failed to send shortlist email to {}: {}", to, e.getMessage());
            return false;
        }
    }

    private void sendViaGmailScript(String to, String subject, String body) throws Exception {
        if (scriptUrl.isBlank()) {
            throw new RuntimeException("GMAIL_SCRIPT_URL is not configured");
        }

        Map<String, String> payload = Map.of(
                "secret", scriptSecret,
                "to", to,
                "subject", subject,
                "body", body
        );
        String json = objectMapper.writeValueAsString(payload);

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(scriptUrl))
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        String responseBody = response.body() == null ? "" : response.body().trim();

        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            throw new RuntimeException("Gmail script HTTP " + response.statusCode() + ": " + responseBody);
        }

        JsonNode node;
        try {
            node = objectMapper.readTree(responseBody);
        } catch (Exception e) {
            throw new RuntimeException("Gmail script returned invalid JSON: " + responseBody);
        }

        boolean success = node.has("success") && node.get("success").asBoolean(false);
        if (!success) {
            String error = node.has("error") ? node.get("error").asText() : responseBody;
            throw new RuntimeException("Gmail script send failed: " + error);
        }
    }
}
