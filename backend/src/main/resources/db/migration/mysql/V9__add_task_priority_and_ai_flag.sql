ALTER TABLE study_tasks
    ADD COLUMN priority VARCHAR(16) NOT NULL DEFAULT 'MEDIUM',
    ADD COLUMN ai_generated BOOLEAN NOT NULL DEFAULT FALSE,
    ADD CONSTRAINT chk_study_tasks_priority
        CHECK (priority IN ('HIGH', 'MEDIUM', 'LOW')),
    ADD INDEX idx_study_tasks_smart_sort (completed, priority, due_date);
