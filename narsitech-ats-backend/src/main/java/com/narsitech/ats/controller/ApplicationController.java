package com.narsitech.ats.controller;

import com.narsitech.ats.dto.ApplicationDtos;
import com.narsitech.ats.entity.Application;
import com.narsitech.ats.service.ApplicationService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
public class ApplicationController {

    private final ApplicationService applicationService;

    public ApplicationController(ApplicationService applicationService) {
        this.applicationService = applicationService;
    }

    @PostMapping(value = "/api/jobs/{jobId}/apply", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> apply(@PathVariable Long jobId,
                                   @RequestParam(value = "phone", required = false) String phone,
                                   @RequestParam("resume") MultipartFile resume,
                                   Authentication authentication) {
        try {
            String email = authentication.getName();
            ApplicationDtos.ApplyResponse resp = applicationService.apply(jobId, email, phone, resume);
            return ResponseEntity.ok(resp);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.internalServerError().body(Map.of("message", "Failed to process application: " + e.getMessage()));
        }
    }

    @GetMapping("/api/candidate/applications")
    public ResponseEntity<?> myApplications(Authentication authentication) {
        try {
            return ResponseEntity.ok(applicationService.getCandidateApplications(authentication.getName()));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/api/admin/jobs/{jobId}/applicants")
    public ResponseEntity<?> applicants(@PathVariable Long jobId) {
        try {
            return ResponseEntity.ok(applicationService.getApplicantsForJob(jobId));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/api/admin/applications/{appId}/resume")
    public ResponseEntity<?> downloadResume(@PathVariable Long appId) {
        try {
            ApplicationService.ResumeFile file = applicationService.getApplicationResume(appId);
            if (file.bytes == null) {
                return ResponseEntity.notFound().build();
            }
            String filename = file.filename == null ? "resume" : file.filename;
            String lower = filename.toLowerCase();
            MediaType mediaType = lower.endsWith(".pdf")
                    ? MediaType.APPLICATION_PDF
                    : MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document");

            return ResponseEntity.ok()
                    .contentType(mediaType)
                    .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + filename.replace("\"", "") + "\"")
                    .body(file.bytes);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.status(404).body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/api/admin/applications/{appId}/shortlist")
    public ResponseEntity<?> shortlist(@PathVariable Long appId,
                                       @RequestBody(required = false) ApplicationDtos.ShortlistRequest request) {
        try {
            ApplicationDtos.ShortlistRequest req = request == null ? new ApplicationDtos.ShortlistRequest() : request;
            return ResponseEntity.ok(applicationService.shortlist(appId, req));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        } catch (IllegalStateException e) {
            return ResponseEntity.status(502).body(Map.of("message", e.getMessage()));
        }
    }

    @PatchMapping("/api/admin/applications/{appId}/status")
    public ResponseEntity<?> updateStatus(@PathVariable Long appId,
                                          @RequestBody(required = false) Map<String, String> request) {
        try {
            String status = request == null ? null : request.get("status");
            return ResponseEntity.ok(applicationService.updateStatus(appId, status));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
