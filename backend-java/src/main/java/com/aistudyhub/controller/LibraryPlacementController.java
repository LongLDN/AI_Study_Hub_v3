package com.aistudyhub.controller;

import com.aistudyhub.service.LibraryPlacementService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/library/placements")
@RequiredArgsConstructor
public class LibraryPlacementController {
    private final LibraryPlacementService placements;

    @GetMapping
    public LibraryPlacementService.Catalog list() {
        return placements.catalog();
    }

    @PutMapping("/{id}")
    public void set(@PathVariable int id, @RequestBody Selection selection) {
        placements.configure(id, selection.semesterName());
    }

    public record Selection(String semesterName) {}
}
