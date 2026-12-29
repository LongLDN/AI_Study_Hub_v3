package com.aistudyhub.controller;

import com.aistudyhub.security.CurrentUser;
import com.aistudyhub.service.AiRoutingService;
import com.aistudyhub.service.AiRoutingService.ModelDraft;
import com.aistudyhub.service.AiRoutingService.TaskDraft;
import com.aistudyhub.service.AiRoutingService.TaskSettings;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/admin/ai-routing")
public class AiRoutingController {
    private final AiRoutingService routing;
    private final CurrentUser currentUser;

    @GetMapping("/models")
    public Map<String, Object> models() {
        return routing.models();
    }

    @PostMapping("/models/validate")
    public Map<String, Object> validateModel(@RequestBody ModelDraft draft) {
        return routing.validatedDocument(draft);
    }

    @PostMapping("/models/test")
    public Map<String, Object> testModel(@RequestBody ModelDraft draft) { return routing.testModel(draft); }

    @PutMapping("/models")
    public Map<String, Object> saveModel(@RequestBody ModelDraft draft) {
        return routing.saveModel(draft, currentUser.id(), false);
    }

    @DeleteMapping("/models")
    public Map<String, Object> deleteModel(@RequestBody ModelDraft draft) {
        return routing.saveModel(draft, currentUser.id(), true);
    }

    @GetMapping("/tasks")
    public TaskSettings tasks() { return routing.tasks(); }

    @PutMapping("/tasks")
    public TaskSettings saveTasks(@RequestBody TaskDraft draft) {
        return routing.saveTasks(draft, currentUser.id());
    }
}
