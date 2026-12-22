package ir.ac.sharif.selab.service;

import ir.ac.sharif.selab.domain.AppUser;
import ir.ac.sharif.selab.domain.Role;
import ir.ac.sharif.selab.repository.AppUserRepository;
import ir.ac.sharif.selab.web.ConflictException;
import ir.ac.sharif.selab.web.dto.CreateCourseRequest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class CourseCodeTest {

    @Autowired
    private CourseService courses;

    @Autowired
    private AppUserRepository users;

    @Test
    void aTakenCodeIsAConflictHoweverItIsTyped() {
        AppUser instructor = users.findAll().stream()
                .filter(user -> user.getRole() == Role.INSTRUCTOR)
                .findFirst()
                .orElseThrow();
        courses.create(instructor.getId(), new CreateCourseRequest("SE990", "درس اول"));

        assertThatThrownBy(() ->
                courses.create(instructor.getId(), new CreateCourseRequest(" se990 ", "درس دوم")))
                .isInstanceOf(ConflictException.class);
    }
}
