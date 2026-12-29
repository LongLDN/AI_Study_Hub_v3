package com.aistudyhub.controller;

import com.aistudyhub.exception.BadRequestException;
import com.aistudyhub.security.CurrentUser;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api")
@RequiredArgsConstructor
public class CurriculumController {
    private final JdbcTemplate db;
    private final CurrentUser currentUser;

    private static final String INTAKES = """
            SELECT i.intake_id AS id, i.cohort, i.entry_year AS \"entryYear\", i.season,
                   c.curriculum_id AS \"curriculumId\", c.title, c.status %s
            FROM INTAKE i JOIN CURRICULUM c ON c.curriculum_id=i.curriculum_id
            WHERE i.major_id=? ORDER BY i.entry_year DESC, i.cohort,
                CASE i.season WHEN 'Spring' THEN 1 WHEN 'Summer' THEN 2 ELSE 3 END
            """;

    private void require(boolean ok, String message) {
        if (!ok) throw new BadRequestException(message);
    }

    private boolean exists(String sql, Object... args) {
        return db.queryForObject("SELECT COUNT(*) FROM " + sql, Integer.class, args) > 0;
    }

    private static final String INTAKE_TERMS = """
            SELECT DISTINCT i.intake_id AS \"intakeId\", s.semester_id AS id, s.semester_name AS name
            FROM INTAKE i JOIN CURRICULUM c ON c.curriculum_id=i.curriculum_id
            JOIN CURRICULUM_SUBJECT cs ON cs.curriculum_id=c.curriculum_id
            JOIN SEMESTER s ON s.semester_id=cs.semester_id
            """;

    @GetMapping("/registration/intakes")
    public Object registrationIntakes() {
        var rows = db.queryForList("""
            SELECT i.intake_id AS id, m.major_name AS \"majorName\", i.cohort,
                   i.season, i.entry_year AS \"entryYear\"
            FROM INTAKE i JOIN MAJOR m ON m.major_id=i.major_id
            JOIN CURRICULUM c ON c.curriculum_id=i.curriculum_id
            WHERE c.status='PUBLISHED'
            ORDER BY m.major_name, i.entry_year DESC, i.cohort,
                CASE i.season WHEN 'Spring' THEN 1 WHEN 'Summer' THEN 2 ELSE 3 END
            """);
        return Map.of("intakes", rows, "terms", db.queryForList(INTAKE_TERMS + " WHERE c.status='PUBLISHED'"));
    }

    @GetMapping("/curricula/{major}")
    public Object options(@PathVariable int major) {
        var result = new HashMap<String,Object>();
        result.put("intakes", db.queryForList(INTAKES.formatted(""), major));
        result.put("terms", db.queryForList(INTAKE_TERMS + " WHERE i.major_id=?", major));
        result.put("currentSemesterId", db.queryForObject("""
                SELECT CASE WHEN major_id=? THEN current_semester_id END FROM \"user\" WHERE user_id=?
                """, Integer.class, major, currentUser.id()));
        result.put("selected", db.queryForObject("""
                SELECT CASE WHEN major_id=? THEN intake_id END FROM \"user\" WHERE user_id=?
                """, Integer.class, major, currentUser.id()));
        return result;
    }

    @GetMapping("/admin/curricula/{major}")
    public Object workspace(@PathVariable int major) {
        return Map.of(
            "intakes", db.queryForList(INTAKES.formatted("""
                    , EXISTS (SELECT 1 FROM study_adjustment a WHERE a.intake_id=i.intake_id) AS "hasPlans"
                    """), major),
            "versions", db.queryForList("""
                SELECT curriculum_id AS id,title,status,pending_cohort AS cohort,
                       pending_season AS season,pending_year AS \"entryYear\" FROM CURRICULUM
                WHERE major_id=? ORDER BY curriculum_id DESC
                """, major),
            "courses", db.queryForList("""
                SELECT subject_id AS id,subject_code AS code,subject_name AS name
                FROM SUBJECT ORDER BY subject_code
                """),
            "terms", db.queryForList("""
                SELECT semester_id AS id,semester_name AS name FROM SEMESTER
                WHERE major_id=? ORDER BY semester_id
                """, major),
            "items", db.queryForList("""
                SELECT cs.curriculum_id AS version,cs.subject_id AS \"subjectId\",
                       cs.semester_id AS \"semesterId\",cs.elective
                FROM CURRICULUM_SUBJECT cs JOIN CURRICULUM c ON c.curriculum_id=cs.curriculum_id
                WHERE c.major_id=?
                """, major),
            "template", db.queryForList("""
                SELECT x.subject_id AS \"subjectId\", MIN(x.semester_id) AS \"semesterId\"
                FROM (SELECT subject_id,semester_id FROM SUBJECT UNION
                      SELECT subject_id,semester_id FROM SEMESTER_SUBJECT) x
                JOIN SEMESTER s ON s.semester_id=x.semester_id
                WHERE s.major_id=? GROUP BY x.subject_id
                """, major),
            "students", db.queryForList("""
                SELECT user_id AS id,full_name AS name,email,intake_id AS \"intakeId\",
                       current_semester_id AS \"currentSemesterId\"
                FROM \"user\" WHERE major_id=? AND role_id=1 ORDER BY full_name
                """, major),
            "adjustments", db.queryForList("""
                SELECT a.user_id AS \"userId\",a.subject_id AS \"subjectId\",a.kind,
                       a.semester_id AS \"semesterId\",a.replacement_id AS \"replacementId\"
                FROM STUDY_ADJUSTMENT a JOIN \"user\" u ON u.user_id=a.user_id AND u.intake_id=a.intake_id
                WHERE u.major_id=?
                """, major));
    }

    public record Item(Integer subjectId, int semesterId, boolean elective, String code, String name, String description) {}

    private int resolveCourse(Item item, int semester) {
        if (item.subjectId() != null && item.code() == null) {
            require(exists("SUBJECT WHERE subject_id=?", item.subjectId()), "Course no longer exists.");
            return item.subjectId();
        }
        String code = item.code() == null ? "" : item.code().strip().toUpperCase(Locale.ROOT);
        require(!code.isBlank() && code.length() <= 50, "Invalid course code.");
        var ids = db.queryForList("""
            SELECT subject_id FROM SUBJECT
            WHERE UPPER(LTRIM(RTRIM(subject_code)))=?
            """, Integer.class, code);
        if (item.subjectId() != null) {
            require(ids.size()==1 && ids.get(0).equals(item.subjectId()), "Course code changed. Reload and review the file.");
            require(item.name()!=null && exists("SUBJECT WHERE subject_id=? AND subject_name=?",item.subjectId(),item.name()),
                    "Course name changed. Reload and review the file.");
            return item.subjectId();
        }
        require(ids.isEmpty(),  "Course code " + code + " already exists. Reload and review the file.");
        require(item.name()!=null && !item.name().isBlank() && item.name().strip().length()<=255,
                "New courses require a name of up to 255 characters.");
        String description = item.description() == null ? "" : item.description().strip();
        require(description.length() <= 2000, "Description exceeds 2,000 characters.");
        return db.queryForObject("""
            INSERT INTO SUBJECT(semester_id,subject_code,subject_name,description,created_at)
            VALUES(?,?,?,?,LOCALTIMESTAMP) RETURNING subject_id
            """, Integer.class, semester, code, item.name().strip(), description.isEmpty() ? null : description);
    }
    public record Target(String cohort, int entryYear, String season) {}
    public record Version(Integer id, String title, List<Item> items, boolean publish,
                          Target intake, Integer expectedIntakeId, Integer expectedVersionId, boolean editingPublished) {}

    @PostMapping("/admin/curricula/{major}")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public int save(@PathVariable int major, @RequestBody Version body) {
        require(body.title()!=null && !body.title().isBlank() && body.title().trim().length()<=120,
                "Enter a version name up to 120 characters.");
        require(body.items()!=null && (!body.publish() || !body.items().isEmpty()), "Add courses before publishing.");
        String title = body.title().trim();
        String status = body.publish() ? "PUBLISHED" : "DRAFT";
        Integer id = body.id();
        if (body.editingPublished()) {
            require(id != null && body.publish() && body.intake() == null,
                    "Published versions must stay published. Manage their intakes separately.");
        }
        require(!exists("CURRICULUM WHERE major_id=? AND title=? AND curriculum_id<>?", major,title,id==null?0:id),
                "This version name is already in use.");
        if (id == null) {
            id = db.queryForObject("""
                INSERT INTO CURRICULUM(major_id,title,status) VALUES(?,?,?) RETURNING curriculum_id
                """,Integer.class,major,title,status);
        } else {
            require(db.update("""
                UPDATE CURRICULUM SET title=?,status=? WHERE curriculum_id=? AND major_id=? AND status=?
                """,title,status,id,major,body.editingPublished() ? "PUBLISHED" : "DRAFT")==1,
                    "Version status changed. Reload before editing.");
            db.update("DELETE FROM CURRICULUM_SUBJECT WHERE curriculum_id=?",id);
        }
        var terms = new HashSet<>(db.queryForList("SELECT semester_id FROM SEMESTER WHERE major_id=?", Integer.class,major));
        Set<Integer> seen = new HashSet<>();
        Integer other = null;
        for (var item : body.items()) {
            require(item != null, "Invalid course.");
            int semester = item.semesterId();
            if (semester == -1) {
                if (other == null) {
                    other = db.queryForObject("""
                        SELECT MIN(semester_id) FROM SEMESTER
                        WHERE major_id=? AND UPPER(LTRIM(RTRIM(semester_name))) IN
                        ('OTHER','0','SEMESTER 0','KỲ 0','KÌ 0','HỌC KỲ 0','HỌC KÌ 0')
                        """, Integer.class, major);
                    if (other == null) other = db.queryForObject("""
                        INSERT INTO SEMESTER(major_id,semester_name,created_at)
                        VALUES(?,'Other',LOCALTIMESTAMP) RETURNING semester_id
                        """, Integer.class, major);
                }
                semester = other;
            } else require(terms.contains(semester), "Invalid semester.");
            int subject = resolveCourse(item, semester);
            require(seen.add(subject), "Duplicate course.");
            db.update("INSERT INTO CURRICULUM_SUBJECT(curriculum_id,subject_id,semester_id,elective) VALUES(?,?,?,?)",
                    id,subject,semester,item.elective());
        }
        if (body.editingPublished()) {
            require(!exists("""
                    INTAKE i JOIN "user" u ON u.intake_id=i.intake_id
                    WHERE i.curriculum_id=? AND u.current_semester_id IS NOT NULL AND NOT EXISTS
                    (SELECT 1 FROM curriculum_subject cs WHERE cs.curriculum_id=i.curriculum_id
                     AND cs.semester_id=u.current_semester_id)
                    """,id), "A student's current semester would be removed. Keep a course in that semester.");
            require(!exists("""
                    INTAKE i JOIN study_adjustment a ON a.intake_id=i.intake_id
                    WHERE i.curriculum_id=? AND (NOT EXISTS
                    (SELECT 1 FROM curriculum_subject cs WHERE cs.curriculum_id=i.curriculum_id AND cs.subject_id=a.subject_id)
                    OR EXISTS
                    (SELECT 1 FROM curriculum_subject cs WHERE cs.curriculum_id=i.curriculum_id AND cs.subject_id=a.replacement_id))
                    """,id), "These course changes conflict with a saved student adjustment.");
        }
        Target target = body.intake();
        if (target != null) {
            validateIntake(target);
            if (body.publish()) {
                if (body.expectedIntakeId() == null) {
                    createIntake(major, new Intake(target.cohort(), target.entryYear(), target.season(), id));
                } else {
                    require(exists("""
                        INTAKE WHERE major_id=? AND intake_id=? AND curriculum_id=?
                        AND cohort=? AND entry_year=? AND season=?
                        """, major, body.expectedIntakeId(), body.expectedVersionId(), target.cohort().trim(),
                            target.entryYear(), target.season()), "Intake changed. Reload before publishing.");
                    reassign(body.expectedIntakeId(), id);
                }
            }
        }
        Target draft = body.publish() ? null : target;
        db.update("UPDATE CURRICULUM SET pending_cohort=?,pending_season=?,pending_year=? WHERE curriculum_id=?",
                draft == null ? null : draft.cohort().trim(), draft == null ? null : draft.season(),
                draft == null ? null : draft.entryYear(), id);
        return id;
    }

    @PutMapping("/admin/curricula/{id}/archive")
    public void archive(@PathVariable int id) {
        require(db.update("UPDATE CURRICULUM SET status='ARCHIVED' WHERE curriculum_id=? AND status='PUBLISHED'",id)==1,
                "Only published versions can be archived.");
    }

    public record Intake(String cohort, int entryYear, String season, int curriculumId) {}

    private void validateIntake(Target body) {
        require(body.cohort()!=null && !body.cohort().isBlank() && body.cohort().trim().length()<=40
                && body.entryYear()>=1900 && body.entryYear()<=2200 && body.season()!=null
                && Set.of("Spring","Summer","Fall").contains(body.season()), "Invalid cohort, year or season.");
    }

    @PostMapping("/admin/curricula/{major}/intakes")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void createIntake(@PathVariable int major, @RequestBody Intake body) {
        validateIntake(new Target(body.cohort(),body.entryYear(),body.season()));
        require(!exists("INTAKE WHERE major_id=? AND cohort=? AND entry_year=? AND season=?",
                major,body.cohort().trim(),body.entryYear(),body.season()), "This intake already exists.");
        require(db.update("""
            INSERT INTO INTAKE(major_id,cohort,entry_year,season,curriculum_id)
            SELECT major_id,?,?,?,curriculum_id FROM CURRICULUM
            WHERE major_id=? AND curriculum_id=? AND status='PUBLISHED'
            """,body.cohort().trim(),body.entryYear(),body.season(),major,body.curriculumId())==1,
            "Choose a published version in this major.");
    }

    @DeleteMapping("/admin/curricula/{id}/draft")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void discard(@PathVariable int id) {
        require(exists("CURRICULUM WHERE curriculum_id=? AND status='DRAFT'",id),
                "Only drafts may be discarded.");
        deleteVersion(id);
    }

    @DeleteMapping("/admin/curricula/versions/{id}")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void deleteVersion(@PathVariable int id) {
        require(!exists("INTAKE WHERE curriculum_id=?",id), "Reassign or delete linked intakes first.");
        db.update("DELETE FROM CURRICULUM_SUBJECT WHERE curriculum_id=?",id);
        require(db.update("DELETE FROM CURRICULUM WHERE curriculum_id=?",id)==1,"Version no longer exists.");
    }

    @PutMapping("/admin/curricula/{major}/intakes/{id}")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void updateIntake(@PathVariable int major, @PathVariable int id, @RequestBody Intake target) {
        validateIntake(new Target(target.cohort(),target.entryYear(),target.season()));
        require(!exists("INTAKE WHERE major_id=? AND cohort=? AND entry_year=? AND season=? AND intake_id<>?",
                major,target.cohort().trim(),target.entryYear(),target.season(),id), "This intake already exists.");
        require(db.update("UPDATE INTAKE SET cohort=?,entry_year=?,season=? WHERE major_id=? AND intake_id=?",
                target.cohort().trim(),target.entryYear(),target.season(),major,id)==1,"Intake no longer exists.");
        if (!exists("INTAKE WHERE intake_id=? AND curriculum_id=?",id,target.curriculumId())) {
            reassign(id,target.curriculumId());
        }
    }

    @DeleteMapping("/admin/curricula/intakes/{id}")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void deleteIntake(@PathVariable int id) {
        require(db.update("""
                DELETE FROM INTAKE i WHERE i.intake_id=?
                AND NOT EXISTS (SELECT 1 FROM "user" u WHERE u.intake_id=i.intake_id)
                AND NOT EXISTS (SELECT 1 FROM study_adjustment a WHERE a.intake_id=i.intake_id)
                """,id)==1,"Cannot delete an intake with students or saved plans.");
    }

    @PutMapping("/admin/curricula/intakes/{id}/version/{version}")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void reassign(@PathVariable int id, @PathVariable int version) {
        require(db.update("""
                UPDATE INTAKE i SET curriculum_id=c.curriculum_id
                FROM CURRICULUM c WHERE c.major_id=i.major_id AND c.curriculum_id=? AND c.status='PUBLISHED'
                AND i.intake_id=? AND NOT EXISTS
                    (SELECT 1 FROM \"user\" u WHERE u.intake_id=i.intake_id)
                AND NOT EXISTS (SELECT 1 FROM STUDY_ADJUSTMENT a WHERE a.intake_id=i.intake_id)
                """,version,id)==1,"Choose a published version. Assigned intakes and saved plans are locked.");
    }

    public record Assignment(Integer intakeId, Integer currentSemesterId) {}
    @PutMapping("/curricula/me")
    public void assignMe(@RequestBody Assignment selection) {
        assign(currentUser.id(),selection);
    }

    @PutMapping("/admin/curricula/students/{userId}")
    public void assign(@PathVariable int userId, @RequestBody Assignment selection) {
        require(db.update("""
            UPDATE \"user\" u SET intake_id=?, current_semester_id=?, updated_at=LOCALTIMESTAMP
            WHERE u.user_id=? AND u.role_id=1 AND (CAST(? AS INT) IS NULL OR EXISTS
                (SELECT 1 FROM INTAKE i WHERE i.intake_id=? AND i.major_id=u.major_id))
              AND (CAST(? AS INT) IS NULL OR EXISTS (SELECT 1 FROM INTAKE i JOIN CURRICULUM_SUBJECT cs
                ON cs.curriculum_id=i.curriculum_id WHERE i.intake_id=? AND cs.semester_id=?))
            """,selection.intakeId(),selection.currentSemesterId(),userId,selection.intakeId(),selection.intakeId(),
            selection.currentSemesterId(),selection.intakeId(),selection.currentSemesterId())==1,
            "Select an intake belonging to the student's major.");
    }

    public record Adjustment(int intakeId,int subjectId,String kind,Integer semesterId,Integer replacementId) {}
    @PutMapping("/admin/curricula/students/{userId}/adjustment")
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void adjust(@PathVariable int userId,@RequestBody Adjustment a) {
        require(exists("""
            \"user\" u JOIN INTAKE i ON i.intake_id=u.intake_id
            JOIN CURRICULUM_SUBJECT cs ON cs.curriculum_id=i.curriculum_id
            WHERE u.user_id=? AND i.intake_id=? AND cs.subject_id=?
            """,userId,a.intakeId(),a.subjectId()),"The student or course is outside this intake.");
        db.update("DELETE FROM STUDY_ADJUSTMENT WHERE user_id=? AND intake_id=? AND subject_id=?",
                userId,a.intakeId(),a.subjectId());
        if ("RESET".equals(a.kind())) return;
        boolean move = "RETAKE".equals(a.kind()), transfer = "TRANSFER".equals(a.kind());
        require(move || transfer || "EXEMPT".equals(a.kind()),"Unknown adjustment.");
        if (move) require(exists("SEMESTER s JOIN INTAKE i ON i.major_id=s.major_id WHERE i.intake_id=? AND s.semester_id=?",
                a.intakeId(),a.semesterId()),"Select a semester in this major.");
        if (transfer) require(exists("SUBJECT WHERE subject_id=?",a.replacementId())
                && !exists("INTAKE i JOIN CURRICULUM_SUBJECT cs ON cs.curriculum_id=i.curriculum_id WHERE i.intake_id=? AND cs.subject_id=?",
                a.intakeId(),a.replacementId())
                && !exists("STUDY_ADJUSTMENT WHERE user_id=? AND intake_id=? AND replacement_id=?",
                userId,a.intakeId(),a.replacementId()),"Choose a course outside this plan that has not already been substituted.");
        db.update("""
            INSERT INTO STUDY_ADJUSTMENT(user_id,intake_id,subject_id,kind,semester_id,replacement_id)
            VALUES(?,?,?,?,?,?)
            """,userId,a.intakeId(),a.subjectId(),a.kind(),move?a.semesterId():null,transfer?a.replacementId():null);
    }
}
