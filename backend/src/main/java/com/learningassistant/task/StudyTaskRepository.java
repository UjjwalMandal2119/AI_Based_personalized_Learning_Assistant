package com.learningassistant.task;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StudyTaskRepository extends JpaRepository<StudyTask, UUID> {
    String SMART_TASK_ORDER = """
            CASE WHEN task.completed = false THEN 0 ELSE 1 END,
            CASE task.priority
                WHEN com.learningassistant.task.TaskPriority.HIGH THEN 0
                WHEN com.learningassistant.task.TaskPriority.MEDIUM THEN 1
                ELSE 2
            END,
            CASE WHEN task.dueDate IS NULL THEN 1 ELSE 0 END,
            task.dueDate ASC,
            task.createdAt ASC
            """;

    @Query("SELECT task FROM StudyTask task " +
            "WHERE task.learningGoal.id = :goalId " +
            "AND task.learningGoal.student.email = :email " +
            "ORDER BY " + SMART_TASK_ORDER)
    List<StudyTask> findAllForGoalSmartOrder(@Param("goalId") UUID goalId, @Param("email") String email);

    @Query("SELECT task FROM StudyTask task " +
            "JOIN FETCH task.learningGoal " +
            "WHERE task.learningGoal.student.email = :email " +
            "ORDER BY " + SMART_TASK_ORDER)
    List<StudyTask> findAllForStudentSmartOrder(@Param("email") String email);

    List<StudyTask> findAllByLearningGoal_IdAndLearningGoal_Student_EmailOrderByDueDateAsc(
            UUID goalId, String email);
    List<StudyTask> findAllByLearningGoal_Student_EmailOrderByDueDateAsc(String email);
    Optional<StudyTask> findByIdAndLearningGoal_Student_Email(UUID id, String email);
}
