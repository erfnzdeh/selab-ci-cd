package ir.ac.sharif.selab.service;

import ir.ac.sharif.selab.domain.AppUser;
import ir.ac.sharif.selab.domain.Course;
import ir.ac.sharif.selab.domain.CourseStatus;
import ir.ac.sharif.selab.domain.Role;
import ir.ac.sharif.selab.repository.CourseRepository;
import ir.ac.sharif.selab.repository.EnrollmentRepository;
import ir.ac.sharif.selab.web.ConflictException;
import ir.ac.sharif.selab.web.ForbiddenException;
import ir.ac.sharif.selab.web.NotFoundException;
import ir.ac.sharif.selab.web.dto.CourseDto;
import ir.ac.sharif.selab.web.dto.CreateCourseRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class CourseService {

    private final CourseRepository courses;
    private final EnrollmentRepository enrollments;
    private final DemoUserResolver demoUsers;

    public CourseService(CourseRepository courses,
                         EnrollmentRepository enrollments,
                         DemoUserResolver demoUsers) {
        this.courses = courses;
        this.enrollments = enrollments;
        this.demoUsers = demoUsers;
    }

    @Transactional(readOnly = true)
    public List<CourseDto> list(Long userId) {
        AppUser user = demoUsers.require(userId);
        List<Course> visible = user.getRole() == Role.INSTRUCTOR
                ? courses.findByInstructorIdOrderByCodeAsc(user.getId())
                : courses.findByStatusOrderByCodeAsc(CourseStatus.PUBLISHED);
        return visible.stream().map(course -> toDto(course, user)).toList();
    }

    @Transactional(readOnly = true)
    public CourseDto get(Long courseId, Long userId) {
        AppUser user = demoUsers.require(userId);
        Course course = findCourse(courseId);
        if (user.getRole() == Role.INSTRUCTOR) {
            if (!course.getInstructor().getId().equals(user.getId())) {
                throw new ForbiddenException("شما به این درس دسترسی ندارید");
            }
        } else if (course.getStatus() != CourseStatus.PUBLISHED) {
            throw new NotFoundException("درس یافت نشد");
        }
        return toDto(course, user);
    }

    @Transactional
    public CourseDto create(Long instructorId, CreateCourseRequest request) {
        AppUser instructor = demoUsers.requireInstructor(instructorId);
        String code = request.code().trim().toUpperCase();
        if (courses.existsByCode(request.code())) {
            throw new ConflictException("درسی با این کد قبلاً ثبت شده است");
        }
        Course course = courses.save(new Course(code, request.title().trim(), instructor));
        return toDto(course, instructor);
    }

    @Transactional
    public CourseDto publish(Long courseId, Long instructorId) {
        AppUser instructor = demoUsers.requireInstructor(instructorId);
        Course course = findCourse(courseId);
        demoUsers.requireOwner(course.getInstructor(), instructor.getId());
        if (course.getStatus() == CourseStatus.PUBLISHED) {
            throw new ConflictException("درس قبلاً منتشر شده است");
        }
        course.publish();
        return toDto(course, instructor);
    }

    @Transactional(readOnly = true)
    public Course findCourse(Long courseId) {
        return courses.findById(courseId)
                .orElseThrow(() -> new NotFoundException("درس یافت نشد"));
    }

    private CourseDto toDto(Course course, AppUser user) {
        boolean enrolled = user.getRole() == Role.STUDENT
                && enrollments.existsByCourseIdAndStudentId(course.getId(), user.getId());
        return new CourseDto(
                course.getId(),
                course.getCode(),
                course.getTitle(),
                course.getInstructor().getFullName(),
                course.getStatus(),
                enrollments.countByCourseId(course.getId()),
                enrolled);
    }
}
