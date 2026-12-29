package com.aistudyhub.controller;

import com.aistudyhub.exception.BadRequestException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

@EnabledIfEnvironmentVariable(named="CURRICULUM_TEST_URL", matches="jdbc:postgresql://localhost:.*")
class CurriculumControllerTest {
    @Test void publishedChangesPreservePlans() {
        try (var source = new SingleConnectionDataSource(System.getenv("CURRICULUM_TEST_URL"),
                System.getenv("DB_USERNAME"), System.getenv("DB_PASSWORD"), true)) {
            var db = new JdbcTemplate(source);
            var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
            var api = new CurriculumController(db, null);
            db.execute("CREATE TEMP TABLE curriculum(curriculum_id int, major_id int,title text,status text,pending_cohort text,pending_year int,pending_season text)");
            db.execute("CREATE TEMP TABLE curriculum_subject(curriculum_id int, subject_id int, semester_id int,elective boolean)");
            db.execute("CREATE TEMP TABLE semester(semester_id int,major_id int)");
            db.execute("CREATE TEMP TABLE subject(subject_id int)");
            db.execute("CREATE TEMP TABLE intake(intake_id int,curriculum_id int,major_id int,cohort text,season text,entry_year int)");
            db.execute("CREATE TEMP TABLE study_adjustment(intake_id int,subject_id int,replacement_id int)");
            db.execute("CREATE TEMP TABLE \"user\"(intake_id int,current_semester_id int)");
            db.update("INSERT INTO curriculum VALUES(1,2,'First','PUBLISHED')");
            db.update("INSERT INTO semester VALUES(3,2),(4,2)");
            db.update("INSERT INTO subject VALUES(5),(6)");
            db.update("INSERT INTO intake VALUES(7,1,2,'K20','Fall',2026)");
            db.update("INSERT INTO \"user\" VALUES(7,3)");
            var item = new CurriculumController.Item(5,3,false,null,null,null);
            var change = new CurriculumController.Version(1,"Updated",List.of(item),true,null,null,null,true);
            tx.executeWithoutResult(s -> api.save(2,change));
            assertEquals("Updated",db.queryForObject("SELECT title FROM curriculum WHERE status='PUBLISHED'",String.class));
            var move = new CurriculumController.Item(5,4,false,null,null,null);
            assertThrows(BadRequestException.class, () -> tx.executeWithoutResult(s -> api.save(2,
                    new CurriculumController.Version(1,"Invalid",List.of(move),true,null,null,null,true))));
            db.update("INSERT INTO study_adjustment VALUES(7,5,6)");
            var replacement = new CurriculumController.Item(6,3,false,null,null,null);
            assertThrows(BadRequestException.class, () -> tx.executeWithoutResult(s -> api.save(2,
                    new CurriculumController.Version(1,"Invalid",List.of(item,replacement),true,null,null,null,true))));
            assertEquals(5,db.queryForObject("SELECT subject_id FROM curriculum_subject",Integer.class));
            db.update("INSERT INTO curriculum VALUES(8,2,'Second','PUBLISHED')");
            var updated = new CurriculumController.Intake("K21",2027,"Spring",8);
            assertThrows(BadRequestException.class, () -> tx.executeWithoutResult(s -> api.updateIntake(2,7,updated)));
            assertEquals("K20",db.queryForObject("SELECT cohort FROM intake",String.class));
            api.updateIntake(2,7,new CurriculumController.Intake("K21",2027,"Spring",1));
            assertEquals("K21",db.queryForObject("SELECT cohort FROM intake",String.class));
            assertThrows(BadRequestException.class, () -> api.deleteVersion(1));
            assertThrows(BadRequestException.class, () -> api.deleteIntake(7));
            db.update("DELETE FROM pg_temp.study_adjustment");
            db.update("DELETE FROM pg_temp.\"user\"");
            api.updateIntake(2,7,updated);
            assertEquals(8,db.queryForObject("SELECT curriculum_id FROM intake",Integer.class));
            api.deleteIntake(7);
            api.deleteVersion(8);
            api.deleteVersion(1);
            assertEquals(0,db.queryForObject("SELECT COUNT(*) FROM curriculum",Integer.class));
        }
    }
}
