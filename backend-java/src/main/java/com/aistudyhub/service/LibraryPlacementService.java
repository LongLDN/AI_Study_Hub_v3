package com.aistudyhub.service;

import com.aistudyhub.entity.Semester;
import com.aistudyhub.entity.Subject;
import com.aistudyhub.exception.BadRequestException;
import com.aistudyhub.repository.SemesterRepository;
import com.aistudyhub.repository.SubjectRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class LibraryPlacementService {
    private final JdbcTemplate jdbc;
    private final SemesterRepository semesters;
    private final SubjectRepository subjects;

    public record Placement(int subjectId, String code, String name, Map<String,Integer> votes,
                            String automatic, String manual, String effective) {}
    public record Catalog(Map<String,Integer> semesterIds, List<Placement> rows) {}

    private static final Pattern NUMBER = Pattern.compile("\\d+");
    private static int number(String name) {
        var match = NUMBER.matcher(name);
        if (match.find()) {
            try { return Integer.parseInt(match.group()); }
            catch (NumberFormatException ignored) { /* Sort arbitrary labels last. */ }
        }
        return Integer.MAX_VALUE;
    }

    static final Comparator<String> ORDER = Comparator
            .comparingInt(LibraryPlacementService::number).thenComparing(Comparator.naturalOrder());

    // The same major can link a course through both SUBJECT and SEMESTER_SUBJECT.
    private static void vote(Map<String,Set<Integer>> counts, Semester semester) {
        if (semester == null) return;
        var majors = counts.computeIfAbsent(semester.getSemesterName(), key -> new HashSet<>());
        if (semester.getMajorId() != null) majors.add(semester.getMajorId());
    }

    public Catalog catalog() {
        return resolve(semesters.findAll(), subjects.findAll());
    }

    public Catalog resolve(List<Semester> allSemesters, List<Subject> courses) {
        Map<Integer,Semester> byId = new HashMap<>();
        Map<String,Integer> groups = new TreeMap<>(ORDER);
        for (var semester : allSemesters) {
            byId.put(semester.getSemesterId(), semester);
            groups.merge(semester.getSemesterName(), semester.getSemesterId(), Math::min);
        }
        Map<Integer,Map<String,Set<Integer>>> counts = new HashMap<>();
        for (var course : courses) {
            Map<String,Set<Integer>> votes = new TreeMap<>(ORDER);
            vote(votes, byId.get(course.getSemesterId()));
            counts.put(course.getSubjectId(), votes);
        }
        jdbc.query("SELECT subject_id, semester_id FROM SEMESTER_SUBJECT", rs -> {
            var votes = counts.get(rs.getInt(1));
            if (votes != null) vote(votes, byId.get(rs.getInt(2)));
        });
        jdbc.query("""
                SELECT cs.subject_id, cs.semester_id FROM CURRICULUM_SUBJECT cs
                JOIN CURRICULUM c ON c.curriculum_id = cs.curriculum_id
                WHERE c.status <> 'DRAFT'
                """, rs -> {
            var votes = counts.get(rs.getInt(1));
            if (votes != null) vote(votes, byId.get(rs.getInt(2)));
        });
        Map<Integer,String> overrides = new HashMap<>();
        jdbc.query("SELECT subject_id, semester_name FROM LIBRARY_PLACEMENT", rs -> {
            overrides.put(rs.getInt(1), rs.getString(2));
        });

        List<Placement> rows = new ArrayList<>();
        for (var course : courses) {
            int id = course.getSubjectId();
            Map<String,Integer> votes = new LinkedHashMap<>();
            String automatic = null;
            int best = -1;
            // Ordered by semester number, so equal counts keep the earliest.
            for (var entry : counts.get(id).entrySet()) {
                int count = entry.getValue().size();
                votes.put(entry.getKey(), count);
                if (count > best) {
                    best = count;
                    automatic = entry.getKey();
                }
            }
            String manual = overrides.get(id);
            String effective = manual != null && groups.containsKey(manual) ? manual : automatic;
            String code = course.getSubjectCode();
            if (code == null || code.isBlank()) code = "SUB-" + id;
            if (effective != null) rows.add(new Placement(id, code,
                    course.getSubjectName(), votes, automatic, manual, effective));
        }
        rows.sort(Comparator.comparing(Placement::code, String.CASE_INSENSITIVE_ORDER));
        return new Catalog(groups, rows);
    }

    @Transactional
    public void configure(int subjectId, String semesterName) {
        if (!subjects.existsById(subjectId)) throw new BadRequestException("Unknown course.");
        if (semesterName == null) {
            jdbc.update("DELETE FROM LIBRARY_PLACEMENT WHERE subject_id = ?", subjectId);
            return;
        }
        if (semesters.findAll().stream().noneMatch(s -> semesterName.equals(s.getSemesterName())))
            throw new BadRequestException("Unknown semester. Refresh the list.");
        jdbc.update("""
                INSERT INTO library_placement(subject_id, semester_name) VALUES (?, ?)
                ON CONFLICT (subject_id) DO UPDATE SET semester_name=excluded.semester_name
                """, subjectId, semesterName);
    }
}
