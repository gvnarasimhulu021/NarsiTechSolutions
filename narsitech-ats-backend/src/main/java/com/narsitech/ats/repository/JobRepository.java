package com.narsitech.ats.repository;

import com.narsitech.ats.entity.Job;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface JobRepository extends JpaRepository<Job, Long> {
    List<Job> findByActiveTrueOrderByCreatedAtDesc();
    List<Job> findAllByOrderByCreatedAtDesc();
    long countByActiveTrue();
}
