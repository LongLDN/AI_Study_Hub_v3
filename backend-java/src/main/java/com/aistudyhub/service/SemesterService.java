package com.aistudyhub.service;

import com.aistudyhub.dto.response.*;
import com.aistudyhub.entity.*;
import com.aistudyhub.repository.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
@RequiredArgsConstructor
public class SemesterService {

    private final SemesterRepository semesterRepository;
    private final SubjectRepository subjectRepository;
    private final DocumentRepository documentRepository;
    private final JdbcTemplate jdbcTemplate;
    private final LibraryPlacementService placements;

    // Trước đây chỗ này có cache 5 phút tự viết tay, nhưng không có nơi nào xoá cache
    // khi môn học hoặc học kỳ thay đổi. Hậu quả: admin sửa chương trình học xong thì
    // "All Majors" vẫn trả dữ liệu cũ tới 5 phút, trong khi chọn từng ngành lại đúng
    // ngay — vì getSemestersByMajor không hề cache. Bỏ cache để hai đường đi cùng
    // đọc một nguồn; chi phí đúng bằng nhánh theo ngành vốn vẫn chạy mỗi lần chọn.

    /** Lấy danh sách (semester_id -> List<subject_id>) từ SEMESTER_SUBJECT (link phụ) */
    private Map<Integer, List<Integer>> loadLinkedSubjectIds() {
        Map<Integer, List<Integer>> result = new HashMap<>();
        jdbcTemplate.query("SELECT semester_id, subject_id FROM SEMESTER_SUBJECT", rs -> {
            result.computeIfAbsent(rs.getInt("semester_id"), k -> new ArrayList<>())
                  .add(rs.getInt("subject_id"));
        });
        return result;
    }

    /**
     * Merge linked subjects vào subjectsBySemester map.
     *
     * Chống trùng phải xét trong phạm vi TỪNG học kỳ, không phải toàn hệ thống. SUBJECT
     * chỉ mang được một semester_id nên môn dùng chung (CSI106, PRF192, MLN111...) được
     * gán cho học kỳ của một ngành, rồi nối sang các ngành khác qua SEMESTER_SUBJECT.
     * Lọc theo tập toàn cục sẽ loại đúng những môn đó — vì chúng "đã tồn tại" ở ngành
     * chủ — khiến chương trình học của ngành khác trống gần hết.
     */
    private void mergeLinkedSubjects(Map<Integer, List<Subject>> subjectsBySemester) {
        Map<Integer, List<Integer>> linkedIds = loadLinkedSubjectIds();
        Map<Integer, Subject> allSubjects = subjectRepository.findAll().stream()
                .collect(Collectors.toMap(Subject::getSubjectId, s -> s, (a, b) -> a));
        linkedIds.forEach((semId, subIds) -> {
            List<Subject> existing = subjectsBySemester.computeIfAbsent(semId, k -> new ArrayList<>());
            Set<Integer> idsInThisSemester = existing.stream()
                    .map(Subject::getSubjectId).collect(Collectors.toSet());
            subIds.stream().filter(id -> !idsInThisSemester.contains(id))
                  .map(allSubjects::get).filter(s -> s != null)
                  .forEach(existing::add);
        });
    }

    public List<SemesterResponse> getAllSemesters() {
        Map<Integer, DocumentRepository.PublicSubjectStats> publicStatsBySubject =
                documentRepository.findPublicSubjectStats().stream()
                        .collect(Collectors.toMap(
                                DocumentRepository.PublicSubjectStats::getSubjectId,
                                stats -> stats,
                                (existing, replacement) -> existing)); // Handle duplicates if any

        var semesters = semesterRepository.findAll();
        var courses = subjectRepository.findAll();
        var catalog = placements.resolve(semesters, courses);
        var byId = courses.stream().collect(Collectors.toMap(Subject::getSubjectId, s -> s));
        Map<Integer, List<Subject>> subjectsBySemester = new HashMap<>();
        for (var row : catalog.rows()) {
            int groupId = catalog.semesterIds().get(row.effective());
            subjectsBySemester.computeIfAbsent(groupId, key -> new ArrayList<>()).add(byId.get(row.subjectId()));
        }

        List<SemesterResponse> response = semesters.stream()
                .filter(sem -> subjectsBySemester.containsKey(sem.getSemesterId()))
                .map(sem -> {
            SemesterResponse res = new SemesterResponse();
            res.setSemesterId(sem.getSemesterId());
            res.setSemesterName(sem.getSemesterName());

            List<Subject> semesterSubjects = subjectsBySemester.getOrDefault(sem.getSemesterId(), List.of());
            
            List<SubjectResponse> subjects = semesterSubjects.stream().map(sub -> {
                SubjectResponse sr = new SubjectResponse();
                sr.setSubjectId(sub.getSubjectId());
                sr.setSubjectCode(sub.getSubjectCode() != null && !sub.getSubjectCode().isBlank()
                        ? sub.getSubjectCode()
                        : "SUB-" + sub.getSubjectId());
                sr.setSubjectName(sub.getSubjectName());
                sr.setDescription(sub.getDescription());

                DocumentRepository.PublicSubjectStats stats = publicStatsBySubject.get(sub.getSubjectId());
                if (stats != null) {
                    sr.setDocumentCount(stats.getDocumentCount() == null ? 0 : stats.getDocumentCount().intValue());
                    sr.setRecentDocId(stats.getRecentDocId());
                    sr.setRecentDocTitle(stats.getRecentDocTitle());
                    sr.setRecentDocName(stats.getRecentDocName());
                    sr.setRecentDocType(stats.getRecentDocType());
                    sr.setRecentDocUrl(null);
                    sr.setRecentDocUploadedAt(stats.getRecentDocUploadedAt() == null ? null : stats.getRecentDocUploadedAt().toString());
                }
                return sr;
            }).collect(Collectors.toList());

            res.setSubjects(subjects);
            return res;
        }).collect(Collectors.toList());

        return response;
    }

    public List<SemesterResponse> byIntake(Integer major, int intake, int user) {
        var catalog = getAllSemesters().stream().flatMap(s -> s.getSubjects().stream())
                .collect(Collectors.toMap(SubjectResponse::getSubjectId, s -> s));
        Map<Integer,SemesterResponse> groups = new java.util.LinkedHashMap<>();
        jdbcTemplate.query("""
                SELECT sm.semester_id, sm.semester_name, cs.elective, a.kind,
                       COALESCE(a.replacement_id,cs.subject_id) AS course_id
                FROM INTAKE i JOIN CURRICULUM_SUBJECT cs ON cs.curriculum_id=i.curriculum_id
                LEFT JOIN STUDY_ADJUSTMENT a ON a.intake_id=i.intake_id AND a.subject_id=cs.subject_id
                    AND a.user_id=? AND EXISTS(SELECT 1 FROM \"user\" u WHERE u.user_id=a.user_id AND u.intake_id=i.intake_id)
                JOIN SEMESTER sm ON sm.semester_id=COALESCE(a.semester_id,cs.semester_id)
                WHERE i.intake_id=? AND i.major_id=? ORDER BY sm.semester_id,cs.subject_id
                """, rs -> {
            int id = rs.getInt("semester_id");
            var group = groups.computeIfAbsent(id, key -> new SemesterResponse());
            group.setSemesterId(id);
            group.setSemesterName(rs.getString("semester_name"));
            if (group.getSubjects()==null) group.setSubjects(new ArrayList<>());
            var course = catalog.get(rs.getInt("course_id"));
            if (course != null) {
                course.setElective(rs.getBoolean("elective"));
                course.setAdjustment(rs.getString("kind"));
                group.getSubjects().add(course);
            }
        }, user,intake,major);
        if (groups.isEmpty()) throw new com.aistudyhub.exception.BadRequestException("Invalid intake for this major.");
        return new ArrayList<>(groups.values());
    }

    public List<SemesterResponse> getSemestersByMajor(Integer majorId) {
        if (majorId == null || majorId <= 0) {
            return getAllSemesters();
        }

        Map<Integer, DocumentRepository.PublicSubjectStats> publicStatsBySubject =
                documentRepository.findPublicSubjectStats().stream()
                        .collect(Collectors.toMap(
                                DocumentRepository.PublicSubjectStats::getSubjectId,
                                stats -> stats,
                                (existing, replacement) -> existing));

        Map<Integer, List<Subject>> subjectsBySemester = subjectRepository.findAll()
                .stream()
                .collect(Collectors.groupingBy(Subject::getSemesterId));
        mergeLinkedSubjects(subjectsBySemester);

        // Include archived versions in the major-wide library. Prefer the original
        // placement, then the earliest semester for courses added through a version.
        var coursesById = subjectsBySemester.values().stream().flatMap(List::stream)
                .collect(Collectors.toMap(Subject::getSubjectId, s -> s, (a,b) -> a));
        var versionLinks = jdbcTemplate.queryForList("""
                SELECT DISTINCT cs.subject_id,cs.semester_id FROM CURRICULUM_SUBJECT cs
                JOIN CURRICULUM c ON c.curriculum_id=cs.curriculum_id
                WHERE c.major_id=? AND c.status<>'DRAFT'
                """, majorId);

        List<Semester> filteredSemesters = semesterRepository.findAll().stream()
                .filter(sem -> sem.getMajorId() == null || sem.getMajorId().equals(majorId))
                .collect(Collectors.toList());

        var seen = new java.util.HashSet<Integer>();
        filteredSemesters.sort(java.util.Comparator.comparing(Semester::getSemesterName, LibraryPlacementService.ORDER)
                .thenComparing(Semester::getSemesterId));
        for (var sem : filteredSemesters) {
            subjectsBySemester.computeIfAbsent(sem.getSemesterId(), key -> new ArrayList<>())
                    .removeIf(course -> !seen.add(course.getSubjectId()));
        }
        for (var sem : filteredSemesters) {
            for (var link : versionLinks) {
                var course = coursesById.get(link.get("subject_id"));
                if (sem.getSemesterId().equals(link.get("semester_id")) && course != null && seen.add(course.getSubjectId()))
                    subjectsBySemester.get(sem.getSemesterId()).add(course);
            }
        }
        return filteredSemesters.stream().map(sem -> {
            SemesterResponse res = new SemesterResponse();
            res.setSemesterId(sem.getSemesterId());
            res.setSemesterName(sem.getSemesterName());

            List<Subject> semesterSubjects = subjectsBySemester.getOrDefault(sem.getSemesterId(), List.of());

            List<SubjectResponse> subjects = semesterSubjects.stream().map(sub -> {
                SubjectResponse sr = new SubjectResponse();
                sr.setSubjectId(sub.getSubjectId());
                sr.setSubjectCode(sub.getSubjectCode() != null && !sub.getSubjectCode().isBlank()
                        ? sub.getSubjectCode()
                        : "SUB-" + sub.getSubjectId());
                sr.setSubjectName(sub.getSubjectName());
                sr.setDescription(sub.getDescription());

                DocumentRepository.PublicSubjectStats stats = publicStatsBySubject.get(sub.getSubjectId());
                if (stats != null) {
                    sr.setDocumentCount(stats.getDocumentCount() == null ? 0 : stats.getDocumentCount().intValue());
                    sr.setRecentDocId(stats.getRecentDocId());
                    sr.setRecentDocTitle(stats.getRecentDocTitle());
                    sr.setRecentDocName(stats.getRecentDocName());
                    sr.setRecentDocType(stats.getRecentDocType());
                    sr.setRecentDocUrl(null);
                    sr.setRecentDocUploadedAt(stats.getRecentDocUploadedAt() == null ? null : stats.getRecentDocUploadedAt().toString());
                }
                return sr;
            }).collect(Collectors.toList());

            res.setSubjects(subjects);
            return res;
        }).collect(Collectors.toList());
    }
}
