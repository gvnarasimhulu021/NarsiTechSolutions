package com.narsitech.ats.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.*;
import java.util.stream.Collectors;

@Service
public class AtsScoringService {
    private static final Logger log = LoggerFactory.getLogger(AtsScoringService.class);

    private final String geminiApiKey;
    private final String geminiModel;
    private final RestTemplate restTemplate = new RestTemplate();
    private final ObjectMapper mapper = new ObjectMapper();

    public AtsScoringService(@Value("${app.gemini-api-key:}") String geminiApiKey,
                             @Value("${app.gemini-model:gemini-1.5-flash}") String geminiModel) {
        this.geminiApiKey = geminiApiKey;
        this.geminiModel = geminiModel;
    }

    public static class AtsResult {
        public int score;
        public List<String> matchedSkills = new ArrayList<>();
        public List<String> missingSkills = new ArrayList<>();
        public String summary;
    }

    public AtsResult evaluate(String resumeText, String jobDescription, String requiredSkills) {
        if (geminiApiKey != null && !geminiApiKey.isBlank()) {
            try {
                AtsResult r = evaluateWithGemini(resumeText, jobDescription, requiredSkills);
                if (r != null) return r;
            } catch (Exception e) {
                log.warn("Gemini evaluation failed, falling back to local scorer: {}", e.getMessage());
            }
        }
        return evaluateLocally(resumeText, jobDescription, requiredSkills);
    }

    private AtsResult evaluateWithGemini(String resumeText, String jobDescription, String requiredSkills)
            throws JsonProcessingException {
        String prompt = "You are an ATS resume screening engine. Evaluate the RESUME against the JOB DESCRIPTION and REQUIRED SKILLS. " +
                "Return ONLY a valid JSON object (no markdown, no code fences) with this exact schema: " +
                "{\"score\": <integer 0-100>, \"matchedSkills\": [\"skill1\"], \"missingSkills\": [\"skill2\"], \"summary\": \"2-3 sentence evaluation\"}. " +
                "Be strict but fair. Score 0-100 where 70+ is a strong match.\n\n" +
                "REQUIRED SKILLS: " + safe(requiredSkills) + "\n\n" +
                "JOB DESCRIPTION: " + safe(jobDescription) + "\n\n" +
                "RESUME TEXT: " + truncate(safe(resumeText), 12000);

        String url = "https://generativelanguage.googleapis.com/v1beta/models/" + geminiModel + ":generateContent?key=" + geminiApiKey;

        Map<String, Object> body = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", prompt)))),
                "generationConfig", Map.of("temperature", 0.2, "maxOutputTokens", 800)
        );

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(body, headers);

        ResponseEntity<String> response = restTemplate.postForEntity(url, entity, String.class);
        if (!response.getStatusCode().is2xxSuccessful() || response.getBody() == null) {
            throw new RuntimeException("Gemini API non-2xx response");
        }

        JsonNode root = mapper.readTree(response.getBody());
        String text = root.path("candidates").path(0).path("content").path("parts").path(0).path("text").asText("");
        text = text.trim();
        // strip possible markdown fences
        if (text.startsWith("```")) {
            text = text.replaceAll("^```[a-zA-Z]*\\s*", "").replaceAll("\\s*```$", "").trim();
        }
        // extract JSON object if surrounded by text
        int start = text.indexOf('{');
        int end = text.lastIndexOf('}');
        if (start >= 0 && end > start) text = text.substring(start, end + 1);

        JsonNode json = mapper.readTree(text);
        AtsResult r = new AtsResult();
        r.score = clamp(json.path("score").asInt(0));
        r.matchedSkills = toStringList(json.path("matchedSkills"));
        r.missingSkills = toStringList(json.path("missingSkills"));
        r.summary = json.path("summary").asText("Evaluated by Gemini AI.");
        return r;
    }

    public AtsResult evaluateLocally(String resumeText, String jobDescription, String requiredSkills) {
        String resume = safe(resumeText).toLowerCase(Locale.ROOT);
        List<String> skills = splitSkills(requiredSkills);
        List<String> matched = new ArrayList<>();
        List<String> missing = new ArrayList<>();

        for (String skill : skills) {
            if (containsSkill(resume, skill)) matched.add(skill);
            else missing.add(skill);
        }

        double skillScore = skills.isEmpty() ? 50.0 : (matched.size() * 100.0 / skills.size());

        // Keyword overlap against job description (30%)
        Set<String> jdTokens = tokens(jobDescription);
        Set<String> resumeTokens = tokens(resumeText);
        jdTokens.removeAll(STOPWORDS);
        resumeTokens.removeAll(STOPWORDS);
        Set<String> overlap = new HashSet<>(jdTokens);
        overlap.retainAll(resumeTokens);
        double keywordScore = jdTokens.isEmpty() ? 50.0 : (overlap.size() * 100.0 / jdTokens.size());
        // soften keyword score (resume won't contain every JD word)
        keywordScore = Math.min(100.0, keywordScore * 1.8);

        int finalScore = clamp((int) Math.round(skillScore * 0.7 + keywordScore * 0.3));

        AtsResult r = new AtsResult();
        r.score = finalScore;
        r.matchedSkills = matched;
        r.missingSkills = missing;
        r.summary = buildLocalSummary(finalScore, matched.size(), skills.size());
        return r;
    }

    private String buildLocalSummary(int score, int matched, int total) {
        String level = score >= 75 ? "strong" : score >= 50 ? "moderate" : "limited";
        if (total == 0) return "Local ATS evaluation: " + level + " match (score " + score + "/100) based on resume and job description keyword overlap.";
        return "Local ATS evaluation: " + level + " match (score " + score + "/100). Matched " + matched + " of " + total + " required skills.";
    }

    private boolean containsSkill(String resumeLower, String skill) {
        String s = skill.toLowerCase(Locale.ROOT).trim();
        if (s.isEmpty()) return false;
        // word-boundary-ish match; also allow symbols like c++, c#, .net, node.js
        String escaped = java.util.regex.Pattern.quote(s);
        String pattern = "(?<![a-z0-9])" + escaped + "(?![a-z0-9])";
        try {
            return java.util.regex.Pattern.compile(pattern, java.util.regex.Pattern.CASE_INSENSITIVE).matcher(resumeLower).find();
        } catch (Exception e) {
            return resumeLower.contains(s);
        }
    }

    private List<String> splitSkills(String requiredSkills) {
        if (requiredSkills == null || requiredSkills.isBlank()) return Collections.emptyList();
        return Arrays.stream(requiredSkills.split("[,\\n;|]"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .distinct()
                .collect(Collectors.toList());
    }

    private Set<String> tokens(String text) {
        if (text == null) return new HashSet<>();
        return Arrays.stream(text.toLowerCase(Locale.ROOT).split("[^a-z0-9+#.]+"))
                .filter(t -> t.length() > 2)
                .collect(Collectors.toCollection(HashSet::new));
    }

    private List<String> toStringList(JsonNode node) {
        List<String> out = new ArrayList<>();
        if (node != null && node.isArray()) {
            node.forEach(n -> { if (!n.asText().isBlank()) out.add(n.asText().trim()); });
        }
        return out;
    }

    private int clamp(int v) { return Math.max(0, Math.min(100, v)); }
    private String safe(String s) { return s == null ? "" : s; }
    private String truncate(String s, int max) { return s.length() <= max ? s : s.substring(0, max); }

    private static final Set<String> STOPWORDS = new HashSet<>(Arrays.asList(
            "the","and","for","with","you","will","are","our","have","has","this","that","from","your",
            "job","role","work","team","experience","years","year","skills","skill","ability","using",
            "including","such","must","should","good","knowledge","strong","required","requirements",
            "responsibilities","description","looking","candidate","candidates","position","join","we",
            "in","to","of","a","an","on","or","as","be","is","at","by","it","if","per","etc"
    ));
}
