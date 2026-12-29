package com.aistudyhub.controller;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Explicitly retire the provider-specific API for cached clients. */
@RestController
public class AiProviderConfigController {
    @RequestMapping({"/api/admin/ai-config", "/api/admin/ai-config/**"})
    public void retired() {
        throw new ResponseStatusException(HttpStatus.GONE, "Use /api/admin/ai-routing/models for JSON model configuration.");
    }
}
