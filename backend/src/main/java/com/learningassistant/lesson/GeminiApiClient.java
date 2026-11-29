package com.learningassistant.lesson;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.learningassistant.learninggoal.LearningGoal;
import com.learningassistant.task.SmartTodoGenerationException;
import com.learningassistant.task.TaskPriority;
import com.learningassistant.task.TaskType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@Component
public class GeminiApiClient {
    private final RestClient restClient;
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String model;

    public GeminiApiClient(RestClient geminiRestClient, ObjectMapper objectMapper,
                           @Value("${gemini.api-key:}") String apiKey,
                           @Value("${gemini.model:gemini-3.8-flash}") String model) {
        this.restClient = geminiRestClient;
        this.objectMapper = objectMapper;
        this.apiKey = apiKey;
        this.model = model;
    }

    public GeneratedLesson generate(LearningGoal goal) {
        if (apiKey.isBlank()) {
            throw new LessonGenerationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Lesson generation is not configured. Set GEMINI_API_KEY on the backend.");
        }

        Map<String, Object> request = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of("text", promptFor(goal))))),
                "generationConfig", Map.of(
                        "responseMimeType", "application/json",
                        "responseSchema", responseSchema(),
                        "maxOutputTokens", 8192,
                        "temperature", 0.4));
        try {
            JsonNode response = restClient.post()
                    .uri("/models/{model}:generateContent", model)
                    .header("x-goog-api-key", apiKey)
                    .body(request)
                    .retrieve()
                    .body(JsonNode.class);
            return parseGeneratedLesson(response);
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 429) {
                throw new LessonGenerationException(HttpStatus.TOO_MANY_REQUESTS,
                        "Gemini is rate-limiting lesson requests. Please try again shortly.", exception);
            }
            throw new LessonGenerationException(HttpStatus.BAD_GATEWAY,
                    "The lesson provider could not complete this request.", exception);
        } catch (ResourceAccessException exception) {
            throw new LessonGenerationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "The lesson provider is temporarily unavailable. Please try again shortly.", exception);
        }
    }

    public List<GeneratedTask> generateTasks(
            LearningGoal goal, String focusNote, int maxTasks, LocalDate startDate) {
        if (apiKey.isBlank()) {
            throw new SmartTodoGenerationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Smart Todo generation is not configured. Set GEMINI_API_KEY on the backend.");
        }

        Map<String, Object> request = Map.of(
                "contents", List.of(Map.of("parts", List.of(Map.of(
                        "text", promptForTasks(goal, focusNote, maxTasks, startDate))))),
                "generationConfig", Map.of(
                        "responseMimeType", "application/json",
                        "responseSchema", taskResponseSchema(maxTasks),
                        "maxOutputTokens", 4096,
                        "temperature", 0.3));
        try {
            JsonNode response = restClient.post()
                    .uri("/models/{model}:generateContent", model)
                    .header("x-goog-api-key", apiKey)
                    .body(request)
                    .retrieve()
                    .body(JsonNode.class);
            return parseGeneratedTasks(response, maxTasks);
        } catch (RestClientResponseException exception) {
            if (exception.getStatusCode().value() == 429) {
                throw new SmartTodoGenerationException(HttpStatus.TOO_MANY_REQUESTS,
                        "Gemini is rate-limiting Smart Todo requests. Please try again shortly.", exception);
            }
            if (exception.getStatusCode().value() == 401 || exception.getStatusCode().value() == 403) {
                throw new SmartTodoGenerationException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Gemini authentication failed. Check the backend API key configuration.", exception);
            }
            throw new SmartTodoGenerationException(HttpStatus.BAD_GATEWAY,
                    "The Smart Todo provider could not complete this request.", exception);
        } catch (ResourceAccessException exception) {
            throw new SmartTodoGenerationException(HttpStatus.SERVICE_UNAVAILABLE,
                    "The Smart Todo provider is temporarily unavailable. Please try again shortly.", exception);
        }
    }

    List<GeneratedTask> parseGeneratedTasks(JsonNode response, int maxTasks) {
        JsonNode textNode = response == null ? null
                : response.path("candidates").path(0).path("content").path("parts").path(0).path("text");
        if (textNode == null || !textNode.isTextual() || textNode.asText().isBlank()) {
            throw malformedTasks(null);
        }
        try {
            JsonNode json = objectMapper.readTree(textNode.asText());
            if (!hasExpectedFields(json, "tasks") || !json.path("tasks").isArray()) {
                throw malformedTasks(null);
            }
            JsonNode taskNodes = json.path("tasks");
            if (taskNodes.size() == 0 || taskNodes.size() > maxTasks
                    || !hasValidTaskShapes(taskNodes)) {
                throw malformedTasks(null);
            }
            GeneratedTasks generated = objectMapper.treeToValue(json, GeneratedTasks.class);
            if (generated == null || generated.tasks() == null || generated.tasks().isEmpty()
                    || generated.tasks().size() > maxTasks
                    || generated.tasks().stream().anyMatch(task -> !isValid(task))) {
                throw malformedTasks(null);
            }
            return List.copyOf(generated.tasks());
        } catch (JsonProcessingException exception) {
            throw malformedTasks(exception);
        }
    }

    private boolean hasValidTaskShapes(JsonNode tasks) {
        for (JsonNode task : tasks) {
            if (!hasExpectedFields(task,
                    "title", "description", "taskType", "priority", "estimatedMinutes", "dueInDays")
                    || !task.path("title").isTextual()
                    || !task.path("description").isTextual()
                    || !task.path("taskType").isTextual()
                    || !task.path("priority").isTextual()
                    || !task.path("estimatedMinutes").isIntegralNumber()
                    || !task.path("dueInDays").isIntegralNumber()) {
                return false;
            }
        }
        return true;
    }

    private boolean hasExpectedFields(JsonNode node, String... fields) {
        if (!node.isObject() || node.size() != fields.length) {
            return false;
        }
        for (String field : fields) {
            if (!node.has(field)) {
                return false;
            }
        }
        return true;
    }

    private boolean isValid(GeneratedTask task) {
        return task != null
                && task.title() != null && !task.title().isBlank() && task.title().length() <= 160
                && task.description() != null && !task.description().isBlank()
                && task.description().length() <= 2000
                && task.taskType() != null
                && task.priority() != null
                && task.estimatedMinutes() != null && task.estimatedMinutes() >= 1 && task.estimatedMinutes() <= 1440
                && task.dueInDays() != null && task.dueInDays() >= 0 && task.dueInDays() <= 365;
    }

    private SmartTodoGenerationException malformedTasks(Throwable cause) {
        return new SmartTodoGenerationException(HttpStatus.BAD_GATEWAY,
                "Gemini returned Smart Todo content in an invalid format. Please try again.", cause);
    }

    GeneratedLesson parseGeneratedLesson(JsonNode response) {
        JsonNode textNode = response == null ? null
                : response.path("candidates").path(0).path("content").path("parts").path(0).path("text");
        if (textNode == null || !textNode.isTextual() || textNode.asText().isBlank()) {
            throw malformed(null);
        }
        try {
            return objectMapper.readValue(textNode.asText(), GeneratedLesson.class);
        } catch (JsonProcessingException exception) {
            throw malformed(exception);
        }
    }

    private LessonGenerationException malformed(Throwable cause) {
        return new LessonGenerationException(HttpStatus.BAD_GATEWAY,
                "Gemini returned lesson content in an invalid format. Please try again.", cause);
    }

    private String promptFor(LearningGoal goal) {
        return """
                Create a clear, accurate study lesson for a student.
                Topic: %s
                Subject: %s
                Current proficiency: %s
                Learning goal: %s

                Match the depth, vocabulary, and examples to the stated proficiency.
                Explain concepts in your own words. Do not include HTML, scripts, or markdown links.
                Use worked examples where they help teach the topic.
                Return only the JSON object required by the response schema.
                """.formatted(goal.getTopic(), goal.getSubject(), goal.getProficiencyLevel(), goal.getTitle());
    }

    private String promptForTasks(
            LearningGoal goal, String focusNote, int maxTasks, LocalDate startDate) {
        String note = focusNote == null || focusNote.isBlank()
                ? "No additional focus note."
                : focusNote.trim();
        return """
                Create at most %d actionable study tasks for a learner's goal.
                Goal title: %s
                Subject: %s
                Topic: %s
                Current proficiency: %s
                Focus note (context only): %s
                Reference date for dueInDays: %s

                Make each task specific, achievable, and useful for this goal. Vary task types when appropriate.
                Use priorities HIGH, MEDIUM, or LOW. estimatedMinutes must be from 1 to 1440.
                dueInDays must be an integer from 0 to 365 relative to the reference date.
                Return only the JSON object required by the response schema.
                """.formatted(maxTasks, goal.getTitle(), goal.getSubject(), goal.getTopic(),
                goal.getProficiencyLevel(), note, startDate);
    }

    private Map<String, Object> responseSchema() {
        Map<String, Object> section = objectSchema(
                Map.of("heading", stringSchema(), "explanation", stringSchema()),
                List.of("heading", "explanation"));
        Map<String, Object> example = objectSchema(
                Map.of("title", stringSchema(), "scenario", stringSchema(), "solution", stringSchema()),
                List.of("title", "scenario", "solution"));
        return objectSchema(Map.of(
                "title", stringSchema(),
                "learningObjectives", arraySchema(stringSchema()),
                "sections", arraySchema(section),
                "examples", arraySchema(example),
                "keyTakeaways", arraySchema(stringSchema()),
                "estimatedStudyMinutes", Map.of("type", "INTEGER")),
                List.of("title", "learningObjectives", "sections", "examples",
                        "keyTakeaways", "estimatedStudyMinutes"));
    }

    private Map<String, Object> taskResponseSchema(int maxTasks) {
        Map<String, Object> task = objectSchema(Map.of(
                        "title", stringSchema(160),
                        "description", stringSchema(2000),
                        "taskType", enumSchema(List.of("STUDY", "PRACTICE", "REVIEW", "ASSIGNMENT")),
                        "priority", enumSchema(List.of("HIGH", "MEDIUM", "LOW")),
                        "estimatedMinutes", integerSchema(1, 1440),
                        "dueInDays", integerSchema(0, 365)),
                List.of("title", "description", "taskType", "priority", "estimatedMinutes", "dueInDays"));
        Map<String, Object> tasks = Map.of(
                "type", "ARRAY",
                "items", task,
                "minItems", 1,
                "maxItems", maxTasks);
        return objectSchema(Map.of("tasks", tasks), List.of("tasks"));
    }

    private Map<String, Object> objectSchema(Map<String, Object> properties, List<String> required) {
        return Map.of("type", "OBJECT", "properties", properties, "required", required);
    }

    private Map<String, Object> arraySchema(Map<String, Object> items) {
        return Map.of("type", "ARRAY", "items", items);
    }

    private Map<String, Object> stringSchema() {
        return Map.of("type", "STRING");
    }

    private Map<String, Object> stringSchema(int maxLength) {
        return Map.of("type", "STRING", "maxLength", maxLength);
    }

    private Map<String, Object> enumSchema(List<String> values) {
        return Map.of("type", "STRING", "enum", values);
    }

    private Map<String, Object> integerSchema(int minimum, int maximum) {
        return Map.of("type", "INTEGER", "minimum", minimum, "maximum", maximum);
    }

    public record GeneratedLesson(
            String title,
            List<String> learningObjectives,
            List<LessonContent.LessonSection> sections,
            List<LessonContent.LessonExample> examples,
            List<String> keyTakeaways,
            int estimatedStudyMinutes) {
        public LessonContent content() {
            return new LessonContent(learningObjectives, sections, examples, keyTakeaways);
        }
    }

    public record GeneratedTasks(List<GeneratedTask> tasks) {}

    public record GeneratedTask(
            String title,
            String description,
            TaskType taskType,
            TaskPriority priority,
            Integer estimatedMinutes,
            Integer dueInDays) {}
}
