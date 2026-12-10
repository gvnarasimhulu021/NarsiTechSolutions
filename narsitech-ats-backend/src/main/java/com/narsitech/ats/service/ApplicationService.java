package com.narsitech.ats.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.narsitech.ats.dto.ApplicationDtos;
import com.narsitech.ats.entity.*;
import com.narsitech.ats.repository.ApplicationRepository;
import com.narsitech.ats.repository.JobRepository;
import com.narsitech.ats.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class ApplicationService {

    private final ApplicationRepository applicationRepository;
    private final JobRepository jobRepository;
    private final UserRepository userRepository;
    private final ResumeParserService resumeParserService;
    private final AtsScoringService atsScoringService;
    private final EmailService emailService;
    private final ObjectMapper objectMapper = new ObjectMapper();

    public ApplicationService(ApplicationRepository applicationRepository,
                              JobRepository jobRepository,
                              UserRepository userRepository,
                              ResumeParserService resumeParserService,
                              AtsScoringService atsScoringService,
                              EmailService emailService) {
        this.applicationRepository = applicationRepository;
        this.jobRepository = jobRepository;
        this.userRepository = userRepository;
        this.resumeParserService = resumeParserService;
        this.atsScoringService = atsScoringService;
        this.emailService = emailService;
    }

    @Transactional
    public ApplicationDtos.ApplyResponse apply(Long jobId, String candidateEmail, String phone, MultipartFile resume) throws IOException {
        User user = userRepository.findByEmail(candidateEmail)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        Job job = jobRepository.findById(jobId)
                .orElseThrow(() -> new IllegalArgumentException("Job not found."));
        if (!job.isActive()) {
            throw new IllegalArgumentException("This job is no longer accepting applications.");
        }
        if (applicationRepository.existsByUserAndJob(user, job)) {
            throw new IllegalArgumentException("You have already applied for this job.");
        }
        if (resume == null || resume.isEmpty()) {
            throw new IllegalArgumentException("Resume file is required.");
        }

        String filename = resume.getOriginalFilename() == null ? "resume" : resume.getOriginalFilename();
        String lower = filename.toLowerCase();
        if (!(lower.endsWith(".pdf") || lower.endsWith(".docx"))) {
            throw new IllegalArgumentException("Only PDF or DOCX resumes are accepted.");
        }

        String extractedText = resumeParserService.extractText(resume);
        AtsScoringService.AtsResult result = atsScoringService.evaluate(extractedText, job.getDescription(), job.getRequiredSkills());

        Application app = Application.builder()
                .user(user)
                .job(job)
                .phone(phone == null ? "" : phone.trim())
                .resumeBytes(resume.getBytes())
                .resumeFilename(filename)
                .extractedText(extractedText)
                .atsScore(result.score)
                .matchedSkills(toJson(result.matchedSkills))
                .missingSkills(toJson(result.missingSkills))
                .evaluationSummary(result.summary)
                .status(ApplicationStatus.APPLIED)
                .build();
        app = applicationRepository.save(app);

        return new ApplicationDtos.ApplyResponse(app.getId(), app.getStatus().name(),
                "Application submitted successfully. Your resume has been evaluated.");
    }

    @Transactional(readOnly = true)
    public List<ApplicationDtos.CandidateApplicationResponse> getCandidateApplications(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new IllegalArgumentException("User not found."));
        return applicationRepository.findByUserOrderByAppliedAtDesc(user).stream()
                .map(a -> new ApplicationDtos.CandidateApplicationResponse(
                        a.getId(),
                        a.getJob().getId(),
                        a.getJob().getTitle(),
                        "NarsiTech Solutions",
                        a.getJob().getLocation(),
                        a.getStatus().name(),
                        a.getAppliedAt()
                ))
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<ApplicationDtos.AdminApplicantResponse> getApplicantsForJob(Long jobId) {
        jobRepository.findById(jobId).orElseThrow(() -> new IllegalArgumentException("Job not found."));
        return applicationRepository.findByJobIdWithUserOrderByScoreDesc(jobId).stream()
                .map(this::toAdminDto)
                .collect(Collectors.toList());
    }

    public static class ResumeFile {
        public final String filename;
        public final byte[] bytes;
        public ResumeFile(String filename, byte[] bytes) {
            this.filename = filename;
            this.bytes = bytes;
        }
    }

    @Transactional(readOnly = true)
    public ResumeFile getApplicationResume(Long appId) {
        Application app = applicationRepository.findById(appId)
                .orElseThrow(() -> new IllegalArgumentException("Application not found."));
        // access bytes within transaction (LOB/lazy-safe)
        byte[] bytes = app.getResumeBytes();
        String filename = app.getResumeFilename();
        return new ResumeFile(filename, bytes);
    }

    @Transactional
    public ApplicationDtos.MessageResponse shortlist(Long appId, ApplicationDtos.ShortlistRequest req) {
        Application app = applicationRepository.findByIdWithUserAndJob(appId)
                .orElseThrow(() -> new IllegalArgumentException("Application not found."));

        app.setStatus(ApplicationStatus.SHORTLISTED);
        applicationRepository.save(app);

        String subject = (req.getSubject() == null || req.getSubject().isBlank())
                ? "You're Shortlisted - " + app.getJob().getTitle() + " at NarsiTech Solutions"
                : req.getSubject().trim();

        String defaultBody = "Hi " + app.getUser().getFullName() + ",\n\n" +
                "Congratulations! You have been shortlisted for the role of " + app.getJob().getTitle() +
                " at NarsiTech Solutions.\n\n" +
                "Our team was impressed with your profile and would like to move forward with the next steps. " +
                "We will reach out to you shortly with further details.\n\n" +
                "Best regards,\n" +
                "NarsiTech Solutions\n" +
                "Your Career Partner & Friend of Job";

        String body = (req.getMessage() == null || req.getMessage().isBlank()) ? defaultBody : req.getMessage().trim();

        boolean emailSent = emailService.sendShortlistEmail(app.getUser().getEmail(), subject, body);
        if (emailSent) {
            return new ApplicationDtos.MessageResponse("Candidate shortlisted and email sent to " + app.getUser().getEmail() + ".");
        }
        // Status is already updated; report email issue clearly without failing the request.
        return new ApplicationDtos.MessageResponse("Candidate shortlisted, but invitation email could not be sent. Please check mail/Brevo configuration.");
    }

    @Transactional
    public ApplicationDtos.MessageResponse updateStatus(Long appId, String statusValue) {
        Application app = applicationRepository.findById(appId)
                .orElseThrow(() -> new IllegalArgumentException("Application not found."));
        ApplicationStatus status;
        try {
            status = ApplicationStatus.valueOf(statusValue == null ? "" : statusValue.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Status must be APPLIED, SHORTLISTED, or REJECTED.");
        }
        app.setStatus(status);
        applicationRepository.save(app);
        return new ApplicationDtos.MessageResponse("Applicant status updated to " + status.name() + ".");
    }

    private ApplicationDtos.AdminApplicantResponse toAdminDto(Application a) {
        ApplicationDtos.AdminApplicantResponse dto = new ApplicationDtos.AdminApplicantResponse();
        dto.setId(a.getId());
        dto.setUserId(a.getUser().getId());
        dto.setCandidateName(a.getUser().getFullName());
        dto.setEmail(a.getUser().getEmail());
        dto.setPhone(a.getPhone());
        dto.setResumeFilename(a.getResumeFilename());
        dto.setAtsScore(a.getAtsScore());
        dto.setMatchedSkills(fromJson(a.getMatchedSkills()));
        dto.setMissingSkills(fromJson(a.getMissingSkills()));
        dto.setEvaluationSummary(a.getEvaluationSummary());
        dto.setStatus(a.getStatus().name());
        dto.setAppliedAt(a.getAppliedAt());
        return dto;
    }

    private String toJson(List<String> list) {
        try {
            return objectMapper.writeValueAsString(list == null ? List.of() : list);
        } catch (JsonProcessingException e) {
            return "[]";
        }
    }

    private List<String> fromJson(String json) {
        if (json == null || json.isBlank()) return List.of();
        try {
            return objectMapper.readValue(json, objectMapper.getTypeFactory().constructCollectionType(List.class, String.class));
        } catch (Exception e) {
            // fallback: comma-separated
            return List.of(json.split(","));
        }
    }
}
