package com.narsitech.ats.dto;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import java.time.Instant;

public class JobDtos {
    @Data
    public static class CreateJobRequest {
        @NotBlank
        private String title;
        private String location;
        private String experienceLevel;
        @NotBlank
        private String description;
        private String requiredSkills; // comma-separated
    }

    @Data
    public static class JobResponse {
        private Long id;
        private String title;
        private String location;
        private String experienceLevel;
        private String description;
        private String requiredSkills;
        private boolean active;
        private Instant createdAt;

        public JobResponse(Long id, String title, String location, String experienceLevel,
                           String description, String requiredSkills, boolean active, Instant createdAt) {
            this.id = id;
            this.title = title;
            this.location = location;
            this.experienceLevel = experienceLevel;
            this.description = description;
            this.requiredSkills = requiredSkills;
            this.active = active;
            this.createdAt = createdAt;
        }
    }
}
