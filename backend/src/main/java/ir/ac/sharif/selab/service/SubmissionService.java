package ir.ac.sharif.selab.service;

import ir.ac.sharif.selab.domain.AppUser;
import ir.ac.sharif.selab.domain.Assignment;
import ir.ac.sharif.selab.domain.AssignmentStatus;
import ir.ac.sharif.selab.domain.Course;
import ir.ac.sharif.selab.domain.CourseStatus;
import ir.ac.sharif.selab.domain.Role;
import ir.ac.sharif.selab.domain.Submission;
import ir.ac.sharif.selab.repository.EnrollmentRepository;
import ir.ac.sharif.selab.repository.SubmissionRepository;
import ir.ac.sharif.selab.web.BadRequestException;
import ir.ac.sharif.selab.web.ConflictException;
import ir.ac.sharif.selab.web.ForbiddenException;
import ir.ac.sharif.selab.web.NotFoundException;
import ir.ac.sharif.selab.web.dto.GradeRequest;
import ir.ac.sharif.selab.web.dto.SubmissionDto;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class SubmissionService {

    private final SubmissionRepository submissions;
    private final EnrollmentRepository enrollments;
    private final AssignmentService assignments;
    private final DemoUserResolver demoUsers;
    private final GradeScale gradeScale;

    public SubmissionService(SubmissionRepository submissions,
                             EnrollmentRepository enrollments,
                             AssignmentService assignments,
                             DemoUserResolver demoUsers,
                             GradeScale gradeScale) {
        this.submissions = submissions;
        this.enrollments = enrollments;
        this.assignments = assignments;
        this.demoUsers = demoUsers;
        this.gradeScale = gradeScale;
    }

    @Transactional
    public SubmissionDto submit(Long assignmentId, Long studentId, String content, String url) {
        AppUser student = demoUsers.requireStudent(studentId);
        Assignment assignment = assignments.findAssignment(assignmentId);
        Course course = assignment.getCourse();
        if (assignment.getStatus() != AssignmentStatus.PUBLISHED) {
            throw new BadRequestException("تکلیف منتشر نشده است");
        }
        if (course.getStatus() != CourseStatus.PUBLISHED) {
            throw new BadRequestException("درس منتشر نشده است");
        }
        if (!enrollments.existsByCourseIdAndStudentId(course.getId(), student.getId())) {
            throw new ForbiddenException("ابتدا در این درس ثبت‌نام کنید");
        }
        boolean hasContent = content != null && !content.trim().isEmpty();
        boolean hasUrl = url != null && !url.trim().isEmpty();
        if (hasContent == hasUrl) {
            throw new BadRequestException("پاسخ باید متنی یا یک نشانی اینترنتی باشد");
        }
        if (hasContent && content.trim().length() > 5000) {
            throw new BadRequestException("متن پاسخ بیش از حد مجاز است");
        }
        if (hasUrl) {
            String trimmedUrl = url.trim();
            if (!(trimmedUrl.startsWith("http://") || trimmedUrl.startsWith("https://"))) {
                throw new BadRequestException("نشانی اینترنتی باید با http یا https شروع شود");
            }
            if (trimmedUrl.length() > 2000) {
                throw new BadRequestException("نشانی اینترنتی بیش از حد مجاز است");
            }
        }
        if (assignment.getDueAt() != null && Instant.now().isAfter(assignment.getDueAt())) {
            throw new BadRequestException("مهلت ارسال این تکلیف گذشته است");
        }
        Submission submission = submissions.findByAssignmentIdAndStudentId(assignmentId, student.getId())
                .orElse(null);
        if (submission != null) {
            if (submission.getGrade() != null) {
                throw new ConflictException("پاسخ نمره‌دار قابل ویرایش نیست");
            }
            submission.updateAnswer(hasContent ? content.trim() : null, hasUrl ? url.trim() : null);
            return toDto(submission);
        }
        Submission created = new Submission(
                assignment,
                student,
                hasContent ? content.trim() : null,
                hasUrl ? url.trim() : null);
        return toDto(submissions.save(created));
    }

    @Transactional(readOnly = true)
    public List<SubmissionDto> listForAssignment(Long assignmentId, Long userId) {
        AppUser user = demoUsers.require(userId);
        Assignment assignment = assignments.findAssignment(assignmentId);
        if (user.getRole() == Role.INSTRUCTOR) {
            demoUsers.requireOwner(assignment.getCourse().getInstructor(), user.getId());
            return submissions.findByAssignmentIdOrderBySubmittedAtAsc(assignmentId).stream()
                    .map(this::toDto)
                    .toList();
        }
        if (!enrollments.existsByCourseIdAndStudentId(assignment.getCourse().getId(), user.getId())) {
            throw new ForbiddenException("ابتدا در این درس ثبت‌نام کنید");
        }
        return submissions.findByAssignmentIdAndStudentId(assignmentId, user.getId()).stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public SubmissionDto grade(Long submissionId, Long instructorId, GradeRequest request) {
        AppUser instructor = demoUsers.requireInstructor(instructorId);
        Submission submission = submissions.findById(submissionId)
                .orElseThrow(() -> new NotFoundException("پاسخ یافت نشد"));
        demoUsers.requireOwner(submission.getAssignment().getCourse().getInstructor(), instructor.getId());
        if (request.grade() == null || request.grade() < 0 || request.grade() > 20) {
            throw new BadRequestException("نمره باید بین ۰ تا ۲۰ باشد");
        }
        submission.review(request.grade(), request.feedback(), Instant.now());
        return toDto(submission);
    }

    // A student can take back their own answer until it is graded.
    @Transactional
    public void withdraw(Long submissionId, Long studentId) {
        AppUser student = demoUsers.requireStudent(studentId);
        Submission submission = submissions.findById(submissionId)
                .orElseThrow(() -> new NotFoundException("پاسخ یافت نشد"));
        if (!submission.getStudent().getId().equals(student.getId())) {
            throw new ForbiddenException("این پاسخ متعلق به شما نیست");
        }
        if (submission.getGrade() != null) {
            throw new ConflictException("پاسخ نمره‌دار قابل حذف نیست");
        }
        submissions.delete(submission);
    }

    @Transactional(readOnly = true)
    public List<SubmissionDto> mySubmissions(Long studentId) {
        AppUser student = demoUsers.requireStudent(studentId);
        return submissions.findByStudentIdOrderBySubmittedAtDesc(student.getId()).stream()
                .map(this::toDto)
                .toList();
    }

    private SubmissionDto toDto(Submission submission) {
        return new SubmissionDto(
                submission.getId(),
                submission.getAssignment().getId(),
                submission.getAssignment().getTitle(),
                submission.getStudent().getFullName(),
                submission.getContent(),
                submission.getUrl(),
                submission.getSubmittedAt(),
                submission.getGrade(),
                gradeScale.letterFor(submission.getGrade()),
                submission.getFeedback(),
                submission.getReviewedAt());
    }
}
