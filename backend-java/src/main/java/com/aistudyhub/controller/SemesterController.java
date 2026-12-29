package com.aistudyhub.controller;

import com.aistudyhub.dto.response.SemesterResponse;
import com.aistudyhub.service.SemesterService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/semesters")
@RequiredArgsConstructor
public class SemesterController {
    private final SemesterService semesterService;
    private final com.aistudyhub.security.CurrentUser currentUser;

    @GetMapping
    public ResponseEntity<List<SemesterResponse>> getAll(@RequestParam(required = false) Integer majorId,
            @RequestParam(required = false) Integer intakeId) {
        if (intakeId != null) {
            return ResponseEntity.ok(semesterService.byIntake(majorId,intakeId,currentUser.id()));
        }
        if (majorId != null && majorId > 0) {
            return ResponseEntity.ok(semesterService.getSemestersByMajor(majorId));
        }
        return ResponseEntity.ok(semesterService.getAllSemesters());
    }
}
