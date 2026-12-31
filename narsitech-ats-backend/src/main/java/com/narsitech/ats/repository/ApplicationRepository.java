package com.narsitech.ats.repository;

import com.narsitech.ats.entity.Application;
import com.narsitech.ats.entity.ApplicationStatus;
import com.narsitech.ats.entity.Job;
import com.narsitech.ats.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;

public interface ApplicationRepository extends JpaRepository<Application, Long> {
    boolean existsByUserAndJob(User user, Job job);
    boolean existsByJobId(Long jobId);
    List<Application> findByUserOrderByAppliedAtDesc(User user);
    List<Application> findByUserId(Long userId);
    long countByStatus(ApplicationStatus status);

    @Query("SELECT a FROM Application a JOIN FETCH a.user JOIN FETCH a.job WHERE a.job.id = :jobId ORDER BY a.atsScore DESC NULLS LAST, a.appliedAt DESC")
    List<Application> findByJobIdWithUserOrderByScoreDesc(Long jobId);

    @Query("SELECT a FROM Application a JOIN FETCH a.user JOIN FETCH a.job WHERE a.id = :id")
    Optional<Application> findByIdWithUserAndJob(Long id);
}
