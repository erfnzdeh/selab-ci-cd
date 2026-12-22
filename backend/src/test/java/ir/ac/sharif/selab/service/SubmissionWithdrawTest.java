package ir.ac.sharif.selab.service;

import ir.ac.sharif.selab.domain.AppUser;
import ir.ac.sharif.selab.domain.Assignment;
import ir.ac.sharif.selab.domain.Submission;
import ir.ac.sharif.selab.repository.EnrollmentRepository;
import ir.ac.sharif.selab.repository.SubmissionRepository;
import ir.ac.sharif.selab.web.ConflictException;
import ir.ac.sharif.selab.web.ForbiddenException;
import ir.ac.sharif.selab.web.NotFoundException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

// Unit test of the withdraw rules with mocked repositories.
class SubmissionWithdrawTest {

    private final SubmissionRepository submissions = mock(SubmissionRepository.class);
    private final DemoUserResolver demoUsers = mock(DemoUserResolver.class);
    private final SubmissionService service = new SubmissionService(
            submissions, mock(EnrollmentRepository.class), mock(AssignmentService.class),
            demoUsers, mock(GradeScale.class));

    private Submission submission;

    @BeforeEach
    void anAnswerOfStudentThree() {
        AppUser owner = student(3L);
        student(4L);
        submission = new Submission(mock(Assignment.class), owner, "پاسخ", null);
        when(submissions.findById(10L)).thenReturn(Optional.of(submission));
    }

    @Test
    void ownerWithdrawsAnUngradedAnswer() {
        service.withdraw(10L, 3L);

        verify(submissions).delete(submission);
    }

    @Test
    void anotherStudentIsRejected() {
        assertThatThrownBy(() -> service.withdraw(10L, 4L)).isInstanceOf(ForbiddenException.class);
        verify(submissions, never()).delete(any());
    }

    @Test
    void gradedAnswerIsRejected() {
        submission.review(18, "خوب", Instant.now());

        assertThatThrownBy(() -> service.withdraw(10L, 3L)).isInstanceOf(ConflictException.class);
        verify(submissions, never()).delete(any());
    }

    @Test
    void unknownAnswerIsRejected() {
        assertThatThrownBy(() -> service.withdraw(99L, 3L)).isInstanceOf(NotFoundException.class);
    }

    private AppUser student(Long id) {
        AppUser user = mock(AppUser.class);
        when(user.getId()).thenReturn(id);
        when(demoUsers.requireStudent(id)).thenReturn(user);
        return user;
    }
}
