CREATE INDEX idx_learning_goals_student_status_created
    ON learning_goals (student_id, status, created_at);
