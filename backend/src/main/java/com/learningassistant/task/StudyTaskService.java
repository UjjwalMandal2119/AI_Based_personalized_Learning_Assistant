package com.learningassistant.task;

import com.learningassistant.common.ResourceNotFoundException;
import com.learningassistant.learninggoal.LearningGoal;
import com.learningassistant.learninggoal.LearningGoalService;
import com.learningassistant.lesson.GeminiApiClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

@Service
public class StudyTaskService {
    private final StudyTaskRepository tasks;
    private final LearningGoalService goals;
    private final GeminiApiClient gemini;

    public StudyTaskService(StudyTaskRepository tasks, LearningGoalService goals, GeminiApiClient gemini) {
        this.tasks = tasks;
        this.goals = goals;
        this.gemini = gemini;
    }

    @Transactional(readOnly = true)
    public List<TaskDtos.TaskResponse> list(String email, UUID goalId) {
        goals.ownedGoal(email, goalId);
        return tasks.findAllForGoalSmartOrder(goalId, email)
                .stream().map(TaskDtos.TaskResponse::from).toList();
    }

    @Transactional
    public TaskDtos.TaskResponse create(String email, UUID goalId, TaskDtos.TaskRequest request) {
        LearningGoal goal = goals.ownedGoal(email, goalId);
        StudyTask task = tasks.save(new StudyTask(goal, request.title().trim(), request.description(),
                request.taskType(), request.estimatedMinutes(), request.dueDate(),
                request.priority(), request.aiGenerated()));
        return TaskDtos.TaskResponse.from(task);
    }

    @Transactional
    public TaskDtos.TaskResponse update(String email, UUID taskId, TaskDtos.TaskRequest request) {
        StudyTask task = ownedTask(email, taskId);
        task.update(request.title().trim(), request.description(), request.taskType(),
                request.estimatedMinutes(), request.dueDate(), request.priority(), request.aiGenerated());
        return TaskDtos.TaskResponse.from(task);
    }

    @Transactional
    public List<TaskDtos.TaskResponse> smartGenerate(
            String email, UUID goalId, TaskDtos.SmartGenerateRequest request) {
        LearningGoal goal = goals.ownedGoal(email, goalId);
        int maxTasks = request == null ? 4 : request.resolvedMaxTasks();
        String focusNote = request == null ? null : request.focusNote();
        LocalDate today = LocalDate.now();
        List<GeminiApiClient.GeneratedTask> generated =
                gemini.generateTasks(goal, focusNote, maxTasks, today);

        List<StudyTask> created = generated.stream()
                .map(task -> new StudyTask(goal, task.title().trim(), task.description().trim(),
                        task.taskType(), task.estimatedMinutes(), today.plusDays(task.dueInDays()),
                        task.priority(), true))
                .toList();
        return tasks.saveAll(created).stream().map(TaskDtos.TaskResponse::from).toList();
    }

    @Transactional
    public TaskDtos.TaskResponse setCompletion(String email, UUID taskId, boolean completed) {
        StudyTask task = ownedTask(email, taskId);
        task.setCompleted(completed);
        return TaskDtos.TaskResponse.from(task);
    }

    StudyTask ownedTask(String email, UUID taskId) {
        return tasks.findByIdAndLearningGoal_Student_Email(taskId, email)
                .orElseThrow(() -> new ResourceNotFoundException("Study task"));
    }
}
