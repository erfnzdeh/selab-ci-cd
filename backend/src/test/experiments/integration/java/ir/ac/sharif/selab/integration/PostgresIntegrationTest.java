package ir.ac.sharif.selab.integration;

import ir.ac.sharif.selab.web.dto.SubmissionDto;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.client.RestClient;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

// The whole path on a real PostgreSQL: HTTP request, service, JPA, database.
// Every write is checked with plain SQL on another connection, so nothing is
// read back from Hibernate's own memory. Run with "sh mvnw -Pintegration test"
// and SPRING_DATASOURCE_URL, _USERNAME and _PASSWORD set.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class PostgresIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbc;

    private RestClient http;
    private long student;
    private long assignment;

    @BeforeEach
    void findDemoData() {
        student = id("select id from app_users where full_name = 'سارا احمدی'");
        assignment = id("select id from assignments where title = 'تمرین ۲: پشته'");
        http = RestClient.builder()
                .baseUrl("http://localhost:" + port + "/api")
                .defaultHeader("X-Demo-User-Id", String.valueOf(student))
                .build();
    }

    @AfterEach
    void removeTheAnswer() {
        jdbc.update("delete from submissions where assignment_id = ? and student_id = ?", assignment, student);
    }

    // Guards the other tests: without the variables the app falls back to H2.
    @Test
    void theDatabaseIsPostgres() {
        assertThat(jdbc.queryForObject("select version()", String.class)).startsWith("PostgreSQL");
    }

    @Test
    void answerIsWrittenEditedAndDeletedInPostgres() {
        SubmissionDto created = submit("نسخهٔ اول: پشته با آرایه 😀");
        assertThat(storedAnswers()).containsExactly("نسخهٔ اول: پشته با آرایه 😀");

        SubmissionDto edited = submit("نسخهٔ دوم");
        assertThat(edited.id()).isEqualTo(created.id());
        assertThat(storedAnswers()).containsExactly("نسخهٔ دوم");

        http.delete().uri("/submissions/{id}", created.id()).retrieve().toBodilessEntity();
        assertThat(storedAnswers()).isEmpty();
    }

    @Test
    void secondAnswerOfTheSameStudentBreaksTheUniqueConstraint() {
        submit("پاسخ");

        assertThatThrownBy(() -> insertDirectly("پاسخ تکراری"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    // H2 stores this string, so the H2 tests can't see the difference.
    @Test
    void nulCharacterIsRefusedByPostgres() {
        assertThatThrownBy(() -> insertDirectly("a\u0000b"))
                .hasMessageContaining("invalid byte sequence for encoding \"UTF8\": 0x00");
    }

    private SubmissionDto submit(String content) {
        return http.post().uri("/assignments/{id}/submissions", assignment)
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("content", content))
                .retrieve()
                .body(SubmissionDto.class);
    }

    private void insertDirectly(String content) {
        jdbc.update("insert into submissions (assignment_id, student_id, content, submitted_at) values (?, ?, ?, now())",
                assignment, student, content);
    }

    private List<String> storedAnswers() {
        return jdbc.queryForList(
                "select content from submissions where assignment_id = ? and student_id = ?",
                String.class, assignment, student);
    }

    private long id(String sql) {
        return jdbc.queryForObject(sql, Long.class);
    }
}
