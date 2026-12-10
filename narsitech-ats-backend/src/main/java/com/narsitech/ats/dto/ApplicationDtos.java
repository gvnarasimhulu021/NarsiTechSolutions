package com.narsitech.ats.dto;

import lombok.Data;
import java.time.Instant;
import java.util.List;

public class ApplicationDtos {

    @Data
    public static class CandidateApplicationResponse {
        private Long id;
        private Long jobId;
        private String jobTitle;
        private String company;
        private String location;
        private String status;
        private Instant appliedAt;
        private Integer atsScoreHint; // null for candidates (hidden)

        public CandidateApplicationResponse(Long id, Long jobId, String jobTitle, String company,
                                            String location, String status, Instant appliedAt) {
            this.id = id;
            this.jobId = jobId;
            this.jobTitle = jobTitle;
            this.company = company;
            this.location = location;
            this.status = status;
            this.appliedAt = appliedAt;
            this.atsScoreHint = null;
        }
    }

    @Data
    public static class AdminApplicantResponse {
        private Long id;
        private Long userId;
        private String candidateName;
        private String email;
        private String phone;
        private String resumeFilename;
        private Integer atsScore;
        private List<String> matchedSkills;
        private List<String> missingSkills;
        private String evaluationSummary;
        private String status;
        private Instant appliedAt;
    }

    @Data
    public static class ApplyResponse {
        private Long applicationId;
        private String status;
        private String message;

        public ApplyResponse(Long applicationId, String status, String message) {
            this.applicationId = applicationId;
            this.status = status;
            this.message = message;
        }
    }

    @Data
    public static class ShortlistRequest {
        private String subject;
        private String message;
    }

    @Data
    public static class MessageResponse {
        private String message;
        public MessageResponse(String message) { this.message = message; }
    }
}
