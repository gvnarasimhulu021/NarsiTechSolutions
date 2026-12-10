package com.narsitech.ats.controller;

import com.narsitech.ats.dto.JobDtos;
import com.narsitech.ats.entity.ApplicationStatus;
import com.narsitech.ats.entity.Job;
import com.narsitech.ats.repository.ApplicationRepository;
import com.narsitech.ats.repository.JobRepository;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
public class JobController {

    private final JobRepository jobRepository;
    private final ApplicationRepository applicationRepository;

    public JobController(JobRepository jobRepository, ApplicationRepository applicationRepository) {
        this.jobRepository = jobRepository;
        this.applicationRepository = applicationRepository;
    }

    @GetMapping("/api/jobs")
    public List<JobDtos.JobResponse> listOpenJobs() {
        return jobRepository.findByActiveTrueOrderByCreatedAtDesc()
                .stream().map(this::toDto).collect(Collectors.toList());
    }

    @GetMapping("/api/admin/jobs")
    public List<JobDtos.JobResponse> listAllJobs() {
        return jobRepository.findAllByOrderByCreatedAtDesc()
                .stream().map(this::toDto).collect(Collectors.toList());
    }

    @GetMapping("/api/admin/dashboard/stats")
    public Map<String, Long> dashboardStats() {
        return Map.of(
                "totalJobs", jobRepository.count(),
                "activeJobs", jobRepository.countByActiveTrue(),
                "totalApplicants", applicationRepository.count(),
                "awaitingReview", applicationRepository.countByStatus(ApplicationStatus.APPLIED),
                "shortlisted", applicationRepository.countByStatus(ApplicationStatus.SHORTLISTED)
        );
    }

    @PostMapping("/api/admin/jobs")
    public ResponseEntity<JobDtos.JobResponse> createJob(@Valid @RequestBody JobDtos.CreateJobRequest req) {
        Job job = fromRequest(req);
        job = jobRepository.save(job);
        return ResponseEntity.ok(toDto(job));
    }

    @PutMapping("/api/admin/jobs/{id}")
    public ResponseEntity<?> updateJob(@PathVariable Long id, @Valid @RequestBody JobDtos.CreateJobRequest req) {
        return jobRepository.findById(id).map(job -> {
            copyRequest(req, job);
            return ResponseEntity.ok(toDto(jobRepository.save(job)));
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/api/admin/jobs/{id}")
    public ResponseEntity<?> deleteJob(@PathVariable Long id) {
        return jobRepository.findById(id).map(job -> {
            if (applicationRepository.existsByJobId(id)) {
                return ResponseEntity.status(409).body(Map.of("message",
                        "This job has applications and cannot be deleted. Close it instead to preserve applicant records."));
            }
            jobRepository.delete(job);
            return ResponseEntity.noContent().build();
        }).orElse(ResponseEntity.notFound().build());
    }

    @PatchMapping("/api/admin/jobs/{id}/toggle")
    public ResponseEntity<?> toggleJob(@PathVariable Long id) {
        return jobRepository.findById(id).map(job -> {
            job.setActive(!job.isActive());
            job.setOpen(job.isActive());
            jobRepository.save(job);
            return ResponseEntity.ok(toDto(job));
        }).orElse(ResponseEntity.notFound().build());
    }

    @GetMapping("/api/jobs/{id}")
    public ResponseEntity<?> getJob(@PathVariable Long id) {
        return jobRepository.findById(id)
                .map(j -> ResponseEntity.ok(toDto(j)))
                .orElse(ResponseEntity.notFound().build());
    }

    private JobDtos.JobResponse toDto(Job j) {
        return new JobDtos.JobResponse(j.getId(), j.getTitle(), j.getLocation(), j.getExperienceLevel(),
                j.getDescription(), j.getRequiredSkills(), j.isActive(), j.getCreatedAt());
    }

    private Job fromRequest(JobDtos.CreateJobRequest req) {
        Job job = Job.builder().company("NarsiTech Solutions").active(true).open(true).build();
        copyRequest(req, job);
        return job;
    }

    private void copyRequest(JobDtos.CreateJobRequest req, Job job) {
        job.setTitle(req.getTitle().trim());
        job.setLocation(req.getLocation() == null ? "" : req.getLocation().trim());
        job.setExperienceLevel(req.getExperienceLevel() == null ? "" : req.getExperienceLevel().trim());
        job.setDescription(req.getDescription().trim());
        job.setRequiredSkills(req.getRequiredSkills() == null ? "" : req.getRequiredSkills().trim());
        if (job.getCompany() == null || job.getCompany().isBlank()) job.setCompany("NarsiTech Solutions");
    }
}
